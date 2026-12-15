import type { CabinClass } from './flights';

/** Member 3: flight bookings. Shapes match backend/src/flight-bookings (toView, cancel-preview, seats). */

export type FlightBookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'expired';
export type PassengerType = 'adult' | 'child' | 'infant';
export type BookingGroup = 'upcoming' | 'past' | 'cancelled';

/** Seats are held for this long while the user fills in passengers and pays (workbook rule) */
export const HOLD_MINUTES = 10;
/** Backend limit per booking */
export const MAX_PASSENGERS = 9;

export interface PassengerCounts {
  adults: number;
  children: number;
  infants: number;
}

export interface BookedFlight {
  flightId: string;
  flightNumber: string;
  /** "CAI-DXB" */
  route: string;
  departureUtc: string;
  /** Departure in the origin airport's local time, "2026-12-21T08:30" (GEN-06) */
  departureLocal?: string;
  departureTimeZone?: string;
  cabinClass: CabinClass;
  seats: number;
  fareAmount: number;
  baggageAmount: number;
  amount: number;
}

export interface BookedPassenger {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  passportNumber: string | null;
  type: PassengerType;
  extraBags: number;
}

/** GET /api/flight-bookings/:id */
export interface FlightBooking {
  id: string;
  reference: string;
  status: FlightBookingStatus;
  holdExpiresAt?: string;
  holdSecondsLeft?: number;
  detailsComplete: boolean;
  passengerCounts: PassengerCounts;
  totalAmount: number;
  currency: string;
  flights: BookedFlight[];
  passengers: BookedPassenger[];
  confirmedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancellationReason?: string;
  refundPercent?: number;
  refundAmount?: number;
  refundStatus?: 'none' | 'pending' | 'refunded' | 'failed';
  expiredAt?: string;
  changes?: {
    changedAt: string;
    from: { flightNumber: string; departureUtc: string };
    to: { flightNumber: string; departureUtc: string };
    /** FLT-27: > 0 paid, < 0 refunded */
    fareDifference?: number;
    refundStatus?: 'pending' | 'refunded' | 'failed';
  }[];
  /** FLT-27: a change to a pricier flight waiting for payment */
  pendingChange?: { legIndex: number; newFlightId: string; difference: number; expiresAt: string } | null;
  createdAt: string;
}

/** GET /api/flight-bookings/:id/cancel-preview */
export interface CancelPreview {
  reference: string;
  status: FlightBookingStatus;
  cancellable: boolean;
  reason?: string;
  paid: boolean;
  hoursBeforeDeparture: number | null;
  refundPercent: number;
  refundAmount: number;
  totalAmount: number;
  currency: string;
}

/** POST /api/flight-bookings (details step), one passenger */
export interface PassengerInput {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  passportNumber: string;
  extraBags?: number;
}

/** GET /api/flight-bookings/:id/seats (FLT-28) */
export interface SeatsView {
  bookingId: string;
  reference: string;
  flights: {
    flightId: string;
    flightNumber: string;
    route: string;
    cabinClass: CabinClass;
    seats: { seat: string; free: boolean }[];
    freeSeats: number;
    myPassengers: {
      passenger: number;
      name: string;
      type: PassengerType;
      seat: string | null;
      needsSeat: boolean;
    }[];
  }[];
}

/** GET /api/flights/:id/bookings (FLT-29, airline moderator) */
export interface FlightBookingRow {
  id: string;
  reference: string;
  status: FlightBookingStatus;
  cabinClass: CabinClass;
  seats: number;
  passengerCounts: PassengerCounts;
  passengers: string[];
  amount: number;
  currency: string;
  createdAt: string;
  confirmedAt?: string;
  cancelledAt?: string;
}

export const GROUP_LABELS: Record<BookingGroup, string> = {
  upcoming: 'Upcoming',
  past: 'Past',
  cancelled: 'Cancelled',
};

export const PASSENGER_LABELS: Record<PassengerType, string> = {
  adult: 'Adult',
  child: 'Child',
  infant: 'Infant',
};

export const REFUND_LABELS: Record<string, string> = {
  none: 'No refund',
  pending: 'Refund in progress',
  refunded: 'Refunded',
  failed: 'Refund failed — support will contact you',
};

/** "2 adults, 1 child" */
export function describeCounts(c: PassengerCounts): string {
  const part = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : null);
  return [part(c.adults, 'adult', 'adults'), part(c.children, 'child', 'children'), part(c.infants, 'infant', 'infants')]
    .filter(Boolean)
    .join(', ');
}

/** "CAI-DXB" → "CAI → DXB" */
export function routeLabel(route: string): string {
  return route.replace('-', ' → ');
}

/** Where the booking flow hands over to payment (Member 6: policies + Stripe) */
export function checkoutHref(bookingId: string): string {
  return `/checkout/flight/${bookingId}`;
}

/** Still inside the 10-minute hold */
export function holdActive(b: Pick<FlightBooking, 'status' | 'holdExpiresAt'>): boolean {
  return b.status === 'pending' && !!b.holdExpiresAt && new Date(b.holdExpiresAt).getTime() > Date.now();
}

/**
 * Departure shown in the origin airport's local time (GEN-06): "21 Dec 2026, 08:30 (CAI local time)".
 * Falls back to UTC only when the backend did not send the local time.
 */
export function formatDeparture(f: { route?: string; departureUtc: string; departureLocal?: string }): string {
  if (!f.departureLocal) return formatUtc(f.departureUtc);
  const [date, time] = f.departureLocal.split('T');
  const day = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const origin = f.route?.split('-')[0];
  return `${day}, ${time.slice(0, 5)}${origin ? ` (${origin} local time)` : ' local time'}`;
}

/** "18 Dec 2026, 14:16 UTC": the same on the server and in every browser */
export function formatUtc(value: string | Date): string {
  const s = new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  return `${s} UTC`;
}
