import type { Metadata } from 'next';
import Link from 'next/link';
import { FlightSearchForm } from '@/components/flights/FlightSearchForm';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import type { Airline, Airport } from '@/lib/flights';

export const metadata: Metadata = {
  title: 'Flights',
  description: 'Search one-way and round-trip flights and compare prices for your whole group.',
};

/**
 * Static + ISR (1 hour): airports and airlines change rarely and no cookies are read,
 * so the page is built once and served from the cache. The search itself is /flights/search (SSR).
 */
export const revalidate = 3600;

async function publicGet<T>(path: string, fallback: T, query?: Record<string, string | number>): Promise<T> {
  try {
    return await apiServer<T>(path, { auth: false, query, next: { revalidate } });
  } catch {
    return fallback;
  }
}

export default async function FlightsPage() {
  const [airports, airlines] = await Promise.all([
    publicGet<Airport[]>('/airports', []),
    publicGet<Paginated<Airline>>('/airlines', { items: [], total: 0, page: 1, limit: 100, totalPages: 0 }, { limit: 100 }),
  ]);

  return (
    <>
      <section className="bg-ink-900 px-4 pt-12 pb-14 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Find a flight</h1>
          <p className="mt-2 max-w-2xl text-white/90">
            One-way or round trip, in any cabin. Prices are for your whole group, and every time is shown in the
            airport’s own local time.
          </p>
          <div className="mt-6">
            <FlightSearchForm airports={airports} />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <section className="grid gap-4 sm:grid-cols-3">
          {[
            { title: 'Local times', text: 'Departure and arrival are shown in each airport’s time zone, with the UTC offset.' },
            { title: 'Total price', text: 'Adults and children pay the cabin fare, infants on a lap pay 10%.' },
            { title: 'Clear rules', text: 'Baggage allowance and refund rules are on every flight before you book.' },
          ].map((c) => (
            <div key={c.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-slate-900">{c.title}</h2>
              <p className="mt-1 text-sm text-slate-600">{c.text}</p>
            </div>
          ))}
        </section>

        {airlines.items.length > 0 && (
          <section className="mt-12" aria-labelledby="airlines-heading">
            <h2 id="airlines-heading" className="text-xl font-bold text-slate-900">Airlines on our platform</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {airlines.items.map((a) => (
                <li key={a.id}>
                  <Link href={`/airlines/${a.id}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand-300">
                  {a.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.logoUrl} alt="" className="h-10 w-10 rounded object-contain" loading="lazy" />
                  ) : (
                    <span className="flex h-10 w-10 items-center justify-center rounded bg-brand-50 text-sm font-bold text-brand-700" aria-hidden>
                      {a.iataCode}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{a.name}</p>
                    <p className="text-xs text-slate-500">{a.iataCode} · {a.country}</p>
                  </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-12 text-sm text-slate-500">
          Already booked? See <Link href="/account/flights" className="font-medium text-brand-700 hover:underline">My flights</Link>.
        </p>
      </div>
    </>
  );
}
