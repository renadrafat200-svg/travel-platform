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
      <section className="relative overflow-hidden bg-ink-900 px-4 pt-14 pb-20 text-white sm:px-6 sm:pt-20">
        <FlightPaths />
        <div className="relative mx-auto max-w-6xl">
          <h1 className="max-w-3xl text-4xl leading-[1.05] font-extrabold text-balance sm:text-6xl">Plan the whole trip in one place.</h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-200">
            Book the flight and the hotel, plan each day with a budget, and borrow ideas from people who went before you.
          </p>
          <div className="mt-10">
            <HomeSearch airports={airports} cities={cities} />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <section className="grid gap-8 border-b border-ink-100 py-14 sm:grid-cols-3" aria-label="What you can do">
          {[
            { title: 'Flights', text: 'One-way and round trips in economy, business or first, with seat holds while you pay.', href: '/flights', cta: 'Find a flight' },
            { title: 'Hotels', text: 'Live room availability, guest reviews and the cancellation policy before you book.', href: '/hotels', cta: 'Find a hotel' },
            { title: 'Itineraries', text: 'Day-by-day plans with activities and a running budget in your own currency.', href: '/itineraries', cta: 'Browse itineraries' },
          ].map((c) => (
            <div key={c.href}>
              <h2 className="text-xl font-bold text-ink-900">{c.title}</h2>
              <p className="mt-2 leading-relaxed text-ink-500">{c.text}</p>
              <Link href={c.href} className="mt-3 inline-block font-semibold text-brand-700 hover:underline">{c.cta}</Link>
            </div>
          ))}
        </section>

        <section className="py-14" aria-labelledby="latest-posts">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 id="latest-posts" className="text-2xl font-bold text-ink-900 sm:text-3xl">Stories from the road</h2>
            <Link href="/blog" className="shrink-0 font-semibold text-brand-700 hover:underline">Read the blog</Link>
          </div>
          {posts.items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink-200 bg-white p-8 text-center text-ink-500">
              No stories yet. The first published blog post will appear here.
            </p>
          ) : (
            <div className="grid gap-6 md:grid-cols-3">
              {posts.items.map((p, i) => (
                <article key={p.id} className={i === 0 ? 'md:col-span-2 md:row-span-2' : undefined}>
                  <Link href={`/blog/${p.id}`} className="group block">
                    <div className={`overflow-hidden rounded-xl bg-ink-100 ${i === 0 ? 'aspect-[16/10]' : 'aspect-[16/9]'}`}>
                      {p.coverImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.coverImage} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                      ) : (
                        <div className="airmail h-full w-full opacity-[0.12]" aria-hidden />
                      )}
                    </div>
                    <h3 className={`mt-3 font-bold text-ink-900 group-hover:text-brand-700 ${i === 0 ? 'text-2xl' : 'text-lg'}`}>{p.title}</h3>
                  </Link>
                  <p className={`mt-1 text-ink-500 ${i === 0 ? 'line-clamp-3' : 'line-clamp-2 text-sm'}`}>{p.excerpt}</p>
                  <p className="mt-2 text-sm text-ink-500">
                    <Link href={`/authors/${p.author.id}`} className="font-medium text-ink-700 hover:underline">{p.author.name}</Link>, {formatDate(p.date)}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="pb-6" aria-labelledby="public-itineraries">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 id="public-itineraries" className="text-2xl font-bold text-ink-900 sm:text-3xl">Trips you can copy</h2>
            <Link href="/itineraries" className="shrink-0 font-semibold text-brand-700 hover:underline">All itineraries</Link>
          </div>
          {itineraries.items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink-200 bg-white p-8 text-center text-ink-500">
              No public itineraries yet. Make one of yours public and it will show here.
            </p>
          ) : (
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-xl border border-ink-100 bg-white">
              {itineraries.items.map((it) => (
                <li key={it.id}>
                  <Link href={`/itineraries/${it.id}`} className="flex items-center gap-5 px-5 py-4 hover:bg-ink-50">
                    <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-ink-900 text-white">
                      <span className="font-display text-xl leading-none font-bold">{it.days}</span>
                      <span className="text-[11px] text-ink-300">{it.days === 1 ? 'day' : 'days'}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink-900">{it.title}</span>
                      <span className="block truncate text-sm text-ink-500">{it.countries.join(', ')}, planned by {it.author.name}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-14 flex flex-col items-start gap-5 rounded-2xl bg-brand-600 px-6 py-10 text-white sm:flex-row sm:items-center sm:justify-between sm:px-10">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">Your next trip starts with an account.</h2>
            <p className="mt-2 text-brand-100">Free. Save favourites, book in USD and keep every plan in one place.</p>
          </div>
          <ButtonLink href="/register" size="lg" variant="secondary" className="shrink-0 border-transparent">Create an account</ButtonLink>
        </section>
      </div>
    </>
  );
}

/** Dashed great-circle routes behind the hero, like the route map in an in-flight magazine */
function FlightPaths() {
  const routes = [
    'M-40 380 C 220 120, 520 80, 760 210',
    'M180 520 C 420 260, 820 220, 1180 90',
    'M640 560 C 820 330, 1080 300, 1320 360',
    'M-60 120 C 260 40, 600 40, 880 -30',
  ];
  return (
    <svg aria-hidden viewBox="0 0 1280 560" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full">
      {routes.map((d) => (
        <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="1 9" strokeLinecap="round" className="text-ink-500" />
      ))}
      <circle cx="760" cy="210" r="4" className="fill-airmail" />
      <circle cx="1180" cy="90" r="3" className="fill-brand-400" />
      <circle cx="180" cy="520" r="3" className="fill-ink-300" />
    </svg>
  );
}
