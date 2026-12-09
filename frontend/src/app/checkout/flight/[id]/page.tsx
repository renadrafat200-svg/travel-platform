import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PaymentStep, PoliciesStep } from '@/components/payments';
import { ButtonLink } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { requireSession } from '@/lib/auth/session';
import { describeCounts, formatUtc, routeLabel, type FlightBooking } from '@/lib/flight-bookings';

export const metadata: Metadata = { title: 'Pay for your flight', robots: { index: false } };

type Props = { params: Promise<{ id: string }> };

/**
 * FLT-22 step 3 (PAY-01/02): policies and payment for a held flight booking. Dynamic SSR.
 * "Continue to payment" in the flight booking flow links here (checkoutHref in lib/flight-bookings).
 */
export default async function FlightCheckoutPage({ params }: Props) {
  await requireSession(['user']);
  const { id } = await params;

  let booking: FlightBooking;
  try {
    booking = await apiServer<FlightBooking>(`/flight-bookings/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof ApiError && [400, 403, 404].includes(err.status)) notFound();
    throw err;
  }
  // Paid, cancelled or expired: the booking page explains what happened
  if (booking.status !== 'pending') redirect(`/account/flights/${booking.id}`);
  // Passengers first
  if (!booking.detailsComplete) redirect(`/flights/book/${booking.id}`);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <PageHeader title="Complete your booking" description={`Booking ${booking.reference} · ${describeCounts(booking.passengerCounts)}`} />
      <ol className="mb-6 flex flex-wrap gap-2 text-xs font-medium text-ink-500" aria-label="Booking steps">
        <li className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">1. Review</li>
        <li className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">2. Passengers</li>
        <li aria-current="step" className="rounded-full bg-brand-600 px-3 py-1 text-white">
          3. Payment
        </li>
      </ol>

      <div className="space-y-6">
        <Card>
          <h2 className="mb-3 font-semibold text-ink-900">Your flights</h2>
          <ul className="divide-y divide-ink-100 text-sm">
            {booking.flights.map((f) => (
              <li key={f.flightId} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-ink-900">
                  <span className="font-medium">{f.flightNumber}</span> · {routeLabel(f.route)}
                </span>
                <span className="text-ink-500">
                  {formatUtc(f.departureUtc)} · {f.seats} seat{f.seats === 1 ? '' : 's'} · <Money amount={f.amount} />
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between border-t border-ink-100 pt-3">
            <ButtonLink href={`/flights/book/${booking.id}`} variant="ghost" size="sm">
              ← Passenger details
            </ButtonLink>
            <p className="text-sm text-ink-700">
              Total <Money amount={booking.totalAmount} className="font-semibold text-ink-900" />
            </p>
          </div>
        </Card>

        <PoliciesStep type="flight" bookingId={booking.id} />

        <PaymentStep type="flight" bookingId={booking.id} amount={booking.totalAmount} holdExpiresAt={booking.holdExpiresAt ?? ''} />
      </div>
    </div>
  );
}
