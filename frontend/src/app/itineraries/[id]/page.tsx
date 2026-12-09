import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { CityGroupsView, DaysView } from '@/components/itineraries/DaysView';
import { PublicActions } from '@/components/itineraries/PublicActions';
import { Money } from '@/components/ui/Money';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { ITINERARY_REVALIDATE_SECONDS, daysLabel, type PublicItinerary } from '@/lib/itineraries';

/**
 * ITN-21 (Member 7): a public itinerary, read-only. RENDERING: ISR.
 *  - It is the same for every visitor and rarely changes, so it is built once as static HTML and
 *    kept for 5 minutes (revalidate): fast for readers, no backend call per visit, and search
 *    engines get the full content (plus generateMetadata for the title and description).
 *  - Pages are built on the first visit (generateStaticParams returns []), then cached.
 *  - When the owner makes it public or private, edits or deletes it, the app calls
 *    refreshItineraryPages() (revalidatePath) so this page is rebuilt at once, not after 5 minutes.
 *  - Who is looking (Clone or Manage, favourite, report) is handled by Client Components.
 * Private, hidden or deleted itineraries are a 404 (notFound()).
 */
export const revalidate = 300;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ id: string }> };

const getItinerary = cache(async (id: string): Promise<PublicItinerary> => {
  try {
    // auth: false = no cookies, so the page can be cached and shared by everyone (totals in USD)
    return await apiServer<PublicItinerary>(`/itineraries/public/${id}`, {
      auth: false,
      next: { revalidate: ITINERARY_REVALIDATE_SECONDS, tags: [`itinerary-${id}`] },
    });
  } catch (err) {
    // private, hidden, deleted or a malformed id
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const it = await getItinerary((await params).id);
  const cities = [...new Set(it.days.map((d) => d.cityName))];
  const description = `${daysLabel(it.dayCount)} in ${cities.length ? cities.slice(0, 5).join(', ') : it.countries.join(', ')}: a day-by-day itinerary by ${it.author.name}, with activities and a budget.`;
  return {
    title: it.title,
    description,
    authors: [{ name: it.author.name, url: `/authors/${it.author.id}` }],
    openGraph: { type: 'article', title: it.title, description },
  };
}

export default async function PublicItineraryPage({ params }: Props) {
  const it = await getItinerary((await params).id);
  const currency = it.budget.currency;

  return (
    <article className="pb-12">
      <header className="border-b border-ink-100 bg-white">
        <div className="mx-auto max-w-4xl px-4 pt-10 pb-6 sm:px-6">
          <Link href="/itineraries" className="text-sm font-medium text-brand-700 hover:underline">Itineraries</Link>
          <h1 className="mt-3 text-4xl leading-tight font-extrabold text-balance break-words text-ink-900 sm:text-5xl">{it.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-ink-500">
            <Link href={`/authors/${it.author.id}`} className="flex items-center gap-2 font-semibold text-ink-800 hover:underline">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-900 text-sm text-white uppercase">{it.author.name.slice(0, 1)}</span>
              {it.author.name}
            </Link>
            <span>{it.countries.join(', ')}</span>
            <span>
              {formatDate(it.startDate)}
              {it.dayCount > 1 && <> – {formatDate(it.endDate)}</>} · {daysLabel(it.dayCount)}
            </span>
          </div>
          {it.clonedFrom && (
            <p className="mt-2 text-sm text-ink-500">
              Based on{' '}
              <Link href={`/itineraries/${it.clonedFrom.itineraryId}`} className="font-medium text-brand-700 hover:underline">{it.clonedFrom.title}</Link> by{' '}
              <Link href={`/authors/${it.clonedFrom.authorId}`} className="font-medium text-brand-700 hover:underline">{it.clonedFrom.authorName}</Link>
            </p>
          )}
          <div className="mt-5">
            <PublicActions itineraryId={it.id} authorId={it.author.id} title={it.title} />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-10 px-4 pt-8 sm:px-6">
        <section aria-labelledby="pub-budget" className="rounded-xl bg-ink-900 px-5 py-4 text-white">
          <h2 id="pub-budget" className="text-sm text-ink-300">Estimated budget for the whole trip</h2>
          {it.budget.total !== null ? (
            <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
              <Money amount={it.budget.total} currency={currency} className="font-display text-3xl font-bold" />
              {it.budget.rateDate && <span className="text-xs text-ink-300">exchange rates of {formatDate(it.budget.rateDate)}</span>}
            </p>
          ) : (
            <p className="mt-1 text-sm text-ink-300">The total needs exchange rates that are not available right now. The amounts are listed in each day.</p>
          )}
        </section>

        {it.groups.length > 0 && (
          <section aria-labelledby="pub-cities" className="space-y-4">
            <h2 id="pub-cities" className="text-2xl font-bold text-ink-900">Cities</h2>
            <CityGroupsView groups={it.groups} currency={currency} />
          </section>
        )}

        <section aria-labelledby="pub-days" className="space-y-4">
          <h2 id="pub-days" className="text-2xl font-bold text-ink-900">Day by day</h2>
          <DaysView itinerary={it} />
        </section>
      </div>
    </article>
  );
}
