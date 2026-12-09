import type { Metadata } from 'next';
import { HotelCard } from '@/components/hotels/HotelCard';
import { HotelResultFilters } from '@/components/hotels/HotelResultFilters';
import { HotelSearchForm } from '@/components/hotels/HotelSearchForm';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { messageOf } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { cityLabel, hotelHref, readHotelSearchParams, type City, type HotelSearchResponse } from '@/lib/hotels';

export const metadata: Metadata = {
  title: 'Hotel results',
  description: 'Hotels with free rooms for your dates and group.',
  robots: { index: false },
};

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Dynamic SSR (HTL-11, HTL-12): every search is different and free rooms change all the time,
 * so results are fetched on the server for each request. The home page links here as
 * /hotels/search?city=<cityId>&checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&guests=N (rooms optional).
 * Filters, sorting and pages live in the URL.
 */
export default async function HotelResultsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const params = readHotelSearchParams(sp);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const cities = await apiServer<City[]>('/cities', { auth: false, next: { revalidate: 3600 } }).catch(() => [] as City[]);
  const place = params.city ? cityLabel(params.city, cities) : params.country;

  const header = (
    <div className="bg-ink-50/70">
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        <HotelSearchForm key={JSON.stringify(params)} cities={cities} initial={params} compact />
      </div>
    </div>
  );

  if ((!params.city && !params.country) || !params.checkIn || !params.checkOut) {
    return (
      <>
        {header}
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <EmptyState
            title={place ? `When are you going to ${place}?` : 'Where would you like to stay?'}
            message="Choose a city, your check-in and check-out dates and the number of guests above, then search."
          />
        </div>
      </>
    );
  }

  let data: HotelSearchResponse;
  try {
    data = await apiServer<HotelSearchResponse>('/hotels/search', {
      auth: false,
      query: {
        city: params.city || undefined,
        country: params.city ? undefined : params.country || undefined,
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        guests: params.guests,
        rooms: params.rooms,
        minPrice: one(sp.minPrice),
        maxPrice: one(sp.maxPrice),
        minRating: one(sp.minRating),
        sortBy: one(sp.sortBy),
        order: one(sp.order),
        page,
        limit: 10,
      },
    });
  } catch (err) {
    return (
      <>
        {header}
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <ErrorState title="We could not search these hotels" message={messageOf(err)} />
        </div>
      </>
    );
  }

  const nights = data.search.nights;
  const filtered = Boolean(one(sp.minPrice) || one(sp.maxPrice) || one(sp.minRating));

  return (
    <>
      {header}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:flex lg:gap-6">
        <aside className="mb-6 lg:mb-0 lg:w-64 lg:shrink-0">
          <HotelResultFilters />
        </aside>

        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold text-ink-900">Hotels in {place}</h1>
              <p className="text-sm text-ink-500">
                {formatDate(params.checkIn)} – {formatDate(params.checkOut)} · {nights} night{nights === 1 ? '' : 's'} · {params.guests} guest
                {params.guests === 1 ? '' : 's'} · {params.rooms} room{params.rooms === 1 ? '' : 's'}
              </p>
            </div>
            {data.total > 0 && (
              <p className="text-sm text-ink-500">
                {data.total} hotel{data.total === 1 ? '' : 's'}
              </p>
            )}
          </div>

          {data.items.length === 0 ? (
            <EmptyState
              title="No hotels with free rooms"
              message={
                filtered
                  ? 'No hotel matches these filters. Try a wider price range or any rating.'
                  : `No hotel in ${place} has ${params.rooms > 1 ? `${params.rooms} free rooms` : 'a free room'} for ${params.guests} guest${params.guests === 1 ? '' : 's'} on these dates. Try other dates or fewer guests per room.`
              }
            />
          ) : (
            <ul className="space-y-3">
              {data.items.map((r) => (
                <li key={r.hotel.id}>
                  <HotelCard
                    id={r.hotel.id}
                    name={r.hotel.name}
                    city={cityLabel(r.hotel.city, cities)}
                    address={r.hotel.address}
                    starRating={r.hotel.starRating}
                    averageRating={r.hotel.averageRating}
                    reviewCount={r.hotel.reviewCount}
                    photo={r.hotel.photo}
                    amenities={r.hotel.amenities}
                    pricePerNight={r.pricePerNight}
                    href={hotelHref(r.hotel.id, params)}
                    actions={
                      <span className="text-xs text-ink-500">
                        {r.freeRooms} free room{r.freeRooms === 1 ? '' : 's'}
                      </span>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          <Pagination page={data.page} totalPages={data.totalPages} pathname="/hotels/search" searchParams={sp} />
        </div>
      </div>
    </>
  );
}
