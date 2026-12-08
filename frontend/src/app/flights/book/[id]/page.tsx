import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PassengerStep } from '@/components/flight-bookings/PassengerStep';
import { PageHeader } from '@/components/ui/Card';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { requireSession } from '@/lib/auth/session';
import { describeCounts, type FlightBooking } from '@/lib/flight-bookings';
import type { FlightDetails } from '@/lib/flights';

export const metadata: Metadata = {
  title: 'Passenger details',
  robots: { index: false },
};

type Props = { params: Promise<{ id: string }> };

/**
 * FLT-22 step 2: passengers (name, date of birth, passport/ID, extra bags) while the seats are held,
 * then the review and the hand-over to payment. Dynamic SSR: the hold timer comes from the server.
 */
export default async function PassengerStepPage({ params }: Props) {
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

  // Each airline's baggage policy: price and limit for extra bags
  const flights = await Promise.all(
    booking.flights.map((f) => apiServer<FlightDetails>(`/flights/${encodeURIComponent(f.flightId)}`).catch(() => null)),
  );
  const baggage = booking.flights.map((f, i) => ({
    flightNumber: f.flightNumber,
    extraBagPrice: flights[i]?.baggagePolicy?.extraBagPrice ?? 0,
    maxExtraBags: flights[i]?.baggagePolicy?.maxExtraBags ?? 0,
  }));
  // The backend works out adult / child / infant on the UTC day of the outbound departure
  const outboundDate = booking.flights[0]?.departureUtc.slice(0, 10) ?? '';

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <PageHeader title="Who is travelling?" description={`Booking ${booking.reference} · ${describeCounts(booking.passengerCounts)}`} />
      <ol className="mb-6 flex flex-wrap gap-2 text-xs font-medium text-ink-500" aria-label="Booking steps">
        <li className="rounded-full bg-ink-100 px-3 py-1">1. Review</li>
        <li className="rounded-full bg-brand-600 px-3 py-1 text-white">2. Passengers</li>
        <li className="rounded-full bg-ink-100 px-3 py-1">3. Payment</li>
      </ol>
      <PassengerStep initial={booking} baggage={baggage} outboundDate={outboundDate} />
    </div>
  );
}
