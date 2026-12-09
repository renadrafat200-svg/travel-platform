import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FlightTimeline } from '@/components/flights/FlightCard';
import { BaggagePolicyView, CancellationRulesList } from '@/components/flights/PolicyView';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { Money } from '@/components/ui/Money';
import { Alert } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import {
  CABIN_LABELS,
  bookingHref,
  formatDuration,
  readSearchParams,
  timeOf,
  type Cabin,
  type FlightDetails,
} from '@/lib/flights';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };

async function loadFlight(id: string): Promise<FlightDetails> {
  try {
    return await apiServer<FlightDetails>(`/flights/${encodeURIComponent(id)}`);
  } catch (err) {
    // 404: unknown id or the airline was deactivated; 400: not a valid id
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const f = await apiServer<FlightDetails>(`/flights/${encodeURIComponent(id)}`, { auth: false });
    return { title: `${f.flightNumber} ${f.departure.airport} → ${f.arrival.airport}` };
  } catch {
    return { title: 'Flight' };
  }
}

/**
 * Flight details (FLT-17). Dynamic SSR: seats left change with every booking, so the page is
 * rendered on each request. Shows both local times, cabins with prices and baggage allowance,
 * and the airline's baggage and cancellation policies.
 */
export default async function FlightDetailsPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const flight = await loadFlight(id);
  const group = readSearchParams(sp);
  const fromSearch = Boolean(sp.cabinClass);
  const seatsNeeded = group.adults + group.children;
  const bookable = flight.status === 'scheduled';

  const cabins = [...flight.cabins].sort(
    (a, b) => Object.keys(CABIN_LABELS).indexOf(a.cabinClass) - Object.keys(CABIN_LABELS).indexOf(b.cabinClass),
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
        <Link href="/flights" className="hover:underline">Flights</Link> <span aria-hidden>/</span> {flight.flightNumber}
      </nav>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {flight.departure.airport} → {flight.arrival.airport}
          </h1>
          <p className="mt-1 text-slate-600">
            {flight.airline.name} · {flight.flightNumber} · {formatDate(flight.departure.localTime?.slice(0, 10) ?? flight.departure.utc)}
          </p>
        </div>
        <StatusBadge status={flight.status} />
      </div>

      {flight.status === 'cancelled' && (
        <div className="mb-6">
          <Alert kind="error">
            This flight was cancelled by the airline{flight.cancellationReason ? `: ${flight.cancellationReason}` : '.'} Travellers with a booking were notified.
          </Alert>
        </div>
      )}
      {flight.status === 'departed' && (
        <div className="mb-6">
          <Alert kind="info">This flight has already departed and can no longer be booked.</Alert>
        </div>
      )}

      <Card>
        <FlightTimeline flight={flight} />
        <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-medium text-slate-500">Departs</dt>
            <dd className="text-slate-900">
              {flight.departure.airportName} ({flight.departure.airport})
              <br />
              {formatDate(flight.departure.localTime!.slice(0, 10))}, {timeOf(flight.departure.localTime)} local time ({flight.departure.utcOffset}, {flight.departure.timeZone})
            </dd>
          </div>
          <div>
            <dt className="font-medium text-slate-500">Arrives</dt>
            <dd className="text-slate-900">
              {flight.arrival.airportName} ({flight.arrival.airport})
              <br />
              {formatDate(flight.arrival.localTime!.slice(0, 10))}, {timeOf(flight.arrival.localTime)} local time ({flight.arrival.utcOffset}, {flight.arrival.timeZone})
            </dd>
          </div>
          <div>
            <dt className="font-medium text-slate-500">Flight time</dt>
            <dd className="text-slate-900">{formatDuration(flight.durationMinutes)}, direct</dd>
          </div>
          <div>
            <dt className="font-medium text-slate-500">Airline</dt>
            <dd className="text-slate-900">
              <Link href={`/airlines/${flight.airline.id}`} className="text-brand-700 hover:underline">
                {flight.airline.name} ({flight.airline.iataCode})
              </Link>
            </dd>
          </div>
        </dl>
      </Card>

      <section className="mt-8" aria-labelledby="cabins-heading">
        <h2 id="cabins-heading" className="mb-3 text-lg font-semibold text-slate-900">Cabins and prices</h2>
        <DataTable<Cabin>
          rows={cabins}
          rowKey={(c) => c.id}
          empty="The airline has not added any cabins yet."
          columns={[
            {
              key: 'class',
              header: 'Cabin',
              cell: (c) => (
                <span className={fromSearch && c.cabinClass === group.cabinClass ? 'font-semibold text-brand-700' : 'font-medium'}>
                  {CABIN_LABELS[c.cabinClass]}
                </span>
              ),
            },
            { key: 'adult', header: 'Adult / child', cell: (c) => <Money amount={c.prices.adult} currency={flight.currency} /> },
            { key: 'infant', header: 'Infant (lap)', cell: (c) => <Money amount={c.prices.infant} currency={flight.currency} /> },
            {
              key: 'bags',
              header: 'Free baggage',
              cell: (c) =>
                `${c.baggageAllowance.freeBags} bag${c.baggageAllowance.freeBags === 1 ? '' : 's'} × ${c.baggageAllowance.maxBagWeightKg} kg`,
            },
            {
              key: 'seats',
              header: 'Seats left',
              cell: (c) =>
                c.availableSeats === 0 ? (
                  <span className="text-red-700">Sold out</span>
                ) : (
                  <span className={c.availableSeats <= 5 ? 'font-medium text-amber-700' : ''}>{c.availableSeats}</span>
                ),
            },
            {
              key: 'book',
              header: <span className="sr-only">Book</span>,
              className: 'text-right',
              cell: (c) =>
                bookable && c.availableSeats >= seatsNeeded ? (
                  <ButtonLink size="sm" href={bookingHref({ outbound: flight.id, ...group, cabinClass: c.cabinClass })}>
                    Book
                  </ButtonLink>
                ) : null,
            },
          ]}
        />
        {fromSearch && (
          <p className="mt-2 text-xs text-slate-500">
            Booking for {group.adults} adult{group.adults > 1 ? 's' : ''}
            {group.children ? `, ${group.children} child${group.children > 1 ? 'ren' : ''}` : ''}
            {group.infants ? `, ${group.infants} infant${group.infants > 1 ? 's' : ''}` : ''}. Infants travel on an adult’s lap and pay 10% of the fare.
          </p>
        )}
      </section>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-semibold text-slate-900">Baggage</h2>
          <p className="mb-2 text-sm text-slate-600">The free allowance depends on the cabin (see the table above).</p>
          {flight.baggagePolicy ? <BaggagePolicyView policy={flight.baggagePolicy} /> : <p className="text-sm text-slate-500">Not available.</p>}
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold text-slate-900">Cancellation and refunds</h2>
          {flight.cancellationPolicy ? (
            <>
              <CancellationRulesList policy={flight.cancellationPolicy} />
              {flight.cancellationPolicy.notes && <p className="mt-2 text-sm text-slate-600">{flight.cancellationPolicy.notes}</p>}
            </>
          ) : (
            <p className="text-sm text-slate-500">Not available.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
