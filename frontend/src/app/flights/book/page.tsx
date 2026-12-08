import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StartHold } from '@/components/flight-bookings/StartHold';
import { FlightTimeline } from '@/components/flights/FlightCard';
import { Card, PageHeader } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { Alert } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { requireSession } from '@/lib/auth/session';
import { HOLD_MINUTES, describeCounts } from '@/lib/flight-bookings';
import { CABIN_CLASSES, CABIN_LABELS, type CabinClass, type FlightDetails } from '@/lib/flights';

export const metadata: Metadata = {
  title: 'Book your flight',
  robots: { index: false },
};

type Props = { searchParams: Promise<Record<string, string | undefined>> };

async function loadFlight(id: string | undefined): Promise<FlightDetails> {
  if (!id) notFound();
  try {
    return await apiServer<FlightDetails>(`/flights/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
}

const int = (v: string | undefined, def: number, min: number, max: number) => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/**
 * FLT-22 step 1: check the chosen flight(s) and passengers, then hold the seats for 10 minutes.
 * Dynamic SSR (seats and prices change with every booking). Reached from the search results or
 * the flight details page through bookingHref().
 */
export default async function BookFlightPage({ searchParams }: Props) {
  await requireSession(['user']);
  const sp = await searchParams;
  const cabinClass: CabinClass = CABIN_CLASSES.includes(sp.cabinClass as CabinClass) ? (sp.cabinClass as CabinClass) : 'economy';
  const counts = {
    adults: int(sp.adults, 1, 1, 9),
    children: int(sp.children, 0, 0, 8),
    infants: int(sp.infants, 0, 0, 9),
  };

  const [outbound, returnFlight] = await Promise.all([
    loadFlight(sp.outbound),
    sp.returnFlight ? loadFlight(sp.returnFlight) : Promise.resolve(undefined),
  ]);
  const flights = returnFlight ? [outbound, returnFlight] : [outbound];
  const seatsNeeded = counts.adults + counts.children;

  const problems: string[] = [];
  if (counts.adults + counts.children + counts.infants > 9) problems.push('At most 9 passengers can travel on one booking.');
  if (counts.infants > counts.adults) problems.push('Each infant must travel on the lap of a different adult.');

  // Estimated fare per flight (the backend computes the real total when it holds the seats)
  const lines = flights.map((f, i) => {
    const cabin = f.cabins.find((c) => c.cabinClass === cabinClass);
    if (f.status !== 'scheduled') problems.push(`Flight ${f.flightNumber} is ${f.status} and can no longer be booked.`);
    else if (!cabin) problems.push(`Flight ${f.flightNumber} has no ${CABIN_LABELS[cabinClass]} cabin.`);
    else if (cabin.availableSeats < seatsNeeded)
      problems.push(`Only ${cabin.availableSeats} ${CABIN_LABELS[cabinClass]} seats are left on ${f.flightNumber}.`);
    const fare = cabin
      ? cabin.prices.adult * counts.adults + cabin.prices.child * counts.children + cabin.prices.infant * counts.infants
      : 0;
    return {
      flight: f,
      cabin,
      fare,
      label: flights.length > 1 ? (i === 0 ? 'Outbound' : 'Return') : 'Flight',
    };
  });
  const total = lines.reduce((sum, l) => sum + l.fare, 0);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <PageHeader
        title="Review your trip"
        description={`${describeCounts(counts)} · ${CABIN_LABELS[cabinClass]} · ${returnFlight ? 'Round trip' : 'One way'}`}
      />

      <ol className="mb-6 flex flex-wrap gap-2 text-xs font-medium text-ink-500" aria-label="Booking steps">
        <li className="rounded-full bg-brand-600 px-3 py-1 text-white">1. Review</li>
        <li className="rounded-full bg-ink-100 px-3 py-1">2. Passengers</li>
        <li className="rounded-full bg-ink-100 px-3 py-1">3. Payment</li>
      </ol>

      <div className="space-y-4">
        {lines.map(({ flight, cabin, fare, label }) => (
          <Card key={flight.id}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink-900">
                {label} · {flight.airline.name ?? flight.airline.iataCode} {flight.flightNumber}
              </p>
              <Link href={`/flights/${flight.id}`} className="text-sm text-brand-700 hover:underline">
                Flight details
              </Link>
            </div>
            <FlightTimeline flight={flight} />
            {cabin && (
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-ink-100 pt-4 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-ink-500">Adult fare</dt>
                  <dd>
                    <Money amount={cabin.prices.adult} />
                  </dd>
                </div>
                {counts.children > 0 && (
                  <div>
                    <dt className="text-ink-500">Child fare</dt>
                    <dd>
                      <Money amount={cabin.prices.child} />
                    </dd>
                  </div>
                )}
                {counts.infants > 0 && (
                  <div>
                    <dt className="text-ink-500">Infant fare</dt>
                    <dd>
                      <Money amount={cabin.prices.infant} />
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-ink-500">Free baggage</dt>
                  <dd>
                    {cabin.baggageAllowance.freeBags} × {cabin.baggageAllowance.maxBagWeightKg} kg
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-500">Fare for everyone</dt>
                  <dd className="font-semibold">
                    <Money amount={fare} />
                  </dd>
                </div>
              </dl>
            )}
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-ink-500">Estimated total (extra bags are added in the next step)</p>
            <p className="text-2xl font-bold text-ink-900">
              <Money amount={total} />
            </p>
          </div>
          {problems.length === 0 && (
            <StartHold
              payload={{
                outbound: { flightId: outbound.id, cabinClass },
                ...(returnFlight ? { returnFlight: { flightId: returnFlight.id, cabinClass } } : {}),
                ...counts,
              }}
            />
          )}
        </div>
        {problems.length > 0 ? (
          <div className="mt-4">
            <Alert kind="error">
              {problems.map((p) => (
                <p key={p}>{p}</p>
              ))}
              <Link href="/flights/search" className="mt-2 inline-block font-medium underline">
                Back to search
              </Link>
            </Alert>
          </div>
        ) : (
          <p className="mt-3 text-xs text-ink-500">
            We hold your seats for {HOLD_MINUTES} minutes while you add the passengers and pay. Unpaid holds are released automatically.
          </p>
        )}
      </Card>
    </div>
  );
}
