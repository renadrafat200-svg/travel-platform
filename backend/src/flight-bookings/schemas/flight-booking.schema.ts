import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { CabinClass } from '../../flights/schemas/flight.schema';

export type FlightBookingDocument = HydratedDocument<FlightBooking>;

/**
 * The shared booking life cycle (same words as hotel bookings, so Payments can treat both alike):
 *   pending   -> seats are held (step 1), passenger details added (step 2), waiting for payment
 *   confirmed -> paid; tickets issued
 *   completed -> paid, and every flight of the trip has departed (moves to "Past")
 *   cancelled -> cancelled by the user, or the airline cancelled the flight
 *   expired   -> not paid in time; seats went back on sale
 */
export enum BookingStatus {
    PENDING = 'pending',
    CONFIRMED = 'confirmed',
    COMPLETED = 'completed',
    CANCELLED = 'cancelled',
    EXPIRED = 'expired',
}

export enum PassengerType {
    ADULT = 'adult',
    CHILD = 'child',
    INFANT = 'infant',
}

/** What happens to money after a cancellation. Member 6 (payments) moves it from pending to done. */
export enum RefundStatus {
    NONE = 'none',
    PENDING = 'pending',
    REFUNDED = 'refunded',
    /** PAY-03: Stripe could not send the money back (same values as hotel bookings) */
    FAILED = 'failed',
}

@Schema({ _id: false })
export class Passenger {
    @Prop({ required: true, trim: true })
    firstName: string;

    @Prop({ required: true, trim: true })
    lastName: string;

    /** "YYYY-MM-DD" */
    @Prop({ required: true })
    dateOfBirth: string;

    /** Passport or national ID number (FLT-21). Not required in the schema so older bookings stay valid. */
    @Prop({ trim: true, uppercase: true })
    passportNumber?: string;

    /** Worked out from the date of birth, never sent by the client */
    @Prop({ type: String, enum: PassengerType, required: true })
    type: PassengerType;

    /** Extra checked bags on top of the airline's free allowance (same on every flight of the trip) */
    @Prop({ default: 0, min: 0 })
    extraBags: number;
}
const PassengerSchema = SchemaFactory.createForClass(Passenger);

/** How many of each passenger type the seats were held for (FLT-22) */
@Schema({ _id: false })
export class PassengerCounts {
    @Prop({ required: true, min: 1 })
    adults: number;

    @Prop({ required: true, min: 0 })
    children: number;

    @Prop({ required: true, min: 0 })
    infants: number;
}
const PassengerCountsSchema = SchemaFactory.createForClass(PassengerCounts);

/**
 * One flight of the trip: the outbound, and for a round trip also the return.
 * Prices are copied in at booking time, so later price changes never change what the user pays.
 */
@Schema({ _id: false })
export class BookingLeg {
    @Prop({ type: Types.ObjectId, ref: 'Flight', required: true, index: true })
    flight: Types.ObjectId;

    @Prop({ type: Types.ObjectId, ref: 'Airline', required: true })
    airline: Types.ObjectId;

    /** The _id of the cabin inside the flight document, used to give the seats back */
    @Prop({ type: Types.ObjectId, required: true })
    cabinId: Types.ObjectId;

    @Prop({ type: String, enum: CabinClass, required: true })
    cabinClass: CabinClass;

    @Prop({ required: true })
    flightNumber: string;

    @Prop({ required: true })
    origin: string;

    @Prop({ required: true })
    destination: string;

    /** UTC, copied at booking time (the live flight may be rescheduled later) */
    @Prop({ required: true })
    departureTime: Date;

    /** Seats taken from the cabin = adults + children (infants do not get a seat) */
    @Prop({ required: true, min: 1 })
    seats: number;

    @Prop({ required: true, min: 0 })
    fareAmount: number;

    @Prop({ required: true, min: 0 })
    baggageAmount: number;

    /** fareAmount + baggageAmount */
    @Prop({ required: true, min: 0 })
    amount: number;

    /** One e-ticket number per passenger, same order as `passengers`. Filled in on confirmation. */
    @Prop({ type: [String], default: [] })
    ticketNumbers: string[];
}
const BookingLegSchema = SchemaFactory.createForClass(BookingLeg);

/** FLT-27 (optional): one flight change made by the user */
@Schema({ _id: false })
export class FlightChange {
    @Prop({ required: true })
    changedAt: Date;

    /** 0 = outbound, 1 = return */
    @Prop({ required: true })
    legIndex: number;

    @Prop({ type: Types.ObjectId, required: true })
    fromFlight: Types.ObjectId;

    @Prop({ required: true })
    fromFlightNumber: string;

    @Prop({ required: true })
    fromDeparture: Date;

    @Prop({ type: Types.ObjectId, required: true })
    toFlight: Types.ObjectId;

    @Prop({ required: true })
    toFlightNumber: string;

    @Prop({ required: true })
    toDeparture: Date;

    /** Fare difference in USD: > 0 paid by the user, < 0 refunded to the user, 0/none = same fare */
    @Prop()
    fareDifference?: number;

    /** Stripe PaymentIntent that paid a higher fare */
    @Prop()
    paymentReference?: string;

    /** A lower fare: the refund of the difference ("pending" until Stripe confirms) */
    @Prop({ enum: ['pending', 'refunded', 'failed'] })
    refundStatus?: 'pending' | 'refunded' | 'failed';

    @Prop()
    refundReference?: string;
}
const FlightChangeSchema = SchemaFactory.createForClass(FlightChange);

/**
 * FLT-27 (optional): a change to a MORE expensive flight, waiting for the fare difference.
 * The seats on the new flight are held (like FLT-22) until expiresAt; the change is applied
 * only when the Stripe webhook confirms the payment of the difference.
 */
@Schema({ _id: false })
export class PendingFlightChange {
    @Prop({ required: true })
    legIndex: number;

    @Prop({ type: Types.ObjectId, required: true })
    fromFlight: Types.ObjectId;

    @Prop({ type: Types.ObjectId, required: true })
    toFlight: Types.ObjectId;

    @Prop({ type: Types.ObjectId, required: true })
    toCabinId: Types.ObjectId;

    @Prop({ required: true, min: 1 })
    seats: number;

    /** Fare of the new flight for the same passengers */
    @Prop({ required: true, min: 0 })
    newFare: number;

    /** What the user pays now: newFare - the fare paid */
    @Prop({ required: true, min: 0 })
    difference: number;

    @Prop({ required: true })
    expiresAt: Date;

    /** The Stripe PaymentIntent of the latest attempt */
    @Prop()
    paymentReference?: string;
}
const PendingFlightChangeSchema = SchemaFactory.createForClass(PendingFlightChange);

@Schema({ timestamps: true })
export class FlightBooking {
    _id: Types.ObjectId;

    /** Short code the traveller sees, e.g. "K7QM2X" */
    @Prop({ required: true, unique: true })
    reference: string;

    /** Who booked it. Only this user (or an admin) can see it. */
    @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
    user: Types.ObjectId;

    @Prop({ type: [BookingLegSchema], required: true })
    legs: BookingLeg[];

    @Prop({ type: PassengerCountsSchema, required: true })
    passengerCounts: PassengerCounts;

    /** Empty after the hold (FLT-22); filled in by POST /api/flight-bookings (FLT-19, FLT-21) */
    @Prop({ type: [PassengerSchema], default: [] })
    passengers: Passenger[];

    @Prop()
    detailsAddedAt?: Date;

    @Prop({ required: true, min: 0 })
    totalAmount: number;

    @Prop({ required: true, uppercase: true })
    currency: string;

    @Prop({
        type: String,
        enum: BookingStatus,
        default: BookingStatus.PENDING,
        index: true,
    })
    status: BookingStatus;

    /** Seats are only held until this moment unless the booking is paid */
    @Prop({ required: true, index: true })
    holdExpiresAt: Date;

    @Prop()
    confirmedAt?: Date;

    /** When the last flight of the trip departed and the booking became "completed" */
    @Prop()
    completedAt?: Date;

    /** Set by Member 6, e.g. the Stripe PaymentIntent id */
    @Prop()
    paymentReference?: string;

    @Prop()
    expiredAt?: Date;

    @Prop()
    cancelledAt?: Date;

    @Prop({ enum: ['user', 'airline', 'admin'] })
    cancelledBy?: 'user' | 'airline' | 'admin';

    @Prop({ trim: true, maxlength: 500 })
    cancellationReason?: string;

    @Prop({ min: 0, max: 100 })
    refundPercent?: number;

    @Prop({ min: 0 })
    refundAmount?: number;

    @Prop({ type: String, enum: RefundStatus, default: RefundStatus.NONE })
    refundStatus: RefundStatus;

    /** FLT-27 (optional): flight changes, oldest first */
    @Prop({ type: [FlightChangeSchema], default: [] })
    changes: FlightChange[];

    /** FLT-27 (optional): a change to a pricier flight waiting for payment */
    @Prop({ type: PendingFlightChangeSchema })
    pendingChange?: PendingFlightChange;

    /** PAY-03: Stripe refund id, set by markRefunded() */
    @Prop()
    refundReference?: string;

    createdAt: Date;
    updatedAt: Date;
}

export const FlightBookingSchema = SchemaFactory.createForClass(FlightBooking);
// The expiry job looks up "pending and past holdExpiresAt"
FlightBookingSchema.index({ status: 1, holdExpiresAt: 1 });
// "My bookings", newest first
FlightBookingSchema.index({ user: 1, createdAt: -1 });
// Passenger list and airline cancellations look up bookings by flight
FlightBookingSchema.index({ 'legs.flight': 1, status: 1 });