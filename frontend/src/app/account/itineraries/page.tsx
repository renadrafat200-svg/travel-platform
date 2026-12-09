import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import { messageOf, type Paginated } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { listLabel, type ItinerarySummary } from '@/lib/itineraries';

export const metadata: Metadata = { title: 'My itineraries', robots: { index: false } };

type SP = Promise<Record<string, string | undefined>>;

/**
 * ITN-03 (Member 7): my itineraries, most recently updated first.
 * RENDERING: Dynamic SSR. The list is private (it needs my login cookie) and changes every time
 * I edit something, so it is rendered on the server for every request and never cached.
 */
export default async function MyItinerariesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  let data: Paginated<ItinerarySummary>;
  try {
    data = await apiServer<Paginated<ItinerarySummary>>('/itineraries', { query: { page, limit: 10 } });
  } catch (err) {
    return (
      <>
        <PageHeader title="My itineraries" />
        <ErrorState title="We could not load your itineraries" message={messageOf(err)} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="My itineraries"
        description="Plan your trips day by day, with activities and a budget. Make one public to share it."
        actions={<ButtonLink href="/account/itineraries/new">New itinerary</ButtonLink>}
      />
      {data.items.length === 0 ? (
        <EmptyState
          title="You have no itineraries yet"
          message="Start one from scratch, or copy a public itinerary someone else shared."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <ButtonLink href="/account/itineraries/new">New itinerary</ButtonLink>
              <ButtonLink href="/itineraries" variant="secondary">Browse public itineraries</ButtonLink>
            </div>
          }
        />
      ) : (
        <ul className="space-y-3">
          {data.items.map((it) => (
            <li key={it.id}>
              <article className="relative flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-[0_1px_2px_rgb(16_24_56/0.04)] hover:border-brand-300 sm:flex-row sm:items-center sm:gap-5">
                <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-ink-900 text-white">
                  <span className="font-display text-xl leading-none font-bold">{it.days}</span>
                  <span className="text-[11px] text-ink-300">{it.days === 1 ? 'day' : 'days'}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold break-words text-ink-900">
                    <Link href={`/account/itineraries/${it.id}`} className="after:absolute after:inset-0 hover:text-brand-700">
                      {it.title}
                    </Link>
                  </h2>
                  <p className="text-sm text-ink-500">
                    {listLabel(it.countries)} · {formatDate(it.startDate)}
                    {it.days > 1 && <> – {formatDate(it.endDate)}</>}
                    {it.days === 0 && <> · no days yet</>}
                  </p>
                  {it.clonedFrom && (
                    <p className="mt-0.5 text-xs text-ink-500">
                      Cloned from “{it.clonedFrom.title}” by {it.clonedFrom.authorName}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                  <div className="flex flex-wrap gap-1">
                    <StatusBadge status={it.visibility} />
                    {it.isHidden && <StatusBadge status="hidden" label="hidden by admin" />}
                  </div>
                  <span className="text-xs text-ink-500">Updated {formatDate(it.updatedAt)}</span>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm text-ink-500">
        {data.total > 0 && <>{data.total} itinerar{data.total === 1 ? 'y' : 'ies'} · </>}
        <Link href="/itineraries" className="font-medium text-brand-700 hover:underline">Find public itineraries to copy</Link>
      </p>
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/account/itineraries" searchParams={sp} />
    </>
  );
}
