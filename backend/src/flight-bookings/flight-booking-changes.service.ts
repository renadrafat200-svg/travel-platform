import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Model, Types } from 'mongoose';
import { AirlinesService } from '../airlines/airlines.service';
import type { AuthUser } from '../common/interfaces/auth-user.interface';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { Flight, FlightDocument, FlightStatus } from '../flights/schemas/flight.schema';
import { ChangeFlightDto, SelectSeatDto } from './dto/flight-booking.dto';
import { HOLD_MINUTES } from './flight-booking.constants';
import { FlightBookingsService } from './flight-bookings.service';
import {
    BookingStatus,
    FlightBooking,
    FlightBookingDocument,
    PassengerType,
} from './schemas/flight-booking.schema';
import { SeatAssignment } from './schemas/seat-assignment.schema';
import { SeatInventoryService } from './seat-inventory.service';
import { seatMap } from './seat-map';

const round2 = (n: number) => Math.round(n * 100) / 100;
/** A paid-for change is still applied if Stripe's webhook arrives a little after the hold */
const CHANGE_GRACE_MS = 2 * 60_000;

/**
 * Optional bonuses on flight bookings:
 *  - FLT-28: choose a seat for each passenger on each flight
 *  - FLT-27: move a paid booking to another flight of the same airline on the same route,
 *    refunding a lower fare or (via the payments module) charging a higher one
 */
@Injectable()
export class FlightBookingChangesService {
    constructor(
        @InjectModel(FlightBooking.name) private readonly bookingModel: Model<FlightBooking>,
        @InjectModel(Flight.name) private readonly flightModel: Model<Flight>,
        @InjectModel(SeatAssignment.name) private readonly seatModel: Model<SeatAssignment>,
        private readonly bookings: FlightBookingsService,
        private readonly inventory: SeatInventoryService,
        private readonly airlines: AirlinesService,
        private readonly notifications: NotificationsService,
    ) { }

    // =====================================================================================
    // FLT-28: seat selection
    // =====================================================================================

    /** GET /api/flight-bookings/:id/seats: for each flight, the seats of my cabin, which are free, and mine */
    async seatsView(user: AuthUser, id: string) {
        const booking = await this.bookings.getOwned(user, id);
        const legs = [];
        for (const leg of booking.legs) {
            const flight = await this.flightModel.findById(leg.flight).exec();
            const labels = flight ? (seatMap(flight.cabins).get(leg.cabinClass) ?? []) : [];
            const taken = await this.seatModel.find({ flight: leg.flight }).lean().exec();
            const mine = taken.filter((t) => t.booking.equals(booking._id));
            const takenSet = new Set(taken.map((t) => t.seat));
            legs.push({
                flightId: leg.flight.toString(),
                flightNumber: leg.flightNumber,
                route: `${leg.origin}-${leg.destination}`,
                cabinClass: leg.cabinClass,
                seats: labels.map((seat) => ({ seat, free: !takenSet.has(seat) })),
                freeSeats: labels.filter((s) => !takenSet.has(s)).length,
                myPassengers: booking.passengers.map((p, i) => ({
                    passenger: i + 1,
                    name: `${p.firstName} ${p.lastName}`,
                    type: p.type,
                    seat: mine.find((m) => m.passengerIndex === i)?.seat ?? null,
                    needsSeat: p.type !== PassengerType.INFANT,
                })),
            });
        }
        return { bookingId: booking._id.toString(), reference: booking.reference, flights: legs };
    }

    /** PATCH /api/flight-bookings/:id/seat: choose (or change) one passenger's seat on one flight */
    async selectSeat(user: AuthUser, id: string, dto: SelectSeatDto) {
        const booking = await this.bookings.getOwned(user, id);
        const isPaid = booking.status === BookingStatus.CONFIRMED;
        const isHeldWithDetails = booking.status === BookingStatus.PENDING && booking.passengers.length > 0;
        if (!isPaid && !isHeldWithDetails) {
            throw new BadRequestException(
                booking.status === BookingStatus.PENDING
                    ? 'Add the passenger details first, then choose seats'
                    : `Seats cannot be chosen for a ${booking.status} booking`,
            );
        }
        const leg = booking.legs.find((l) => l.flight.toString() === dto.flightId);
        if (!leg) throw new NotFoundException('That flight is not part of this booking');
        const index = dto.passenger - 1;
        const passenger = booking.passengers[index];
        if (!passenger) {
            throw new BadRequestException(`passenger must be between 1 and ${booking.passengers.length}`);
        }
        if (passenger.type === PassengerType.INFANT) {
            throw new BadRequestException('Infants travel on an adult’s lap and have no seat');
        }
        const flight = await this.flightModel.findById(leg.flight).exec();
        if (!flight || flight.status !== FlightStatus.SCHEDULED || flight.departureTime <= new Date()) {
            throw new BadRequestException('Seats can only be chosen before the flight departs');
        }
        const seat = dto.seat.toUpperCase();
        const labels = seatMap(flight.cabins).get(leg.cabinClass) ?? [];
        if (!labels.includes(seat)) {
            throw new BadRequestException(
                `Seat ${seat} is not in the ${leg.cabinClass} cabin of this flight (${labels[0]}-${labels[labels.length - 1]})`,
            );
        }

        const previous = await this.seatModel
            .findOne({ flight: leg.flight, booking: booking._id, passengerIndex: index })
            .exec();
        if (previous?.seat === seat) return this.seatsView(user, id);
        if (previous) await previous.deleteOne();
        try {
            // The unique index (flight, seat) rejects a seat someone else already has
            await this.seatModel.create({ flight: leg.flight, seat, booking: booking._id, passengerIndex: index });
        } catch (err) {
            if (previous) {
                await this.seatModel
                    .create({ flight: leg.flight, seat: previous.seat, booking: booking._id, passengerIndex: index })
                    .catch(() => undefined);
            }
            if ((err as { code?: number }).code === 11000) {
                throw new ConflictException(`Seat ${seat} is already taken. Pick another one.`);
            }
            throw err;
        }
        return this.seatsView(user, id);
    }

    // =====================================================================================
    // FLT-27: change flight
    // =====================================================================================

    /** Registered by the refunds service (payments module) to refund a lower fare right away */
    private fareRefundHandler?: (bookingId: string) => Promise<unknown>;
    onFareRefundDue(handler: (bookingId: string) => Promise<unknown>) {
        this.fareRefundHandler = handler;
    }

    /**
     * PATCH /api/flight-bookings/:id/change-flight
     * A paid booking moves one of its flights to another flight with:
     *  - the same airline, origin and destination, and the same cabin class
     *  - free seats, departing in the future (and, for a round trip, still in order)
     * Same fare: nothing to pay. Lower fare: the difference is refunded to the card (Stripe).
     * Higher fare: rejected here; the difference is paid first with POST /api/payments/flight-change
     * and the change is applied when Stripe confirms that payment (applyPaidChange).
     * Seats move atomically; chosen seat numbers on the old flight are released; e-ticket numbers stay.
     */
    async changeFlight(user: AuthUser, id: string, dto: ChangeFlightDto) {
        const c = await this.checkChange(user, id, dto);
        const { booking, legIndex, leg, current, next, cabin, newFare, now } = c;
        if (this.activePending(booking, now)) {
            throw new ConflictException('Another flight change is waiting for payment. Pay it or cancel it first.');
        }
        if (newFare > leg.fareAmount) {
            throw new BadRequestException(
                `Flight ${next.flightNumber} costs ${round2(newFare - leg.fareAmount)} ${booking.currency} more. ` +
                    'Pay the difference with POST /api/payments/flight-change.',
            );
        }
        const refund = round2(leg.fareAmount - newFare);

        // Move the seats: take on the new flight first (atomic), then give back the old ones
        await this.inventory.takeAll([
            { flightId: next._id, cabinId: cabin._id, seats: leg.seats, departsAfter: now },
        ]);
        const updated = await this.bookingModel
            .findOneAndUpdate(
                { _id: booking._id, status: BookingStatus.CONFIRMED, [`legs.${legIndex}.flight`]: leg.flight },
                {
                    $set: {
                        ...this.legUpdate(legIndex, next, cabin._id),
                        ...(refund > 0 && {
                            [`legs.${legIndex}.fareAmount`]: newFare,
                            [`legs.${legIndex}.amount`]: round2(newFare + leg.baggageAmount),
                            totalAmount: round2(booking.totalAmount - refund),
                        }),
                    },
                    $push: {
                        changes: {
                            ...this.changeEntry(now, legIndex, leg, current, next),
                            ...(refund > 0 && { fareDifference: -refund, refundStatus: 'pending' }),
                        },
                    },
                },
                { returnDocument: 'after' },
            )
            .exec();
        if (!updated) {
            await this.inventory.release(next._id, cabin._id, leg.seats);
            throw new ConflictException('This booking changed meanwhile; please reload it');
        }
        await this.inventory.release(leg.flight, leg.cabinId, leg.seats);
        await this.seatModel.deleteMany({ booking: booking._id, flight: leg.flight }).exec();

        await this.notifyChanged(
            updated,
            leg.flightNumber,
            next,
            refund > 0 ? ` The lower fare is cheaper by ${refund} ${updated.currency}; that amount is refunded to your card.` : '',
        );
        if (refund > 0 && this.fareRefundHandler) {
            await this.fareRefundHandler(updated._id.toString()).catch(() => undefined); // retried by a job
        }
        return this.bookings.toView((await this.bookingModel.findById(updated._id).exec()) ?? updated);
    }

    /**
     * Called by POST /api/payments/flight-change before creating the PaymentIntent:
     * holds the seats on the pricier flight and records the pending change.
     * Asking again for the same new flight (e.g. after a declined card) reuses the hold.
     */
    async prepareChange(user: AuthUser, id: string, dto: ChangeFlightDto) {
        const { booking, legIndex, leg, next, cabin, newFare, now } = await this.checkChange(user, id, dto);
        const difference = round2(newFare - leg.fareAmount);
        if (difference <= 0) {
            throw new BadRequestException('This flight costs the same or less: change it with PATCH /api/flight-bookings/:id/change-flight');
        }
        const pending = this.activePending(booking, now);
        if (pending) {
            if (pending.toFlight.equals(next._id) && pending.legIndex === legIndex && pending.expiresAt > now) {
                return this.pendingView(booking, pending);
            }
            throw new ConflictException('Another flight change is waiting for payment. Pay it or cancel it first.');
        }
        if (booking.pendingChange) await this.bookings.releasePendingChange(booking); // an old, expired one

        const expiresAt = new Date(now.getTime() + HOLD_MINUTES * 60_000);
        await this.inventory.takeAll([{ flightId: next._id, cabinId: cabin._id, seats: leg.seats, departsAfter: now }]);
        const pendingChange = {
            legIndex,
            fromFlight: leg.flight,
            toFlight: next._id,
            toCabinId: cabin._id,
            seats: leg.seats,
            newFare,
            difference,
            expiresAt,
        };
        const updated = await this.bookingModel
            .findOneAndUpdate(
                {
                    _id: booking._id,
                    status: BookingStatus.CONFIRMED,
                    [`legs.${legIndex}.flight`]: leg.flight,
                    pendingChange: { $exists: false },
                },
                { $set: { pendingChange } },
                { returnDocument: 'after' },
            )
            .exec();
        if (!updated) {
            await this.inventory.release(next._id, cabin._id, leg.seats);
            throw new ConflictException('This booking changed meanwhile; please reload it');
        }
        return this.pendingView(updated, updated.pendingChange!);
    }

    /** Remembers which PaymentIntent pays the pending change */
    async attachChangePayment(bookingId: string, paymentReference: string) {
        await this.bookingModel
            .updateOne({ _id: bookingId, pendingChange: { $exists: true } }, { $set: { 'pendingChange.paymentReference': paymentReference } })
            .exec();
    }

    /**
     * Called ONLY after the Stripe webhook confirms the fare difference was paid.
     * Throws 409 if the change can no longer be applied (then the payment is refunded).
     */
    async applyPaidChange(bookingId: string, paymentReference: string) {
        const booking = await this.bookingModel.findById(bookingId).exec();
        if (!booking) throw new NotFoundException('Booking not found');
        if (booking.changes?.some((ch) => ch.paymentReference === paymentReference)) {
            return this.bookings.toView(booking); // webhook retried
        }
        const pc = booking.pendingChange;
        if (!pc || pc.paymentReference !== paymentReference || booking.status !== BookingStatus.CONFIRMED) {
            throw new ConflictException('The flight change is no longer waiting for this payment');
        }
        const now = new Date();
        const leg = booking.legs[pc.legIndex];
        const next = await this.flightModel.findById(pc.toFlight).exec();
        if (!leg || !leg.flight.equals(pc.fromFlight) || !next || next.status !== FlightStatus.SCHEDULED || next.departureTime <= now) {
            await this.bookings.releasePendingChange(booking);
            throw new ConflictException('The new flight can no longer be booked');
        }
        const current = await this.flightModel.findById(leg.flight).exec();

        const updated = await this.bookingModel
            .findOneAndUpdate(
                {
                    _id: booking._id,
                    status: BookingStatus.CONFIRMED,
                    'pendingChange.paymentReference': paymentReference,
                    [`legs.${pc.legIndex}.flight`]: pc.fromFlight,
                },
                {
                    $set: {
                        ...this.legUpdate(pc.legIndex, next, pc.toCabinId),
                        [`legs.${pc.legIndex}.fareAmount`]: pc.newFare,
                        [`legs.${pc.legIndex}.amount`]: round2(pc.newFare + leg.baggageAmount),
                        totalAmount: round2(booking.totalAmount + pc.difference),
                    },
                    $push: {
                        changes: {
                            ...this.changeEntry(now, pc.legIndex, leg, current, next),
                            fareDifference: pc.difference,
                            paymentReference,
                        },
                    },
                    $unset: { pendingChange: 1 },
                },
                { returnDocument: 'after' },
            )
            .exec();
        if (!updated) {
            await this.bookings.releasePendingChange(booking);
            throw new ConflictException('This booking changed meanwhile');
        }
        // The new seats were already held for this change; now the old ones go back
        await this.inventory.release(leg.flight, leg.cabinId, leg.seats);
        await this.seatModel.deleteMany({ booking: booking._id, flight: leg.flight }).exec();
        await this.notifyChanged(updated, leg.flightNumber, next, ` You paid the fare difference of ${pc.difference} ${updated.currency}.`);
        return this.bookings.toView(updated);
    }

    /** DELETE /api/flight-bookings/:id/pending-change: give up a change that was not paid */
    async cancelPendingChange(user: AuthUser, id: string) {
        const booking = await this.bookings.getOwned(user, id);
        if (booking.pendingChange) await this.bookings.releasePendingChange(booking);
        return this.bookings.toView((await this.bookingModel.findById(booking._id).exec()) ?? booking);
    }

    /** Releases the seats of unpaid changes a little after their hold ended (the payment is cancelled at expiry) */
    @Cron(CronExpression.EVERY_MINUTE)
    async releaseExpiredChanges(): Promise<number> {
        const due = await this.bookingModel
            .find({ 'pendingChange.expiresAt': { $lte: new Date(Date.now() - CHANGE_GRACE_MS) } })
            .limit(100)
            .exec();
        let count = 0;
        for (const b of due) if (await this.bookings.releasePendingChange(b)) count++;
        return count;
    }

    // ---------- helpers ----------

    private async checkChange(user: AuthUser, id: string, dto: ChangeFlightDto) {
        const booking = await this.bookings.getOwned(user, id);
        if (booking.status !== BookingStatus.CONFIRMED) {
            throw new BadRequestException(`Only confirmed (paid) bookings can be changed; this one is ${booking.status}`);
        }
        const legIndex = booking.legs.findIndex((l) => l.flight.toString() === dto.currentFlightId);
        if (legIndex === -1) throw new NotFoundException('That flight is not part of this booking');
        if (dto.newFlightId === dto.currentFlightId) {
            throw new BadRequestException('Pick a different flight');
        }
        const leg = booking.legs[legIndex];
        const now = new Date();

        const current = await this.flightModel.findById(leg.flight).exec();
        if ((current?.departureTime ?? leg.departureTime) <= now) {
            throw new BadRequestException(`Flight ${leg.flightNumber} has already departed and cannot be changed`);
        }
        const next = await this.getNewFlight(dto.newFlightId, now);
        if (!next.airline.equals(leg.airline)) {
            throw new BadRequestException('The new flight must be operated by the same airline');
        }
        if (next.origin !== leg.origin || next.destination !== leg.destination) {
            throw new BadRequestException(`The new flight must fly the same route (${leg.origin}-${leg.destination})`);
        }
        if (booking.legs.some((l) => l.flight.equals(next._id))) {
            throw new BadRequestException('This booking already includes that flight');
        }
        const cabin = next.cabins.find((c) => c.cabinClass === leg.cabinClass);
        if (!cabin) {
            throw new BadRequestException(`Flight ${next.flightNumber} has no ${leg.cabinClass} cabin`);
        }
        await this.assertRoundTripOrder(booking, legIndex, next);
        // Same passengers, same cabin, today's fare of the new flight
        const newFare = round2(booking.passengers.reduce((sum, p) => sum + cabin.prices[p.type], 0));
        return { booking, legIndex, leg, current, next, cabin, newFare, now };
    }

    /** A pending change that may still be paid (its hold plus the grace period has not passed) */
    private activePending(booking: FlightBookingDocument, now: Date) {
        const pc = booking.pendingChange;
        return pc && pc.expiresAt.getTime() + CHANGE_GRACE_MS > now.getTime() ? pc : null;
    }

    private pendingView(booking: FlightBookingDocument, pc: NonNullable<FlightBookingDocument['pendingChange']>) {
        return {
            bookingId: booking._id.toString(),
            reference: booking.reference,
            legIndex: pc.legIndex,
            newFlightId: pc.toFlight.toString(),
            difference: pc.difference,
            currency: booking.currency,
            expiresAt: pc.expiresAt,
        };
    }

    private legUpdate(legIndex: number, next: FlightDocument, cabinId: Types.ObjectId) {
        return {
            [`legs.${legIndex}.flight`]: next._id,
            [`legs.${legIndex}.cabinId`]: cabinId,
            [`legs.${legIndex}.flightNumber`]: next.flightNumber,
            [`legs.${legIndex}.departureTime`]: next.departureTime,
        };
    }

    private changeEntry(now: Date, legIndex: number, leg: FlightBookingDocument['legs'][number], current: FlightDocument | null, next: FlightDocument) {
        return {
            changedAt: now,
            legIndex,
            fromFlight: leg.flight,
            fromFlightNumber: leg.flightNumber,
            fromDeparture: current?.departureTime ?? leg.departureTime,
            toFlight: next._id,
            toFlightNumber: next.flightNumber,
            toDeparture: next.departureTime,
        };
    }

    private notifyChanged(updated: FlightBookingDocument, fromNumber: string, next: FlightDocument, extra: string) {
        return this.notifications.notify(
            updated.user,
            NotificationType.BOOKING_CHANGED,
            'Flight booking changed',
            `Booking ${updated.reference}: flight ${fromNumber} was changed to ${next.flightNumber} ` +
                `departing ${next.departureTime.toISOString().slice(0, 16).replace('T', ' ')} UTC. Your e-ticket is updated.` +
                extra,
            { bookingType: 'flight', bookingId: updated._id.toString(), reference: updated.reference },
        );
    }

    private async getNewFlight(id: string, now: Date): Promise<FlightDocument> {
        const flight = await this.flightModel.findById(id).exec();
        if (!flight || !(await this.airlines.isActive(flight.airline))) {
            throw new NotFoundException('New flight not found');
        }
        if (flight.status !== FlightStatus.SCHEDULED) {
            throw new BadRequestException(`Flight ${flight.flightNumber} is ${flight.status}`);
        }
        if (flight.departureTime <= now) {
            throw new BadRequestException(`Flight ${flight.flightNumber} has already departed`);
        }
        return flight;
    }

    /** Round trip: the outbound must still land before the return leaves */
    private async assertRoundTripOrder(booking: FlightBookingDocument, legIndex: number, next: FlightDocument) {
        if (booking.legs.length < 2) return;
        const otherLeg = booking.legs[legIndex === 0 ? 1 : 0];
        const other = await this.flightModel.findById(otherLeg.flight, { departureTime: 1, arrivalTime: 1 }).lean().exec();
        if (!other) return;
        if (legIndex === 0 && next.arrivalTime >= other.departureTime) {
            throw new BadRequestException('The new outbound flight must land before your return flight leaves');
        }
        if (legIndex === 1 && next.departureTime <= other.arrivalTime) {
            throw new BadRequestException('The new return flight must leave after your outbound flight lands');
        }
    }
}
