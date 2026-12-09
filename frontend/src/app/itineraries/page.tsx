import type { Metadata } from 'next';
import Link from 'next/link';
import { ItinerarySearchForm } from '@/components/itineraries/ItinerarySearchForm';
import { ButtonLink } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { messageOf, type Paginated } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { cityLabel } from '@/lib/hotels';
import { listLabel, type PublicItinerarySummary } from '@/lib/itineraries';

export const metadata: Metadata = {
  title: 'Itineraries',
  description: 'Day-by-day trip plans shared by Travel Platform travellers, with activities and budgets. Copy one and make it yours.',
};

/**
 * ITN-21 (Member 7): search public itineraries.
 * RENDERING: Dynamic SSR. The results depend on the search in the URL, so the page is rendered
 * on the server for each request (always fresh: an itinerary made private disappears at once).
 */
export const dynamic = 'force-dynamic';

type SP = Promise<Record<string, string | undefined>>;

const one = (v: string | undefined) => v?.trim() ?? '';
const days = (v: string | undefined) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 60 ? n : undefined;
};

export default async function ItinerariesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const keyword = one(sp.keyword);
  const country = one(sp.country).toUpperCase();
  const city = one(sp.city).toLowerCase();
  const minDays = days(sp.minDays);
  const maxDays = days(sp.maxDays);
  const page = Math.max(1, Number(sp.page) || 1);
  const filtered = Boolean(keyword || country || city || minDays || maxDays);

  let data: Paginated<PublicItinerarySummary> | null = null;
  let error: string | null = null;
  try {
    data = await apiServer<Paginated<PublicItinerarySummary>>('/itineraries/public/search', {
      auth: false,
      query: { keyword, country, city, minDays, maxDays, page, limit: 12 },
    });
  } catch (err) {
    error = messageOf(err);
  }

  return (
    <>
      <section className="border-b border-ink-100 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-4xl font-extrabold text-ink-900">Itineraries</h1>
              <p className="mt-2 max-w-xl text-ink-500">Day-by-day plans shared by other travellers. Copy one and make it yours.</p>
            </div>
            <ButtonLink href="/account/itineraries/new">Plan your own trip</ButtonLink>
          </div>
          <div className="mt-6">
            <ItinerarySearchForm
              initial={{
                keyword,
                country,
                city,
                minDays: minDays ? String(minDays) : '',
                maxDays: maxDays ? String(maxDays) : '',
              }}
            />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {error || !data ? (
          <ErrorState title="We could not search itineraries" message={error} />
        ) : (
          <>
            {filtered && (
              <p className="mb-6 text-sm text-ink-500">
                {data.total} itinerar{data.total === 1 ? 'y' : 'ies'} found.{' '}
                <Link href="/itineraries" className="font-medium text-brand-700 hover:underline">Clear the search</Link>
              </p>
            )}
            {data.items.length === 0 ? (
              <EmptyState
                title={filtered ? 'No itineraries match your search' : 'No public itineraries yet'}
                message={filtered ? 'Try another word, a wider range of days, or remove a filter.' : 'Make one of yours public and it will show here.'}
                action={<ButtonLink href="/account/itineraries/new" variant="secondary">Plan a trip</ButtonLink>}
              />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.items.map((it) => (
                  <li key={it.id}>
                    <article className="relative flex h-full flex-col rounded-xl border border-ink-100 bg-white p-5 shadow-[0_1px_2px_rgb(16_24_56/0.04)] transition-shadow hover:shadow-md">
                      <div className="flex items-start gap-4">
                        <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-ink-900 text-white">
                          <span className="font-display text-xl leading-none font-bold">{it.days}</span>
                          <span className="text-[11px] text-ink-300">{it.days === 1 ? 'day' : 'days'}</span>
                        </span>
                        <div className="min-w-0">
                          <h2 className="text-lg leading-snug font-semibold break-words text-ink-900">
                            <Link href={`/itineraries/${it.id}`} className="after:absolute after:inset-0 hover:text-brand-700">
                              {it.title}
                            </Link>
                          </h2>
                          <p className="text-sm text-ink-500">{listLabel(it.countries)}</p>
                        </div>
                      </div>
                      {it.cities.length > 0 && <p className="mt-3 text-sm break-words text-ink-700">{listLabel(it.cities.map((c) => cityLabel(c)), 5)}</p>}
                      <p className="mt-auto pt-4 text-xs text-ink-500">
                        by <span className="font-medium text-ink-700">{it.author.name}</span> · from {formatDate(it.startDate)}
                      </p>
                    </article>
                  </li>
                ))}
              </ul>
            )}
            <Pagination page={data.page} totalPages={data.totalPages} pathname="/itineraries" searchParams={sp} />
          </>
        )}
      </div>
    </>
  );
}
