import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { PaymentStep, PoliciesStep } from '@/components/payments';
import { PendingHold } from '@/components/flight-bookings/PendingHold';
import { Card, PageHeader } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { Alert } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { requireSession } from '@/lib/auth/session';
import { formatUtc, holdActive, type FlightBooking } from '@/lib/flight-bookings';

export const metadata: Metadata = { title: 'Checkout', robots: { index: false } };

/**
 * Flight checkout (Nadeen's "Continue to payment" leads here): the held booking, the rules to accept,
 * then the card payment (Youssef Samy's PoliciesStep and PaymentStep). Dynamic SSR.
 */
export default async function FlightCheckoutPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession(['user']);
  const { id } = await params;
  let booking: FlightBooking;
  try {
    booking = await apiServer<FlightBooking>(`/flight-bookings/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof ApiError && [400, 403, 404].includes(err.status)) notFound();
    throw err;
  }

  // Already paid, cancelled or expired: the booking page explains it
  if (booking.status !== 'pending') redirect(`/account/flights/${booking.id}`);
  // Passengers first
  if (!booking.detailsComplete) redirect(`/flights/book/${booking.id}`);

  const active = holdActive(booking);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href={`/account/flights/${booking.id}`} className="mb-3 inline-block text-sm text-brand-700 hover:underline">
        Booking {booking.reference}
      </Link>
      <PageHeader title="Checkout" description="Accept the rules, then pay to confirm your seats." />

      {!active ? (
        <Alert kind="warning">
          The 10-minute hold ran out before payment and the seats were released. Nothing was charged.{' '}
          <Link href="/flights" className="font-medium underline">Search again</Link>
        </Alert>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-5">
            <PendingHold bookingId={booking.id} expiresAt={booking.holdExpiresAt!} detailsComplete={false} hideAction />

            <PoliciesStep type="flight" bookingId={booking.id} />

            <PaymentStep type="flight" bookingId={booking.id} amount={booking.totalAmount} holdExpiresAt={booking.holdExpiresAt!} />
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <Card>
              <h2 className="text-lg font-bold text-ink-900">Your trip</h2>
              <ul className="mt-3 space-y-3 text-sm">
                {booking.flights.map((f) => (
                  <li key={f.flightId} className="flex justify-between gap-3">
                    <span>
                      <span className="block font-semibold text-ink-900">
                        {f.flightNumber} {f.route.replace('-', ' → ')}
                      </span>
                      <span className="text-ink-500">{formatUtc(f.departureUtc)}</span>
                    </span>
                    <Money amount={f.amount} className="shrink-0 font-medium" />
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-ink-100 pt-3 text-sm text-ink-500">
                {booking.passengers.map((p) => `${p.firstName} ${p.lastName}`).join(', ')}
              </p>
              <div className="mt-3 flex items-baseline justify-between border-t border-ink-100 pt-3">
                <span className="font-semibold text-ink-900">Total</span>
                <Money amount={booking.totalAmount} className="font-display text-2xl font-bold text-ink-900" />
              </div>
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}