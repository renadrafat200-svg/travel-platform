/**
 * Payments, policies, refunds and notifications (Member 6, Youssef Samy).
 * Types mirror the backend responses (backend/src/payments, backend/src/notifications).
 */

import type { BaggagePolicy, CancellationPolicy } from '@/lib/flights';

export type BookingType = 'flight' | 'hotel';

// ---------------------------------------------------------------------------------------------
// Policies (PAY-02): GET /api/bookings/:type/:id/policies
// ---------------------------------------------------------------------------------------------

interface PoliciesBase {
  bookingType: BookingType;
  bookingId: string;
  reference: string;
  status: string;
  accepted: boolean;
  acceptedAt: string | null;
}

export interface AirlinePolicy {
  airlineId: string;
  name: string;
  iataCode?: string;
  cancellationPolicy: CancellationPolicy;
  baggagePolicy?: BaggagePolicy | null;
}

export interface FlightPolicies extends PoliciesBase {
  provider: 'airline';
  flights: { flightNumber: string; route: string; airlineId: string }[];
  airlines: AirlinePolicy[];
}

export interface HotelPoliciesView extends PoliciesBase {
  provider: 'hotel';
  hotelId: string;
  hotelName: string;
  cancellationPolicy: { tiers: { daysBeforeCheckIn: number; refundPercent: number }[] };
  checkInTime?: string;
  checkOutTime?: string;
  notes?: string;
  checkInDate?: string;
  checkOutDate?: string;
}

export type BookingPolicies = FlightPolicies | HotelPoliciesView;

/** POST /api/bookings/:type/:id/accept-policies */
export interface AcceptPoliciesResponse {
  accepted: true;
  acceptedAt: string;
  message?: string;
}

/** PoliciesStep tells PaymentStep (a sibling on the page) that the policies were accepted */
export const POLICIES_ACCEPTED_EVENT = 'travel:policies-accepted';
export interface PoliciesAcceptedDetail {
  type: BookingType;
  bookingId: string;
}

// ---------------------------------------------------------------------------------------------
// Payments (PAY-01)
// ---------------------------------------------------------------------------------------------

export type PaymentStatus = 'pending' | 'succeeded' | 'failed' | 'cancelled' | 'refunded';

/** POST /api/payments and POST /api/payments/:id/retry */
export interface PaymentStart {
  paymentId: string;
  clientSecret: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  holdExpiresAt: string;
  lastError?: string;
}

/** GET /api/payments/:id */
export interface Payment {
  id: string;
  bookingType: BookingType;
  bookingId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  holdExpiresAt: string;
  createdAt: string;
  updatedAt: string;
  lastError?: string;
}

/** Just what we need from GET /api/flight-bookings/:id or /api/hotel-bookings/:id */
export interface BookingStatusView {
  id: string;
  reference: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'expired';
  holdExpiresAt?: string;
}

export function bookingApiPath(type: BookingType, id: string): string {
  return `/${type === 'flight' ? 'flight-bookings' : 'hotel-bookings'}/${encodeURIComponent(id)}`;
}

/** Where the traveller sees the booking: /account/flights/[id] or /account/hotels/[id] */
export function bookingHref(type: BookingType, id: string): string {
  return `/account/${type === 'flight' ? 'flights' : 'hotels'}/${encodeURIComponent(id)}`;
}

/** The booking flow's payment page, to pay again while the hold lasts */
export function checkoutHrefFor(type: BookingType, id: string): string {
  return type === 'flight' ? `/checkout/flight/${encodeURIComponent(id)}` : `/hotels/book?booking=${encodeURIComponent(id)}`;
}

export function paymentResultHref(paymentId: string): string {
  return `/checkout/result?payment=${encodeURIComponent(paymentId)}`;
}

export const BOOKING_TYPE_LABELS: Record<BookingType, string> = {
  flight: 'Flight booking',
  hotel: 'Hotel reservation',
};

// ---------------------------------------------------------------------------------------------
// Refunds (PAY-03): GET /api/refunds, GET /api/refunds/:id
// ---------------------------------------------------------------------------------------------

export type RefundStatus = 'pending' | 'refunded' | 'failed';

export interface Refund {
  id: string;
  bookingType: BookingType;
  bookingId: string;
  paymentId: string;
  stripeRefundId?: string;
  amount: number;
  currency: string;
  status: RefundStatus;
  reason: string;
  createdAt: string;
  updatedAt: string;
}

export const REFUND_REASON_LABELS: Record<string, string> = {
  user_cancellation: 'You cancelled the booking',
  provider_cancellation: 'The airline or hotel cancelled',
  hold_expired: 'Paid after the hold ended',
};

export function refundReasonLabel(reason: string): string {
  return REFUND_REASON_LABELS[reason] ?? reason.replace(/_/g, ' ');
}

export const REFUND_STATUS_TEXT: Record<RefundStatus, string> = {
  pending: 'Stripe is sending the money back to your card. This usually takes 5–10 business days to show on your statement.',
  refunded: 'The money was sent back to the card you paid with.',
  failed: 'Stripe could not send this refund. Our team has been told; you do not need to do anything, but you can contact us if it is not resolved soon.',
};

// ---------------------------------------------------------------------------------------------
// Notifications (GEN-01)
// ---------------------------------------------------------------------------------------------

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

/** Fired after the notifications page marks something read, so the header bell refreshes at once */
export const NOTIFICATIONS_CHANGED_EVENT = 'travel:notifications-changed';

export function notifyNotificationsChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/** The page a notification is about (its booking, refund, post, review or report), if any */
export function notificationHref(n: Pick<AppNotification, 'type' | 'data'>): string | undefined {
  const d = n.data ?? {};
  const refundId = str(d.refundId);
  if (refundId && n.type.startsWith('refund.')) return `/account/refunds/${encodeURIComponent(refundId)}`;
  const bookingType = str(d.bookingType);
  const bookingId = str(d.bookingId);
  if (bookingId && (bookingType === 'flight' || bookingType === 'hotel')) return bookingHref(bookingType, bookingId);
  const postId = str(d.postId);
  if (postId) return `/blog/${encodeURIComponent(postId)}`;
  const hotelId = str(d.hotelId);
  if (n.type === 'review.replied') return '/account/reviews';
  if (hotelId) return `/hotels/${encodeURIComponent(hotelId)}`;
  const providerType = str(d.providerType);
  const providerId = str(d.providerId);
  if (providerId && providerType === 'airline') return `/airlines/${encodeURIComponent(providerId)}`;
  if (providerId && providerType === 'hotel') return `/hotels/${encodeURIComponent(providerId)}`;
  return undefined;
}

/** "5 min ago", "3 h ago", "2 days ago", then the date */
export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
