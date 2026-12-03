import Link from 'next/link';
import { HomeSearch, type AirportOption, type CityOption } from '@/components/home/HomeSearch';
import { ButtonLink } from '@/components/ui/Button';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import { formatDate } from '@/lib/format';

/** Static page, rebuilt at most every 5 minutes (ISR). No cookies are read here. */
export const revalidate = 300;

interface PostItem {
  id: string;
  title: string;
  excerpt: string;
  author: { id: string; name: string };
  date: string;
  tags: string[];
  coverImage: string | null;
  likeCount: number;
  commentCount: number;
}
interface ItineraryItem {
  id: string;
  title: string;
  countries: string[];
  days: number;
  author: { id: string; name: string };
}

/** Public data; if the backend is down the page still renders (with empty lists) */
async function publicGet<T>(path: string, fallback: T, query?: Record<string, string | number>): Promise<T> {
  try {
    return await apiServer<T>(path, { auth: false, query, next: { revalidate } });
  } catch {
    return fallback;
  }
}

const emptyPage = { items: [], total: 0, page: 1, limit: 3, totalPages: 0 };

export default async function HomePage() {
  const [airports, cities, posts, itineraries] = await Promise.all([
    publicGet<AirportOption[]>('/airports', []),
    publicGet<CityOption[]>('/cities', []),
    publicGet<Paginated<PostItem>>('/posts', emptyPage, { limit: 3 }),
    publicGet<Paginated<ItineraryItem>>('/itineraries/public/search', emptyPage, { limit: 3 }),
  ]);

  return (
    <>
      <section className="bg-gradient-to-br from-brand-700 via-brand-600 to-sky-500 px-4 pt-14 pb-16 text-white sm:px-6">
        <div className="mx-auto max-w-4xl text-center">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Plan the whole trip in one place</h1>
          <p className="mx-auto mt-3 max-w-2xl text-base text-white/90 sm:text-lg">
            Book flights and hotels, build a day-by-day itinerary with a budget, and learn from other travellers.
          </p>
        </div>
        <div className="mt-8">
          <HomeSearch airports={airports} cities={cities} />
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <section className="mt-12 grid gap-4 sm:grid-cols-3">
          {[
            { title: 'Flights', text: 'One-way and round trips in economy, business or first class.', href: '/flights' },
            { title: 'Hotels', text: 'Rooms with live availability, reviews and clear cancellation policies.', href: '/hotels' },
            { title: 'Itineraries', text: 'Plan each day, track the budget in your currency and share it.', href: '/itineraries' },
          ].map((c) => (
            <Link key={c.href} href={c.href} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-brand-300 hover:shadow">
              <h2 className="font-semibold text-slate-900">{c.title} →</h2>
              <p className="mt-1 text-sm text-slate-600">{c.text}</p>
            </Link>
          ))}
        </section>

        <section className="mt-14" aria-labelledby="latest-posts">
          <div className="mb-4 flex items-end justify-between">
            <h2 id="latest-posts" className="text-xl font-bold text-slate-900">Latest from the blog</h2>
            <Link href="/blog" className="text-sm font-medium text-brand-700 hover:underline">All posts →</Link>
          </div>
          {posts.items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">No posts yet.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {posts.items.map((p) => (
                <article key={p.id} className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                  {p.coverImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.coverImage} alt="" className="h-40 w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="h-40 bg-gradient-to-br from-brand-100 to-sky-100" aria-hidden />
                  )}
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="font-semibold text-slate-900">
                      <Link href={`/blog/${p.id}`} className="hover:underline">{p.title}</Link>
                    </h3>
                    <p className="mt-1 line-clamp-3 flex-1 text-sm text-slate-600">{p.excerpt}</p>
                    <p className="mt-3 text-xs text-slate-500">
                      <Link href={`/authors/${p.author.id}`} className="hover:underline">{p.author.name}</Link> · {formatDate(p.date)} ·{' '}
                      {p.likeCount} likes · {p.commentCount} comments
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="mt-14" aria-labelledby="public-itineraries">
          <div className="mb-4 flex items-end justify-between">
            <h2 id="public-itineraries" className="text-xl font-bold text-slate-900">Itineraries shared by travellers</h2>
            <Link href="/itineraries" className="text-sm font-medium text-brand-700 hover:underline">Browse all →</Link>
          </div>
          {itineraries.items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">No public itineraries yet.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {itineraries.items.map((i) => (
                <Link key={i.id} href={`/itineraries/${i.id}`} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand-300">
                  <h3 className="font-semibold text-slate-900">{i.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    {i.days} day{i.days === 1 ? '' : 's'} · {i.countries.join(', ')}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">by {i.author.name}</p>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="mt-14 rounded-2xl bg-slate-900 px-6 py-10 text-center text-white">
          <h2 className="text-2xl font-bold">Ready to plan your next trip?</h2>
          <p className="mt-2 text-slate-300">Create a free account to book, save favourites and build itineraries.</p>
          <div className="mt-5 flex justify-center gap-3">
            <ButtonLink href="/register" size="lg">Create an account</ButtonLink>
            <ButtonLink href="/itineraries" size="lg" variant="secondary">Get inspired</ButtonLink>
          </div>
        </section>
      </div>
    </>
  );
}
