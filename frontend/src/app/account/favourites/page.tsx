import type { Metadata } from 'next';
import Link from 'next/link';
import { RemoveFavouriteButton } from '@/components/favourites/RemoveFavouriteButton';
import { FAVOURITE_LABELS, favouriteHref, type Favourite, type FavouriteType } from '@/components/favourites/types';
import { PageHeader } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Favourites', robots: { index: false } };

const TYPES: FavouriteType[] = ['hotel', 'itinerary', 'post'];
const PLURAL: Record<FavouriteType, string> = { hotel: 'Hotels', itinerary: 'Itineraries', post: 'Blog posts' };

/** Bonus: my saved hotels, public itineraries and posts (Dynamic SSR) */
export default async function FavouritesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const type = TYPES.includes(sp.type as FavouriteType) ? (sp.type as FavouriteType) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await apiServer<Paginated<Favourite>>('/favourites', { query: { type, page, limit: 12 } });

  const tab = (t?: FavouriteType) => (
    <Link
      key={t ?? 'all'}
      href={t ? `/account/favourites?type=${t}` : '/account/favourites'}
      aria-current={t === type ? 'page' : undefined}
      className={cn(
        '-mb-px border-b-2 px-4 py-2 text-sm font-medium whitespace-nowrap',
        t === type ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-600 hover:text-slate-900',
      )}
    >
      {t ? PLURAL[t] : 'All'}
    </Link>
  );

  return (
    <>
      <PageHeader title="Favourites" description="Hotels, itineraries and blog posts you saved." />
      <nav aria-label="Favourite types" className="mb-5 flex overflow-x-auto border-b border-slate-200">
        {tab()}
        {TYPES.map(tab)}
      </nav>

      {data.items.length === 0 ? (
        <EmptyState
          title={type ? `No saved ${PLURAL[type].toLowerCase()}` : 'Nothing saved yet'}
          message="Use the ♡ Save button on a hotel, a public itinerary or a blog post to keep it here."
          action={
            <Link href={type === 'post' ? '/blog' : type === 'itinerary' ? '/itineraries' : '/hotels'} className="text-sm font-medium text-brand-700 hover:underline">
              Start exploring →
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {data.items.map((f) => (
            <li
              key={`${f.type}-${f.id}`}
              className={cn('flex items-start justify-between gap-3 rounded-xl border bg-white p-4 shadow-sm', f.available ? 'border-slate-200' : 'border-dashed border-slate-300 bg-slate-50')}
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500 uppercase">{FAVOURITE_LABELS[f.type]}</p>
                {f.available ? (
                  <Link href={favouriteHref(f.type, f.id)} className="block truncate font-semibold text-slate-900 hover:underline">
                    {f.title}
                  </Link>
                ) : (
                  <p className="truncate font-semibold text-slate-500">{f.title ?? 'Deleted item'}</p>
                )}
                <p className="mt-1 text-sm text-slate-600">{details(f)}</p>
                {!f.available && (
                  <p className="mt-2 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                    No longer available{f.title ? ' (removed, made private or hidden)' : ''}
                  </p>
                )}
                <p className="mt-2 text-xs text-slate-400">Saved {formatDate(f.savedAt)}</p>
              </div>
              <RemoveFavouriteButton type={f.type} id={f.id} />
            </li>
          ))}
        </ul>
      )}
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/account/favourites" searchParams={sp} />
    </>
  );
}

function details(f: Favourite): string {
  if (f.type === 'hotel') {
    return [f.starRating ? `${f.starRating}★` : null, f.averageRating != null ? `rated ${f.averageRating.toFixed(1)}` : null]
      .filter(Boolean)
      .join(' · ');
  }
  if (f.type === 'itinerary') {
    return [f.days ? `${f.days} day${f.days === 1 ? '' : 's'}` : null, f.countries?.join(', ')].filter(Boolean).join(' · ');
  }
  return [f.tags?.length ? f.tags.map((t) => `#${t}`).join(' ') : null, f.likeCount != null ? `${f.likeCount} likes` : null]
    .filter(Boolean)
    .join(' · ');
}
