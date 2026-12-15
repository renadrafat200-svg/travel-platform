import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomInt } from 'crypto';
import { Model, QueryFilter, Types } from 'mongoose';
import { AirlinesService } from '../airlines/airlines.service';
import { PaginationQueryDto, paginate } from '../common/dto/pagination-query.dto';
import { ProviderType, Role } from '../common/enums/role.enum';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { assertManagesProvider, assertOwnerOrAdmin } from '../common/utils/ownership';
import { FlightsService } from '../flights/flights.service';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { Flight, FlightDocument, FlightStatus } from '../flights/schemas/flight.schema';
import {
    CancelFlightBookingDto,
    CreateFlightBookingDto,
    FlightBookingsQueryDto,
    HoldFlightDto,
    LegSelectionDto,
    BookingGroup,
    MyFlightBookingsQueryDto,
    PassengerDto,
} from './dto/flight-booking.dto';
import {
    CHILD_MAX_AGE,
    HOLD_MINUTES,
    INFANT_MAX_AGE,
    MAX_ACTIVE_HOLDS_PER_USER,
    MAX_PASSENGERS,
} from './flight-booking.constants';
import {
    BookingLeg,
    BookingStatus,
    FlightBooking,
    FlightBookingDocument,
    Passenger,
    PassengerType,
    RefundStatus,
} from './schemas/flight-booking.schema';
import { SeatAssignment } from './schemas/seat-assignment.schema';
import { SeatInventoryService } from './seat-inventory.service';
import { ReferenceDataService } from '../reference-data/reference-data.service';
import { utcToLocal } from '../flights/time-zone.util';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** No 0/O or 1/I, so references are easy to read out loud */
const REFERENCE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** FLT-25: "My bookings" groups (same idea as hotel reservations, HTL-20) */
const GROUP_FILTERS: Record<
    BookingGroup,
    { statuses: BookingStatus[]; sort: Record<string, 1 | -1> }
> = {
    upcoming: {
        statuses: [BookingStatus.PENDING, BookingStatus.CONFIRMED],
        sort: { 'legs.0.departureTime': 1, _id: 1 },
    },
    past: {
        statuses: [BookingStatus.COMPLETED],
        sort: { 'legs.0.departureTime': -1, _id: -1 },
    },
    cancelled: {
        statuses: [BookingStatus.CANCELLED, BookingStatus.EXPIRED],
        sort: { updatedAt: -1, _id: -1 },
    },
};

/** What cancelling a booking right now would give back (FLT-26) */
export interface RefundQuote {
    cancellable: boolean;
    /** Why it cannot be cancelled, when cancellable is false */
    reason?: string;
    paid: boolean;
    /** Hours left until the OUTBOUND flight leaves (its current time) */
    hoursBeforeDeparture: number | null;
    refundPercent: number;
    refundAmount: number;
    totalAmount: number;
    currency: string;
}

@Injectable()
export class FlightBookingsService {
    private readonly logger = new Logger(FlightBookingsService.name);

    constructor(
        @InjectModel(FlightBooking.name)
        private readonly bookingModel: Model<FlightBooking>,
        @InjectModel(Flight.name) private readonly flightModel: Model<Flight>,
        @InjectModel(SeatAssignment.name)
        private readonly seatAssignmentModel: Model<SeatAssignment>,
        private readonly seats: SeatInventoryService,
        private readonly flights: FlightsService,
        private readonly airlines: AirlinesService,
        private readonly notifications: NotificationsService,
        private readonly users: UsersService,
        private readonly reference: ReferenceDataService,
    ) { }

    /** Airport IATA -> IANA time zone, so booking views can show local departure times (GEN-06) */
    private zones = new Map<string, string>();

    private async loadZones() {
        try {
            const airports = await this.reference.listAirports({} as never);
            this.zones = new Map(airports.map((a) => [a.iataCode, a.timeZone]));
        } catch {
            /* the next view falls back to UTC only */
        }
    }

    /** Local departure time at the origin airport: "2026-12-21T08:30" (GEN-06) */
    private departureLocal(origin: string, at: Date) {
        const tz = this.zones.get(origin);
        if (!tz) {
            if (!this.zones.size) void this.loadZones();
            return { departureLocal: undefined, departureTimeZone: undefined };
        }
        return { departureLocal: utcToLocal(at, tz), departureTimeZone: tz };
    }

    /** Nest calls this at startup. When an airline cancels a flight (FLT-06), its bookings are cancelled here too */
    onModuleInit() {
        void this.loadZones();
        this.flights.onFlightCancelled((flightId, reason) => this.cancelAllForFlight(flightId, reason));
    }

    // =====================================================================================
    // Booking with a seat hold (FLT-22)
    // =====================================================================================

    /**
     * Step 1 (FLT-22): hold seats for HOLD_MINUTES. Only the flights, cabin and passenger
     * counts are needed here; names, dates of birth and bags come in step 2.
     * The hold is saved as a pending booking whose price already includes the fares.
     */
    async hold(user: AuthUser, dto: HoldFlightDto) {
        await this.users.assertCanBook(user.id); // ACC-02 (optional): confirmed email first
        const counts = {
            adults: dto.adults,
            children: dto.children ?? 0,
            infants: dto.infants ?? 0,
        };
        if (counts.adults + counts.children + counts.infants > MAX_PASSENGERS) {
            throw new BadRequestException(`At most ${MAX_PASSENGERS} passengers per booking`);
        }
        if (counts.infants > counts.adults) {
            throw new BadRequestException('Each infant must travel on the lap of a different adult');
        }

        const activeHolds = await this.bookingModel.countDocuments({
            user: new Types.ObjectId(user.id),
            status: BookingStatus.PENDING,
            holdExpiresAt: { $gt: new Date() },
        });
        if (activeHolds >= MAX_ACTIVE_HOLDS_PER_USER) {
            throw new ConflictException(
                `You already have ${activeHolds} unpaid bookings. Pay for or cancel one first.`,
            );
        }

        // Flights can be booked until they depart (no extra cut-off)
        const cutoff = new Date();

        // 1. Load and check the flight(s)
        const outbound = await this.getBookableFlight(dto.outbound, cutoff);
        const back = dto.returnFlight ? await this.getBookableFlight(dto.returnFlight, cutoff) : null;
        if (back) {
            if (
                back.flight.origin !== outbound.flight.destination ||
                back.flight.destination !== outbound.flight.origin
            ) {
                throw new BadRequestException(
                    `The return flight must go from ${outbound.flight.destination} back to ${outbound.flight.origin}`,
                );
            }
            if (back.flight.departureTime <= outbound.flight.arrivalTime) {
                throw new BadRequestException(
                    'The return flight must leave after the outbound flight lands',
                );
            }
            if (back.flight.currency !== outbound.flight.currency) {
                throw new BadRequestException(
                    'Both flights must be priced in the same currency to be booked together. Book them separately.',
                );
            }
        }

        // 2. Price the fares (bags are added in step 2), copied into the booking
        const types = this.typesFromCounts(counts);
        const seatCount = counts.adults + counts.children; // infants do not get a seat
        const legs: BookingLeg[] = [];
        for (const sel of back ? [outbound, back] : [outbound]) {
            legs.push(await this.priceLeg(sel.flight, sel.cabinId, types, 0, seatCount));
        }
        const totalAmount = round2(legs.reduce((sum, l) => sum + l.amount, 0));

        // 3. Take the seats: all flights or none, each one atomically
        const requests = legs.map((l) => ({
            flightId: l.flight,
            cabinId: l.cabinId,
            seats: l.seats,
            departsAfter: cutoff,
        }));
        await this.seats.takeAll(requests);

        // 4. Save the hold. If saving fails, give the seats back.
        try {
            const booking = await this.createWithUniqueReference({
                user: new Types.ObjectId(user.id),
                legs,
                passengerCounts: counts,
                passengers: [],
                totalAmount,
                currency: outbound.flight.currency,
                status: BookingStatus.PENDING,
                holdExpiresAt: new Date(Date.now() + HOLD_MINUTES * MINUTE),
            });
            return this.toView(booking);
        } catch (err) {
            await this.seats.releaseAll(requests);
            throw err;
        }
    }

    /**
     * Step 2 (FLT-19, FLT-21): passenger details and extra baggage for a hold.
     * The passengers must match the counts that were held (worked out from dates of birth),
     * and the hold must still be running. Can be sent again to correct details before paying.
     */
    async addPassengerDetails(user: AuthUser, dto: CreateFlightBookingDto) {
        const booking = await this.getOwned(user, dto.holdId);
        if (booking.status !== BookingStatus.PENDING) {
            throw new BadRequestException(`This hold is ${booking.status}. Start a new one.`);
        }

        const passengers = this.buildPassengers(dto.passengers, booking.legs[0].departureTime);
        const got = {
            adults: passengers.filter((p) => p.type === PassengerType.ADULT).length,
            children: passengers.filter((p) => p.type === PassengerType.CHILD).length,
            infants: passengers.filter((p) => p.type === PassengerType.INFANT).length,
        };
        const held = booking.passengerCounts;
        if (
            got.adults !== held.adults ||
            got.children !== held.children ||
            got.infants !== held.infants
        ) {
            throw new BadRequestException(
                `Seats were held for ${held.adults} adult(s), ${held.children} child(ren) and ` +
                `${held.infants} infant(s), but these dates of birth give ${got.adults}, ` +
                `${got.children} and ${got.infants}. Start a new hold with the right counts.`,
            );
        }

        // Re-price each flight with the extra bags
        const bags = passengers.reduce((sum, p) => sum + p.extraBags, 0);
        const mostBagsOnePassenger = Math.max(0, ...passengers.map((p) => p.extraBags));
        const legs = [];
        for (const leg of booking.toObject().legs) {
            const baggageAmount = await this.baggageFee(
                leg.airline,
                leg.flightNumber,
                bags,
                mostBagsOnePassenger,
            );
            legs.push({ ...leg, baggageAmount, amount: round2(leg.fareAmount + baggageAmount) });
        }
        const totalAmount = round2(legs.reduce((sum, l) => sum + l.amount, 0));

        const updated = await this.bookingModel
            .findOneAndUpdate(
                { _id: booking._id, status: BookingStatus.PENDING, holdExpiresAt: { $gt: new Date() } },
                { $set: { passengers, legs, totalAmount, detailsAddedAt: new Date() } },
                { returnDocument: 'after' },
            )
            .exec();
        if (!updated) {
            throw new ConflictException('The seat hold expired. Start a new one.');
        }
        return this.toView(updated);
    }

    // =====================================================================================
    // Viewing
    // =====================================================================================

    /** The logged-in user's own flight bookings, newest first */
    async findMine(user: AuthUser, query: MyFlightBookingsQueryDto) {
        const mine = { user: new Types.ObjectId(user.id) };
        await this.expireOverdue(mine);
        await this.completeDeparted(mine);

        const page = async (filter: QueryFilter<FlightBooking>, sort: Record<string, 1 | -1>) => {
            const [docs, total] = await Promise.all([
                this.bookingModel
                    .find(filter)
                    .sort(sort)
                    .skip(query.skip)
                    .limit(query.limit)
                    .exec(),
                this.bookingModel.countDocuments(filter).exec(),
            ]);
            return paginate(
                docs.map((d) => this.toView(d)),
                total,
                query,
            );
        };
        const groupPage = (group: BookingGroup) => {
            const { statuses, sort } = GROUP_FILTERS[group];
            return page({ ...mine, status: { $in: statuses } }, sort);
        };

        // One exact status: flat list, newest first
        if (query.status) {
            return page({ ...mine, status: query.status }, { createdAt: -1, _id: -1 });
        }
        // FLT-25: Upcoming / Past / Cancelled
        if (query.group) return { group: query.group, ...(await groupPage(query.group)) };
        const [upcoming, past, cancelled] = await Promise.all([
            groupPage('upcoming'),
            groupPage('past'),
            groupPage('cancelled'),
        ]);
        return { upcoming, past, cancelled };
    }

    /** One booking. Only its owner or an admin can open it (403 otherwise). */
    async findOne(user: AuthUser, id: string) {
        const booking = await this.getOwned(user, id);
        return this.toView(booking);
    }

    /** FLT-26: what cancelling would refund right now, without cancelling anything */
    async cancelPreview(user: AuthUser, id: string): Promise<RefundQuote & { reference: string; status: BookingStatus }> {
        const booking = await this.getOwned(user, id);
        return {
            reference: booking.reference,
            status: booking.status,
            ...(await this.refundQuote(booking)),
        };
    }

    /**
 * E-ticket for a confirmed booking: ticket numbers, passengers, and the flights with
 * their CURRENT times (so a schedule change shows up on the ticket).
 */
    async eTicket(user: AuthUser, id: string) {
        const booking = await this.getOwned(user, id);
        if (booking.status !== BookingStatus.CONFIRMED && booking.status !== BookingStatus.COMPLETED) {
            throw new BadRequestException('E-tickets are only available for confirmed (paid) bookings');
        }
        const flights = await Promise.all(
            booking.legs.map(async (leg) => {
                const flight = await this.flightModel.findById(leg.flight).exec();
                return flight ? this.flights.fullView(flight) : null;
            }),
        );
        // FLT-28 (optional): chosen seats
        const seats = await this.seatAssignmentModel.find({ booking: booking._id }).lean().exec();
        const seatOf = (flight: Types.ObjectId, i: number) =>
            seats.find((s) => s.flight.equals(flight) && s.passengerIndex === i)?.seat ?? null;
        return {
            reference: booking.reference,
            status: booking.status,
            issuedAt: booking.confirmedAt,
            totalPaid: booking.totalAmount,
            currency: booking.currency,
            flights: booking.legs.map((leg, i) => {
                const f = flights[i];
                return {
                    flightNumber: f?.flightNumber ?? leg.flightNumber,
                    airline: f?.airline,
                    cabinClass: leg.cabinClass,
                    flightStatus: f?.status,
                    departure: f?.departure,
                    arrival: f?.arrival,
                    durationMinutes: f?.durationMinutes,
                    passengers: booking.passengers.map((p, j) => ({
                        name: `${p.firstName} ${p.lastName}`,
                        passportNumber: p.passportNumber ?? null,
                        type: p.type,
                        seat: seatOf(leg.flight, j),
                        ticketNumber: leg.ticketNumbers[j],
                        extraBags: p.extraBags,
                    })),
                };
            }),
        };
    }

    /** Airline moderator: everyone with a confirmed ticket on one of their flights (used by the export) */
    async passengerList(user: AuthUser, flightId: string) {
        const flight = await this.getManagedFlight(user, flightId);

        const bookings = await this.bookingModel
            .find({
                'legs.flight': flight._id,
                status: { $in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
            })
            .sort({ confirmedAt: 1 })
            .exec();

        const seats = await this.seatAssignmentModel.find({ flight: flight._id }).lean().exec();
        const items = bookings.flatMap((b) => {
            const leg = b.legs.find((l) => l.flight.equals(flight._id))!;
            return b.passengers.map((p, i) => ({
                bookingReference: b.reference,
                name: `${p.firstName} ${p.lastName}`,
                type: p.type,
                dateOfBirth: p.dateOfBirth,
                passportNumber: p.passportNumber ?? '',
                seat: seats.find((s) => s.booking.equals(b._id) && s.passengerIndex === i)?.seat ?? '',
                cabinClass: leg.cabinClass,
                extraBags: p.extraBags,
                ticketNumber: leg.ticketNumbers[i],
            }));
        });
        return {
            flight: this.flightSummary(flight),
            totalPassengers: items.length,
            seatedPassengers: items.filter((p) => p.type !== PassengerType.INFANT).length,
            infants: items.filter((p) => p.type === PassengerType.INFANT).length,
            items,
        };
    }

    /** FLT-29: airline moderator sees the bookings on one of their flights */
    async bookingsForFlight(user: AuthUser, flightId: string, query: FlightBookingsQueryDto) {
        const flight = await this.getManagedFlight(user, flightId);
        const filter: QueryFilter<FlightBooking> = { 'legs.flight': flight._id };
        if (query.status) filter.status = query.status;
        const [docs, total] = await Promise.all([
            this.bookingModel
                .find(filter)
                .sort({ createdAt: -1 })
                .skip(query.skip)
                .limit(query.limit)
                .exec(),
            this.bookingModel.countDocuments(filter).exec(),
        ]);
        const items = docs.map((b) => {
            const leg = b.legs.find((l) => l.flight.equals(flight._id))!;
            return {
                id: b._id.toString(),
                reference: b.reference,
                status: b.status,
                cabinClass: leg.cabinClass,
                seats: leg.seats,
                passengerCounts: b.passengerCounts,
                passengers: b.passengers.map((p) => `${p.firstName} ${p.lastName}`),
                amount: leg.amount,
                currency: b.currency,
                createdAt: b.createdAt,
                confirmedAt: b.confirmedAt,
                cancelledAt: b.cancelledAt,
            };
        });
        return { flight: this.flightSummary(flight), ...paginate(items, total, query) };
    }

    /** FLT-29: passenger list of a flight as a CSV file (confirmed tickets only) */
    async exportPassengersCsv(user: AuthUser, flightId: string) {
        const { flight, items } = await this.passengerList(user, flightId);
        const cell = (v: unknown) => {
            const text = String(v ?? '');
            // quote every cell; double any quotes; stop spreadsheet formula injection
            return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
        };
        const header = [
            'Booking reference',
            'Ticket number',
            'Name',
            'Type',
            'Date of birth',
            'Passport/ID',
            'Seat',
            'Cabin',
            'Extra bags',
        ];
        const rows = items.map((p) => [
            p.bookingReference,
            p.ticketNumber,
            p.name,
            p.type,
            p.dateOfBirth,
            p.passportNumber,
            p.seat,
            p.cabinClass,
            p.extraBags,
        ]);
        return {
            fileName: `passengers-${flight.flightNumber}-${flight.departureUtc.slice(0, 10)}.csv`,
            csv: [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n',
        };
    }

    // =====================================================================================
    // Cancelling
    // =====================================================================================

    /**
     * User cancels their booking.
     * - pending (not paid yet): seats go back, nothing to refund
     * - confirmed: seats go back, refund = the airline's cancellation policy for the time left
     *   before the OUTBOUND flight, applied to the whole booking (also for a round trip).
     *   Member 6 sends the money back.
     */
    async cancel(user: AuthUser, id: string, dto: CancelFlightBookingDto) {
        const booking = await this.getOwned(user, id);
        const by = user.role === Role.ADMIN ? 'admin' : 'user';

        if (booking.status === BookingStatus.PENDING) {
            const updated = await this.bookingModel
                .findOneAndUpdate(
                    { _id: booking._id, status: BookingStatus.PENDING },
                    {
                        $set: {
                            status: BookingStatus.CANCELLED,
                            cancelledAt: new Date(),
                            cancelledBy: by,
                            cancellationReason: dto.reason,
                            refundPercent: 0,
                            refundAmount: 0,
                            refundStatus: RefundStatus.NONE,
                        },
                    },
                    { returnDocument: 'after' },
                )
                .exec();
            if (!updated) throw new ConflictException('This booking changed meanwhile; please reload it');
            await this.releaseSeats(updated);
            return this.toView(updated);
        }

        if (booking.status !== BookingStatus.CONFIRMED) {
            throw new BadRequestException(`This booking is already ${booking.status}`);
        }

        // Confirmed: one refund tier for the whole booking, from the outbound flight's CURRENT time
        const quote = await this.refundQuote(booking);
        if (!quote.cancellable) throw new BadRequestException(quote.reason);
        const { refundPercent, refundAmount } = quote;

        const updated = await this.bookingModel
            .findOneAndUpdate(
                { _id: booking._id, status: BookingStatus.CONFIRMED },
                {
                    $set: {
                        status: BookingStatus.CANCELLED,
                        cancelledAt: new Date(),
                        cancelledBy: by,
                        cancellationReason: dto.reason,
                        refundPercent,
                        refundAmount,
                        refundStatus: refundAmount > 0 ? RefundStatus.PENDING : RefundStatus.NONE,
                    },
                },
                { returnDocument: 'after' },
            )
            .exec();
        if (!updated) throw new ConflictException('This booking changed meanwhile; please reload it');
        await this.releaseSeats(updated);
        await this.releasePendingChange(booking); // FLT-27: an unpaid change to another flight
        // PAY-03: the Stripe refund is issued by PaymentsService (Member 6), which picks up refundStatus "pending".
        await this.notifications.notify(
            updated.user,
            NotificationType.BOOKING_CANCELLED,
            'Flight booking cancelled',
            `Your flight booking ${updated.reference} was cancelled.` +
                (refundAmount > 0
                    ? ` A refund of ${refundAmount} ${updated.currency} is being processed.`
                    : " No refund is due under the airline's policy."),
            { bookingType: 'flight', bookingId: updated._id.toString(), reference: updated.reference },
        );
        return this.toView(updated);
    }

    /**
     * The airline cancelled a flight (called automatically from FlightsService.cancel).
     * Every booking on it is cancelled; paid ones get a FULL refund, whatever the policy says.
     */
    async cancelAllForFlight(flightId: Types.ObjectId, reason?: string) {
        const bookings = await this.bookingModel
            .find({
                'legs.flight': flightId,
                status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
            })
            .exec();

        let cancelled = 0;
        for (const b of bookings) {
            const paid = b.status === BookingStatus.CONFIRMED;
            const updated = await this.bookingModel
                .findOneAndUpdate(
                    { _id: b._id, status: b.status },
                    {
                        $set: {
                            status: BookingStatus.CANCELLED,
                            cancelledAt: new Date(),
                            cancelledBy: 'airline',
                            cancellationReason: reason ?? 'Flight cancelled by the airline',
                            refundPercent: paid ? 100 : 0,
                            refundAmount: paid ? b.totalAmount : 0,
                            refundStatus: paid && b.totalAmount > 0 ? RefundStatus.PENDING : RefundStatus.NONE,
                        },
                    },
                    { returnDocument: 'after' },
                )
                .exec();
            if (!updated) continue; // someone else changed it first; they already handled the seats
            await this.releaseSeats(updated);
            await this.releasePendingChange(b); // FLT-27: an unpaid change to another flight
            cancelled++;
            // PAY-03: paid bookings are refunded in full by PaymentsService (refundStatus "pending").
            await this.notifications.notify(
                updated.user,
                NotificationType.FLIGHT_CANCELLED,
                'Flight cancelled by the airline',
                `The airline cancelled a flight in your booking ${updated.reference}.` +
                    (paid ? ` You will get a full refund of ${updated.totalAmount} ${updated.currency}.` : ''),
                { bookingType: 'flight', bookingId: updated._id.toString(), reference: updated.reference },
            );
        }
        if (cancelled)
            this.logger.log(
                `Cancelled ${cancelled} booking(s) on cancelled flight ${flightId.toString()}`,
            );
        return { cancelled };
    }

    // =====================================================================================
    // Hold expiry
    // =====================================================================================

    /**
     * Expires every pending booking whose hold time has passed and gives its seats back.
     * Called every minute by HoldExpiryJob, and also just before a user lists their bookings.
     */
    async expireOverdue(extraFilter: QueryFilter<FlightBooking> = {}): Promise<number> {
        const overdue = await this.bookingModel
            .find(
                {
                    ...extraFilter,
                    status: BookingStatus.PENDING,
                    holdExpiresAt: { $lte: new Date() },
                },
                { _id: 1 },
            )
            .limit(500)
            .lean()
            .exec();

        let count = 0;
        for (const { _id } of overdue) {
            // The status condition makes this safe even if two jobs run at once:
            // only one of them can turn "pending" into "expired", so seats are returned once.
            const expired = await this.bookingModel
                .findOneAndUpdate(
                    {
                        _id,
                        status: BookingStatus.PENDING,
                        holdExpiresAt: { $lte: new Date() },
                    },
                    { $set: { status: BookingStatus.EXPIRED, expiredAt: new Date() } },
                    { returnDocument: 'after' },
                )
                .exec();
            if (!expired) continue;
            await this.releaseSeats(expired);
            count++;
        }
        return count;
    }

    /** Member 1 (ACC-17): every flight booking, filterable by status, airline, user and departure date range */
    async listAll(
        query: PaginationQueryDto & {
            status?: BookingStatus;
            airlineId?: string;
            userId?: string;
            from?: Date;
            to?: Date;
        },
    ) {
        await this.expireOverdue();
        await this.completeDeparted();
        const filter: QueryFilter<FlightBooking> = {};
        if (query.status) filter.status = query.status;
        if (query.airlineId) filter['legs.airline'] = new Types.ObjectId(query.airlineId);
        if (query.userId) filter.user = new Types.ObjectId(query.userId);
        if (query.from || query.to) {
            filter['legs.0.departureTime'] = {
                ...(query.from && { $gte: query.from }),
                ...(query.to && { $lte: query.to }),
            };
        }
        const [docs, total] = await Promise.all([
            this.bookingModel
                .find(filter)
                .sort({ createdAt: -1 })
                .skip(query.skip)
                .limit(query.limit)
                .exec(),
            this.bookingModel.countDocuments(filter).exec(),
        ]);
        return paginate(
            docs.map((d) => ({ ...this.toView(d), bookingType: 'flight' as const, user: d.user.toString() })),
            total,
            query,
        );
    }

    // =====================================================================================
    // For Member 6 (payments). Same idea as the hotel booking service.
    // =====================================================================================

    /** What to charge. Throws if the booking is not the user's, not pending, or the hold ran out. */
    async getForPayment(user: AuthUser, id: string) {
        const booking = await this.getOwned(user, id);
        if (booking.status !== BookingStatus.PENDING) {
            throw new BadRequestException(`This booking is ${booking.status} and cannot be paid`);
        }
        if (booking.passengers.length === 0) {
            throw new BadRequestException(
                'Add passenger details first (POST /api/flight-bookings), then pay',
            );
        }
        return {
            bookingType: 'flight' as const,
            bookingId: booking._id.toString(),
            reference: booking.reference,
            amount: booking.totalAmount,
            currency: booking.currency,
            holdExpiresAt: booking.holdExpiresAt,
        };
    }

    /**
     * Call ONLY after the Stripe webhook says the payment succeeded.
     * Confirms the booking and issues one ticket number per passenger per flight.
     * Throws 409 if the hold already expired (then Member 6 must refund the payment).
     */
    async confirm(id: string, paymentReference: string) {
        const booking = await this.bookingModel.findById(id).exec();
        if (!booking) throw new NotFoundException('Booking not found');
        // Webhook delivered again: this payment already confirmed the booking (it may be cancelled or
        // completed by now; a cancellation refund is handled separately), so nothing to do and nothing to refund
        if (booking.status === BookingStatus.CONFIRMED || booking.paymentReference === paymentReference) return this.toView(booking);

        const airlines = await this.airlines.summaries(booking.legs.map((l) => l.airline));
        // toObject() first: spreading a Mongoose sub-document would not copy its fields
        const legs = booking.toObject().legs.map((leg) => ({
            ...leg,
            ticketNumbers: booking.passengers.map(() =>
                this.ticketNumber(airlines.get(leg.airline.toString())?.iataCode),
            ),
        }));

        const confirmed = await this.bookingModel
            .findOneAndUpdate(
                {
                    _id: booking._id,
                    status: BookingStatus.PENDING,
                    holdExpiresAt: { $gt: new Date() },
                    'passengers.0': { $exists: true },
                },
                {
                    $set: {
                        status: BookingStatus.CONFIRMED,
                        confirmedAt: new Date(),
                        paymentReference,
                        legs,
                    },
                },
                { returnDocument: 'after' },
            )
            .exec();
        if (!confirmed) {
            // Two deliveries of the same webhook at the same moment: the other one just confirmed it
            const now = await this.bookingModel.findById(id).exec();
            if (now && now.paymentReference === paymentReference) return this.toView(now);
            throw new ConflictException(
                'The seat hold expired, the booking was cancelled, or passenger details are missing',
            );
        }
        await this.notifications.notify(
            confirmed.user,
            NotificationType.BOOKING_CONFIRMED,
            'Flight booking confirmed',
            `Your payment was received and booking ${confirmed.reference} is confirmed. Your e-tickets are ready.`,
            { bookingType: 'flight', bookingId: confirmed._id.toString(), reference: confirmed.reference },
        );
        return this.toView(confirmed);
    }

    /** PAY-03: Member 6 calls this when the Stripe refund succeeded (or failed). Same as hotel bookings. */
    async markRefunded(id: string, refundReference?: string, failed = false) {
        await this.bookingModel
            .updateOne(
                { _id: id, refundStatus: { $in: [RefundStatus.PENDING, RefundStatus.FAILED] } },
                {
                    $set: {
                        refundStatus: failed ? RefundStatus.FAILED : RefundStatus.REFUNDED,
                        ...(refundReference && { refundReference }),
                    },
                },
            )
            .exec();
    }

    /**
     * FLT-26: the refund for cancelling now. The tier is chosen by the time left before the
     * OUTBOUND flight (its current departure time) and applies to the whole booking,
     * including the return flight of a round trip.
     */
    private async refundQuote(booking: FlightBookingDocument): Promise<RefundQuote> {
        const base = {
            paid: booking.status === BookingStatus.CONFIRMED,
            totalAmount: booking.totalAmount,
            currency: booking.currency,
        };
        const none = { hoursBeforeDeparture: null, refundPercent: 0, refundAmount: 0 };
        if (booking.status !== BookingStatus.PENDING && booking.status !== BookingStatus.CONFIRMED) {
            return { ...base, ...none, cancellable: false, reason: `This booking is already ${booking.status}` };
        }
        const outbound = booking.legs[0];
        const flight = await this.flightModel
            .findById(outbound.flight, { departureTime: 1 })
            .lean()
            .exec();
        const departure = flight?.departureTime ?? outbound.departureTime;
        const hoursLeft = (departure.getTime() - Date.now()) / HOUR;
        const hoursBeforeDeparture = Math.max(0, Math.round(hoursLeft * 10) / 10);
        if (booking.status === BookingStatus.PENDING) {
            // Not paid yet: cancelling just gives the seats back
            return { ...base, cancellable: true, hoursBeforeDeparture, refundPercent: 0, refundAmount: 0 };
        }
        if (hoursLeft <= 0) {
            return {
                ...base,
                ...none,
                hoursBeforeDeparture: 0,
                cancellable: false,
                reason: `Flight ${outbound.flightNumber} has already departed, so this booking can no longer be cancelled`,
            };
        }
        const refundPercent = await this.airlines.refundPercent(outbound.airline, hoursLeft);
        return {
            ...base,
            cancellable: true,
            hoursBeforeDeparture,
            refundPercent,
            refundAmount: round2((booking.totalAmount * refundPercent) / 100),
        };
    }

    /**
     * Confirmed bookings whose flights have ALL departed become "completed" (they move to Past).
     * Uses the flights' current times, so a rescheduled flight is handled correctly, and copies
     * a changed departure time onto the booking (so lists show and sort by the new time).
     * Called every minute by HoldExpiryJob, and before a user lists their bookings.
     */
    async completeDeparted(extraFilter: QueryFilter<FlightBooking> = {}): Promise<number> {
        const now = new Date();
        const candidates = await this.bookingModel
            .find(
                { ...extraFilter, status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] } },
                { legs: 1, status: 1 },
            )
            .limit(1000)
            .lean()
            .exec();
        if (!candidates.length) return 0;
        const flightIds = [...new Set(candidates.flatMap((b) => b.legs.map((l) => l.flight.toString())))];
        const flights = await this.flightModel
            .find({ _id: { $in: flightIds } }, { departureTime: 1 })
            .lean()
            .exec();
        const departure = new Map(flights.map((f) => [f._id.toString(), f.departureTime]));
        let count = 0;
        for (const b of candidates) {
            // Flight rescheduled by the airline: keep the booking's copy of the time in step
            const moved: Record<string, Date> = {};
            b.legs.forEach((l, i) => {
                const live = departure.get(l.flight.toString());
                if (live && live.getTime() !== l.departureTime.getTime()) {
                    moved[`legs.${i}.departureTime`] = live;
                }
            });
            if (Object.keys(moved).length) {
                await this.bookingModel.updateOne({ _id: b._id }, { $set: moved }).exec();
            }
            if (b.status !== BookingStatus.CONFIRMED) continue;
            const allDeparted = b.legs.every(
                (l) => (departure.get(l.flight.toString()) ?? l.departureTime) <= now,
            );
            if (!allDeparted) continue;
            const res = await this.bookingModel
                .updateOne(
                    { _id: b._id, status: BookingStatus.CONFIRMED },
                    { $set: { status: BookingStatus.COMPLETED, completedAt: now } },
                )
                .exec();
            count += res.modifiedCount;
        }
        return count;
    }

    // =====================================================================================
    // Private helpers
    // =====================================================================================

    private async getBookableFlight(sel: LegSelectionDto, cutoff: Date) {
        const flight = await this.flightModel.findById(sel.flightId).exec();
        if (!flight) throw new NotFoundException('Flight not found');
        if (!(await this.airlines.isActive(flight.airline))) {
            throw new NotFoundException('Flight not found'); // deactivated airline: hidden from the public
        }
        if (flight.status !== FlightStatus.SCHEDULED) {
            throw new BadRequestException(`Flight ${flight.flightNumber} is cancelled`);
        }
        if (flight.departureTime <= cutoff) {
            throw new BadRequestException(
                `Flight ${flight.flightNumber} has already departed and can no longer be booked`,
            );
        }
        const cabin = flight.cabins.find((c) => c.cabinClass === sel.cabinClass);
        if (!cabin) {
            throw new BadRequestException(`Flight ${flight.flightNumber} has no ${sel.cabinClass} cabin`);
        }
        return { flight, cabinId: cabin._id };
    }

    private buildPassengers(list: PassengerDto[], travelDate: Date): Passenger[] {
        const passengers = list.map((p) => {
            const age = this.ageOn(p.dateOfBirth, travelDate);
            const type =
                age < INFANT_MAX_AGE
                    ? PassengerType.INFANT
                    : age < CHILD_MAX_AGE
                        ? PassengerType.CHILD
                        : PassengerType.ADULT;
            if (type === PassengerType.INFANT && (p.extraBags ?? 0) > 0) {
                throw new BadRequestException('Infants cannot have extra bags');
            }
            return {
                firstName: p.firstName.trim(),
                lastName: p.lastName.trim(),
                dateOfBirth: p.dateOfBirth,
                passportNumber: p.passportNumber.trim().toUpperCase(),
                type,
                extraBags: p.extraBags ?? 0,
            };
        });
        const documents = passengers.map((p) => p.passportNumber);
        if (new Set(documents).size !== documents.length) {
            throw new BadRequestException(
                'Two passengers have the same passport/ID number. Each passenger needs their own.',
            );
        }
        const adults = passengers.filter((p) => p.type === PassengerType.ADULT).length;
        const infants = passengers.filter((p) => p.type === PassengerType.INFANT).length;
        if (adults === 0) {
            throw new BadRequestException('Every booking needs at least one adult (12 or older)');
        }
        if (infants > adults) {
            throw new BadRequestException('Each infant must travel on the lap of a different adult');
        }
        return passengers;
    }

    /** Full years between the date of birth and the travel date */
    private ageOn(dob: string, on: Date): number {
        const [y, m, d] = dob.split('-').map(Number);
        const birth = new Date(Date.UTC(y, m - 1, d));
        if (
            Number.isNaN(birth.getTime()) ||
            birth.getUTCFullYear() !== y ||
            birth.getUTCMonth() !== m - 1 ||
            birth.getUTCDate() !== d
        ) {
            throw new BadRequestException(`${dob} is not a real date`);
        }
        if (birth > on) throw new BadRequestException('A passenger cannot be born after the flight');
        let age = on.getUTCFullYear() - y;
        const birthdayPassed =
            on.getUTCMonth() > m - 1 || (on.getUTCMonth() === m - 1 && on.getUTCDate() >= d);
        if (!birthdayPassed) age--;
        return age;
    }

    private typesFromCounts(c: { adults: number; children: number; infants: number }) {
        return [
            ...Array<PassengerType>(c.adults).fill(PassengerType.ADULT),
            ...Array<PassengerType>(c.children).fill(PassengerType.CHILD),
            ...Array<PassengerType>(c.infants).fill(PassengerType.INFANT),
        ];
    }

    private async priceLeg(
        flight: FlightDocument,
        cabinId: Types.ObjectId,
        types: PassengerType[],
        bags: number,
        seats: number,
    ): Promise<BookingLeg> {
        const cabin = flight.cabins.id(cabinId)!;
        const fareAmount = round2(types.reduce((sum, t) => sum + cabin.prices[t], 0));
        const baggageAmount = await this.baggageFee(flight.airline, flight.flightNumber, bags);
        return {
            flight: flight._id,
            airline: flight.airline,
            cabinId,
            cabinClass: cabin.cabinClass,
            flightNumber: flight.flightNumber,
            origin: flight.origin,
            destination: flight.destination,
            departureTime: flight.departureTime,
            seats,
            fareAmount,
            baggageAmount,
            amount: round2(fareAmount + baggageAmount),
            ticketNumbers: [],
        };
    }

    /**
     * Price of `bags` extra bags on one flight (FLT-08, FLT-19): the airline's price per extra bag,
     * in EGP. No passenger may add more than the airline's maximum extra bags.
     */
    private async baggageFee(
        airlineId: Types.ObjectId,
        flightNumber: string,
        bags: number,
        mostBagsOnePassenger = 0,
    ): Promise<number> {
        if (bags === 0) return 0;
        const rules = await this.airlines.baggageRules(airlineId);
        if (mostBagsOnePassenger > rules.maxExtraBags) {
            throw new BadRequestException(
                rules.maxExtraBags === 0
                    ? `Extra bags are not sold on flight ${flightNumber}`
                    : `On flight ${flightNumber} each passenger can add at most ${rules.maxExtraBags} extra bag(s)`,
            );
        }
        return round2(bags * rules.extraBagPrice);
    }

    /** Loads a flight and checks the user is its airline's moderator (or an admin) */
    private async getManagedFlight(user: AuthUser, flightId: string): Promise<FlightDocument> {
        if (!Types.ObjectId.isValid(flightId)) throw new BadRequestException('Invalid flight id');
        const flight = await this.flightModel.findById(flightId).exec();
        if (!flight) throw new NotFoundException('Flight not found');
        assertManagesProvider(user, ProviderType.AIRLINE, flight.airline);
        return flight;
    }

    private flightSummary(flight: FlightDocument) {
        return {
            id: flight._id.toString(),
            flightNumber: flight.flightNumber,
            route: `${flight.origin}-${flight.destination}`,
            departureUtc: flight.departureTime.toISOString(),
            ...this.departureLocal(flight.origin, flight.departureTime),
            status: flight.status,
        };
    }

    async getOwned(user: AuthUser, id: string): Promise<FlightBookingDocument> {
        if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid booking id');
        let booking = await this.bookingModel.findById(id).exec();
        if (!booking) throw new NotFoundException('Booking not found');
        assertOwnerOrAdmin(user, booking.user);

        // A hold that ran out but the job has not reached yet: expire it now
        if (booking.status === BookingStatus.PENDING && booking.holdExpiresAt <= new Date()) {
            await this.expireOverdue({ _id: booking._id });
            booking = (await this.bookingModel.findById(id).exec())!;
        }
        // A trip that has fully departed: mark it completed now
        if (booking.status === BookingStatus.CONFIRMED && (await this.completeDeparted({ _id: booking._id }))) {
            booking = (await this.bookingModel.findById(id).exec())!;
        }
        return booking;
    }

    /**
     * FLT-27 (optional): gives back the seats held for an unpaid change to a pricier flight.
     * Atomic: only the call that removes this exact pending change releases its seats.
     */
    async releasePendingChange(booking: FlightBooking): Promise<boolean> {
        const pc = booking.pendingChange;
        if (!pc) return false;
        const res = await this.bookingModel
            .updateOne(
                { _id: booking._id, 'pendingChange.toFlight': pc.toFlight, 'pendingChange.expiresAt': pc.expiresAt },
                { $unset: { pendingChange: 1 } },
            )
            .exec();
        if (res.modifiedCount === 0) return false;
        await this.seats.release(pc.toFlight, pc.toCabinId, pc.seats);
        return true;
    }

    /** Gives the seats back, and frees any chosen seat numbers (FLT-28) */
    private async releaseSeats(booking: FlightBooking) {
        await this.seatAssignmentModel.deleteMany({ booking: booking._id }).exec();
        return this.seats.releaseAll(
            booking.legs.map((l) => ({
                flightId: l.flight,
                cabinId: l.cabinId,
                seats: l.seats,
            })),
        );
    }

    private async createWithUniqueReference(data: Partial<FlightBooking>) {
        for (let attempt = 0; ; attempt++) {
            try {
                return await this.bookingModel.create({
                    ...data,
                    reference: this.newReference(),
                });
            } catch (err) {
                const duplicate = (err as { code?: number }).code === 11000;
                if (!duplicate || attempt >= 4) throw err;
            }
        }
    }

    private newReference(): string {
        let ref = '';
        for (let i = 0; i < 6; i++) ref += REFERENCE_CHARS[randomInt(REFERENCE_CHARS.length)];
        return ref;
    }

    /** e.g. "MS-4829105736" */
    private ticketNumber(airlineCode = 'XX'): string {
        let digits = '';
        for (let i = 0; i < 10; i++) digits += randomInt(10).toString();
        return `${airlineCode}-${digits}`;
    }

    toView(b: FlightBookingDocument) {
        const pending = b.status === BookingStatus.PENDING;
        return {
            id: b._id.toString(),
            reference: b.reference,
            status: b.status,
            holdExpiresAt: pending ? b.holdExpiresAt : undefined,
            holdSecondsLeft: pending
                ? Math.max(0, Math.floor((b.holdExpiresAt.getTime() - Date.now()) / 1000))
                : undefined,
            detailsComplete: b.passengers.length > 0,
            passengerCounts: b.passengerCounts,
            totalAmount: b.totalAmount,
            currency: b.currency,
            flights: b.legs.map((l) => ({
                flightId: l.flight.toString(),
                flightNumber: l.flightNumber,
                route: `${l.origin}-${l.destination}`,
                departureUtc: l.departureTime.toISOString(),
                ...this.departureLocal(l.origin, l.departureTime),
                cabinClass: l.cabinClass,
                seats: l.seats,
                fareAmount: l.fareAmount,
                baggageAmount: l.baggageAmount,
                amount: l.amount,
            })),
            passengers: b.passengers.map((p) => ({
                firstName: p.firstName,
                lastName: p.lastName,
                dateOfBirth: p.dateOfBirth,
                passportNumber: p.passportNumber ?? null,
                type: p.type,
                extraBags: p.extraBags,
            })),
            confirmedAt: b.confirmedAt,
            completedAt: b.completedAt,
            cancelledAt: b.cancelledAt,
            cancelledBy: b.cancelledBy,
            cancellationReason: b.cancellationReason,
            refundPercent: b.refundPercent,
            refundAmount: b.refundAmount,
            refundStatus: b.refundStatus,
            expiredAt: b.expiredAt,
            // FLT-27 (optional)
            changes: (b.changes ?? []).map((c) => ({
                changedAt: c.changedAt,
                from: { flightNumber: c.fromFlightNumber, departureUtc: c.fromDeparture },
                to: { flightNumber: c.toFlightNumber, departureUtc: c.toDeparture },
                fareDifference: c.fareDifference ?? 0,
                refundStatus: c.refundStatus,
            })),
            pendingChange: b.pendingChange
                ? {
                      legIndex: b.pendingChange.legIndex,
                      newFlightId: b.pendingChange.toFlight.toString(),
                      difference: b.pendingChange.difference,
                      expiresAt: b.pendingChange.expiresAt,
                  }
                : null,
            createdAt: b.createdAt,
        };
    }
}