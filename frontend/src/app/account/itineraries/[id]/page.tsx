import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AttachedBookings } from '@/components/itineraries/AttachedBookings';
import { BudgetSummaryPanel } from '@/components/itineraries/BudgetSummaryPanel';
import { CityGroupsView, DaysView } from '@/components/itineraries/DaysView';
import { ItineraryFlights } from '@/components/itineraries/ItineraryFlights';
import { ItineraryHotels } from '@/components/itineraries/ItineraryHotels';
import { OwnerActions } from '@/components/itineraries/OwnerActions';
import { ButtonLink } from '@/components/ui/Button';
import { Alert, EmptyState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { ApiError, messageOf } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { daysLabel, type BudgetSummary, type Itinerary } from '@/lib/itineraries';

export const metadata: Metadata = { title: 'My itinerary', robots: { index: false } };

type Props = { params: Promise<{ id: string }> };

/**
 * ITN-03, ITN-09, ITN-14..18, ITN-20, ITN-25..28 (Member 7): my own itinerary.
 * RENDERING: Dynamic SSR. Only I can see it (it is read with my login cookie), and it changes
 * every time I edit it, so it is rendered fresh on the server for every request, never cached.
 * The interactive parts (visibility switch, delete, currency, hotels, flights, bookings) are Client Components.
 */
export default async function MyItineraryPage({ params }: Props) {
  const { id } = await params;

  let itinerary: Itinerary;
  try {
    itinerary = await apiServer<Itinerary>(`/itineraries/${id}`);
  } catch (err) {
    // not mine, or it does not exist (an invalid id is a 400)
    if (err instanceof ApiError && (err.status === 404 || err.status === 400 || err.status === 403)) notFound();
    throw err;
  }

  // The summary needs exchange rates; if they are not available the page still works
  let summary: BudgetSummary | null = null;
  let summaryError: string | null = null;
  try {
    summary = await apiServer<BudgetSummary>(`/itineraries/${id}/budget-summary`, { query: { currency: itinerary.budget.currency } });
  } catch (err) {
    summaryError = messageOf(err);
  }

  const hasDays = itinerary.days.length > 0;

  return (
    <div className="space-y-8">
      <div>
        <Link href="/account/itineraries" className="text-sm font-medium text-brand-700 hover:underline">← My itineraries</Link>
        <h1 className="mt-2 text-3xl font-bold break-words text-ink-900">{itinerary.title}</h1>
        <p className="mt-1 text-sm text-ink-500">
          {itinerary.countries.join(', ')} · {formatDate(itinerary.startDate)}
          {itinerary.dayCount > 1 && <> – {formatDate(itinerary.endDate)}</>} · {daysLabel(itinerary.dayCount)}
        </p>
        {itinerary.clonedFrom && (
          <p className="mt-1 text-sm text-ink-500">
            Cloned from{' '}
            <Link href={`/itineraries/${itinerary.clonedFrom.itineraryId}`} className="font-medium text-brand-700 hover:underline">
              {itinerary.clonedFrom.title}
            </Link>{' '}
            by{' '}
            <Link href={`/authors/${itinerary.clonedFrom.authorId}`} className="font-medium text-brand-700 hover:underline">
              {itinerary.clonedFrom.authorName}
            </Link>
          </p>
        )}
      </div>

      {itinerary.isHidden && (
        <Alert kind="warning">An administrator hid this itinerary after a report, so it is not shown in the public search.</Alert>
      )}

      <OwnerActions
        itineraryId={itinerary.id}
        ownerId={itinerary.owner}
        title={itinerary.title}
        initialVisibility={itinerary.visibility}
        isHidden={itinerary.isHidden}
      />

      <section aria-labelledby="days-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="days-heading" className="text-xl font-bold text-ink-900">Day by day</h2>
          {hasDays && <ButtonLink href={`/account/itineraries/${itinerary.id}/edit`} variant="secondary" size="sm">Edit days</ButtonLink>}
        </div>
        {hasDays ? (
          <DaysView itinerary={itinerary} bookings={itinerary.bookings} />
        ) : (
          <EmptyState
            title="No days yet"
            message="Add the days of your trip with their city, then activities and a budget."
            action={<ButtonLink href={`/account/itineraries/${itinerary.id}/edit`}>Add days</ButtonLink>}
          />
        )}
      </section>

      {hasDays && (
        <section aria-labelledby="groups-heading" className="space-y-4">
          <div>
            <h2 id="groups-heading" className="text-xl font-bold text-ink-900">Cities</h2>
            <p className="text-sm text-ink-500">Consecutive days in the same city, with their subtotal in {itinerary.budget.currency}.</p>
          </div>
          <CityGroupsView groups={itinerary.groups} currency={itinerary.budget.currency} />
        </section>
      )}

      <BudgetSummaryPanel itineraryId={itinerary.id} initial={summary} initialError={summaryError} defaultCurrency={itinerary.budget.currency} />

      <section aria-labelledby="hotels-heading" className="space-y-4 rounded-xl border border-ink-100 bg-white p-4 shadow-[0_1px_2px_rgb(16_24_56/0.04)] sm:p-5">
        <div>
          <h2 id="hotels-heading" className="text-xl font-bold text-ink-900">Hotels for your stay</h2>
          <p className="text-sm text-ink-500">Pick a city of your trip: check-in is its first day, check-out the day after its last day.</p>
        </div>
        <ItineraryHotels itineraryId={itinerary.id} groups={itinerary.groups} />
      </section>

      <section aria-labelledby="flights-heading" className="space-y-4 rounded-xl border border-ink-100 bg-white p-4 shadow-[0_1px_2px_rgb(16_24_56/0.04)] sm:p-5">
        <div>
          <h2 id="flights-heading" className="text-xl font-bold text-ink-900">Flights for your trip</h2>
          <p className="text-sm text-ink-500">
            {hasDays ? <>To {itinerary.days[0].cityName} on day 1; a round trip comes back on the last day.</> : 'Flights to the city of day 1.'}
          </p>
        </div>
        <ItineraryFlights itineraryId={itinerary.id} hasDays={hasDays} />
      </section>

      <section aria-labelledby="bookings-heading" className="space-y-4">
        <div>
          <h2 id="bookings-heading" className="text-xl font-bold text-ink-900">My bookings on this trip</h2>
          <p className="text-sm text-ink-500">Only you see them, also when the itinerary is public.</p>
        </div>
        <AttachedBookings itineraryId={itinerary.id} initial={itinerary.bookings ?? []} />
      </section>
    </div>
  );
}
