import type { Metadata } from 'next';
import Link from 'next/link';
import { HotelSearchForm } from '@/components/hotels/HotelSearchForm';
import { apiServer } from '@/lib/api/server';
import type { City } from '@/lib/hotels';

export const metadata: Metadata = {
  title: 'Hotels',
  description: 'Find hotels with free rooms for your dates, compare prices per night and book several rooms in one reservation.',
};

/**
 * Static + ISR (1 hour): only the city list is loaded and no cookies are read, so the page is
 * built once and served from the cache. The search itself is /hotels/search (Dynamic SSR).
 */
export const revalidate = 3600;

export default async function HotelsPage() {
  const cities = await apiServer<City[]>('/cities', { auth: false, next: { revalidate } }).catch(() => [] as City[]);

  return (
    <>
      <section className="bg-ink-900 px-4 pt-12 pb-14 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Find a hotel</h1>
          <p className="mt-2 max-w-2xl text-white/90">
            Tell us where and when. We only show hotels with enough free rooms for your whole stay and your whole group.
          </p>
          <div className="mt-6">
            <HotelSearchForm cities={cities} />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <section className="grid gap-4 sm:grid-cols-3">
          {[
            { title: 'Several rooms, one booking', text: 'Choose rooms for the whole family or group and pay once. Every room is held for you while you pay.' },
            { title: 'Price per night, up front', text: 'You see the price of each room per night and for the whole stay, in USD, before you book.' },
            { title: 'Clear cancellation', text: 'Each hotel’s refund rules are on its page, and you see the exact refund before you cancel.' },
          ].map((c) => (
            <div key={c.title} className="rounded-xl border border-ink-100 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-ink-900">{c.title}</h2>
              <p className="mt-1 text-sm text-ink-500">{c.text}</p>
            </div>
          ))}
        </section>

        {cities.length > 0 && (
          <section className="mt-12" aria-labelledby="cities-heading">
            <h2 id="cities-heading" className="text-xl font-bold text-ink-900">Browse by city</h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {[...cities]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/hotels/search?city=${encodeURIComponent(c.id)}`}
                      className="inline-flex rounded-full border border-ink-100 bg-white px-4 py-2 text-sm font-medium text-ink-800 shadow-sm hover:border-brand-300 hover:text-brand-700"
                    >
                      {c.name}
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        )}

        <p className="mt-12 text-sm text-ink-500">
          Already booked? See{' '}
          <Link href="/account/hotels" className="font-medium text-brand-700 hover:underline">
            My hotel stays
          </Link>
          .
        </p>
      </div>
    </>
  );
}
