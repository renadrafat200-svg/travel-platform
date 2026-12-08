import type { Metadata } from 'next';
import { FlightCard } from '@/components/flights/FlightCard';
import { FlightSearchForm } from '@/components/flights/FlightSearchForm';
import { ResultFilters } from '@/components/flights/ResultFilters';
import { ButtonLink } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { Pagination } from '@/components/ui/Pagination';
import { Alert, EmptyState, ErrorState } from '@/components/ui/States';
import { apiServer, apiServerOrNull } from '@/lib/api/server';
import { messageOf, type Paginated } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import {
  CABIN_LABELS,
  bookingHref,
  readSearchParams,
  type Airline,
  type Airport,
  type FlightDetails,
  type FlightResult,
  type FlightSearchParams,
  type FlightSearchResponse,
} from '@/lib/flights';

export const metadata: Metadata = { title: 'Flight results', robots: { index: false } };

/**
 * Dynamic SSR: every search is different and seats/prices change all the time, so results are
 * fetched on the server for each request. Filters, sorting and pages live in the URL.
 * Round trip: pick the outbound flight (?out=id), then the return (?ret=id), then go to booking.
 */
type SP = Record<string, string | undefined>;

export default async function FlightResultsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const params = readSearchParams(sp);
  const page = Math.max(1, Number(sp.page) || 1);

  const [airports, airlines] = await Promise.all([
    apiServer<Airport[]>('/airports', { auth: false, next: { revalidate: 3600 } }).catch(() => [] as Airport[]),
    apiServer<Paginated<Airline>>('/airlines', { auth: false, query: { limit: 100 }, next: { revalidate: 3600 } })
      .then((r) => r.items)
      .catch(() => [] as Airline[]),
  ]);
  const airportName = (code: string) => airports.find((a) => a.iataCode === code)?.name ?? code;

  const header = (
    <div className="bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        <FlightSearchForm key={JSON.stringify(params)} airports={airports} initial={params} compact />
      </div>
    </div>
  );

  if (!params.from || !params.to || !params.departureDate) {
    return (
      <>
        {header}
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <EmptyState title="Where would you like to go?" message="Choose the airports and a departure date above, then search." />
        </div>
      </>
    );
  }

  let data: FlightSearchResponse;
  try {
    data = await apiServer<FlightSearchResponse>('/flights/search', {
      auth: false,
      query: {
        ...params,
        minPrice: sp.minPrice,
        maxPrice: sp.maxPrice,
        airlineId: sp.airlineId,
        sortBy: sp.sortBy,
        order: sp.order,
        page,
        limit: 10,
      },
    });
  } catch (err) {
    return (
      <>
        {header}
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <ErrorState title="We could not search these flights" message={messageOf(err)} />
        </div>
      </>
    );
  }

  const roundTrip = data.tripType === 'round_trip';
  // Flights already picked (they may be on another page of results, so load them by id)
  const [outFlight, retFlight] = await Promise.all([
    sp.out ? apiServerOrNull<FlightDetails>(`/flights/${encodeURIComponent(sp.out)}`, { auth: false }) : null,
    sp.ret ? apiServerOrNull<FlightDetails>(`/flights/${encodeURIComponent(sp.ret)}`, { auth: false }) : null,
  ]);

  const step: 'outbound' | 'return' | 'done' = !roundTrip || !outFlight ? 'outbound' : !retFlight ? 'return' : 'done';
  const leg = step === 'return' ? data.return : data.outbound;

  /** The current URL with some params changed */
  const href = (changes: SP) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...changes })) if (v) qs.set(k, v);
    return `/flights/search?${qs.toString()}`;
  };
  const detailsHref = (id: string) =>
    `/flights/${id}?${new URLSearchParams({
      cabinClass: params.cabinClass,
      adults: String(params.adults),
      children: String(params.children),
      infants: String(params.infants),
    }).toString()}`;

  const pax = [
    `${params.adults} adult${params.adults > 1 ? 's' : ''}`,
    params.children ? `${params.children} child${params.children > 1 ? 'ren' : ''}` : null,
    params.infants ? `${params.infants} infant${params.infants > 1 ? 's' : ''}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const title = step === 'return' ? `Return: ${params.to} → ${params.from}` : `${roundTrip ? 'Outbound: ' : ''}${params.from} → ${params.to}`;
  const dateLine = step === 'return' && params.returnDate ? formatDate(params.returnDate) : formatDate(params.departureDate);

  return (
    <>
      {header}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:flex lg:gap-6">
        <aside className="mb-6 lg:mb-0 lg:w-64 lg:shrink-0">
          <ResultFilters airlines={airlines.map((a) => ({ id: a.id, name: a.name }))} />
        </aside>

        <div className="min-w-0 flex-1 space-y-4">
          {roundTrip && <Steps step={step} />}

          {roundTrip && outFlight && (
            <PickedFlight label="Outbound" flight={outFlight} params={params} changeHref={href({ out: undefined, ret: undefined, page: undefined })} />
          )}
          {roundTrip && retFlight && (
            <PickedFlight label="Return" flight={retFlight} params={params} changeHref={href({ ret: undefined, page: undefined })} />
          )}

          {step === 'done' && outFlight && retFlight ? (
            <TripSummary outFlight={outFlight} retFlight={retFlight} params={params} />
          ) : (
            <>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">{title}</h1>
                  <p className="text-sm text-slate-600">
                    {airportName(step === 'return' ? params.to : params.from)} to {airportName(step === 'return' ? params.from : params.to)} ·{' '}
                    {dateLine} · {pax} · {CABIN_LABELS[params.cabinClass]}
                  </p>
                </div>
                {leg && leg.total > 0 && (
                  <p className="text-sm text-slate-500">
                    {leg.total} flight{leg.total === 1 ? '' : 's'}
                  </p>
                )}
              </div>

              {roundTrip && step === 'outbound' && data.outbound.total > 0 && data.return?.total === 0 && (
                <Alert kind="warning">There are no return flights on {formatDate(params.returnDate!)}. Try another return date.</Alert>
              )}

              {!leg || leg.items.length === 0 ? (
                <EmptyState
                  title={step === 'return' ? 'No return flights found' : 'No flights found'}
                  message="Try another date, another cabin, fewer passengers, or clear the filters."
                />
              ) : (
                <ul className="space-y-3">
                  {leg.items.map((f) => (
                    <li key={f.id}>
                      <ResultRow
                        flight={f}
                        params={params}
                        detailsHref={detailsHref(f.id)}
                        selectHref={
                          !roundTrip
                            ? bookingHref({ outbound: f.id, ...params })
                            : step === 'outbound'
                              ? href({ out: f.id, ret: undefined, page: undefined })
                              : href({ ret: f.id, page: undefined })
                        }
                        selectLabel={!roundTrip ? 'Book' : 'Choose'}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {leg && <Pagination page={leg.page} totalPages={leg.totalPages} pathname="/flights/search" searchParams={sp} />}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function ResultRow({
  flight,
  params,
  detailsHref,
  selectHref,
  selectLabel,
}: {
  flight: FlightResult;
  params: FlightSearchParams;
  detailsHref: string;
  selectHref: string;
  selectLabel: string;
}) {
  const p = flight.pricing;
  const cabin = flight.cabins.find((c) => c.id === p.cabinId);
  const group = params.adults + params.children + params.infants;
  return (
    <FlightCard
      flight={flight}
      price={{ total: p.totalPrice, currency: p.currency, perAdult: group > 1 ? p.perPassenger.adult : undefined }}
      note={
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          <span>{CABIN_LABELS[p.cabinClass]}</span>
          {cabin && (
            <span>
              {cabin.baggageAllowance.freeBags} free bag{cabin.baggageAllowance.freeBags === 1 ? '' : 's'} up to {cabin.baggageAllowance.maxBagWeightKg} kg
            </span>
          )}
          <span className={p.seatsLeft <= 5 ? 'font-medium text-amber-700' : ''}>
            {p.seatsLeft <= 5 ? `Only ${p.seatsLeft} seat${p.seatsLeft === 1 ? '' : 's'} left` : `${p.seatsLeft} seats left`}
          </span>
        </span>
      }
      actions={
        <>
          <ButtonLink href={selectHref} size="sm">{selectLabel}</ButtonLink>
          <ButtonLink href={detailsHref} size="sm" variant="secondary">Details</ButtonLink>
        </>
      }
    />
  );
}

function Steps({ step }: { step: 'outbound' | 'return' | 'done' }) {
  const items = [
    { id: 'outbound', label: '1. Outbound flight' },
    { id: 'return', label: '2. Return flight' },
    { id: 'done', label: '3. Review' },
  ];
  const current = items.findIndex((i) => i.id === step);
  return (
    <ol className="flex flex-wrap gap-2 text-sm" aria-label="Round trip steps">
      {items.map((s, i) => (
        <li
          key={s.id}
          aria-current={i === current ? 'step' : undefined}
          className={
            i === current
              ? 'rounded-full bg-brand-600 px-3 py-1 font-medium text-white'
              : i < current
                ? 'rounded-full bg-emerald-100 px-3 py-1 text-emerald-800'
                : 'rounded-full bg-slate-100 px-3 py-1 text-slate-500'
          }
        >
          {s.label}
        </li>
      ))}
    </ol>
  );
}

/** Price of the chosen cabin for this group (same rule as the backend) */
function groupPrice(flight: FlightDetails, params: FlightSearchParams): number | null {
  const cabin = flight.cabins.find((c) => c.cabinClass === params.cabinClass);
  if (!cabin) return null;
  const total = cabin.prices.adult * params.adults + cabin.prices.child * params.children + cabin.prices.infant * params.infants;
  return Math.round(total * 100) / 100;
}

function PickedFlight({ label, flight, params, changeHref }: { label: string; flight: FlightDetails; params: FlightSearchParams; changeHref: string }) {
  const total = groupPrice(flight, params);
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-slate-500 uppercase">{label} · selected</p>
      <FlightCard
        selected
        flight={flight}
        price={total !== null ? { total, currency: flight.currency } : undefined}
        actions={<ButtonLink href={changeHref} size="sm" variant="secondary">Change</ButtonLink>}
      />
    </div>
  );
}

function TripSummary({ outFlight, retFlight, params }: { outFlight: FlightDetails; retFlight: FlightDetails; params: FlightSearchParams }) {
  const a = groupPrice(outFlight, params);
  const b = groupPrice(retFlight, params);
  if (a === null || b === null) {
    return <Alert kind="error">One of these flights no longer has a {CABIN_LABELS[params.cabinClass]} cabin. Please choose again.</Alert>;
  }
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-brand-200 bg-brand-50 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm text-slate-700">Round trip total for your group</p>
        <Money amount={Math.round((a + b) * 100) / 100} className="text-2xl font-bold text-slate-900" />
        <p className="mt-1 text-xs text-slate-600">Seats are held for you on the next step. Extra bags and the final price are confirmed before payment.</p>
      </div>
      <ButtonLink href={bookingHref({ outbound: outFlight.id, returnFlight: retFlight.id, ...params })} size="lg">
        Continue to booking
      </ButtonLink>
    </div>
  );
}
