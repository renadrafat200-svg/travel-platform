import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FavouriteButton } from '@/components/favourites/FavouriteButton';
import { HotelReviewsPlaceholder } from '@/components/hotels/Placeholders';
import { PhotoGallery } from '@/components/hotels/PhotoGallery';
import { PolicyView } from '@/components/hotels/PolicyView';
import { RoomPicker } from '@/components/hotels/RoomPicker';
import { RatingBadge, Stars } from '@/components/hotels/Stars';
import { Card } from '@/components/ui/Card';
import { Alert, ErrorState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { ApiError, messageOf } from '@/lib/api/types';
import { cityLabel, readHotelSearchParams, type City, type HotelDetails } from '@/lib/hotels';

type Params = Promise<{ id: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

async function loadHotel(id: string, checkIn?: string, checkOut?: string): Promise<HotelDetails | null> {
  try {
    return await apiServer<HotelDetails>(`/hotels/${encodeURIComponent(id)}`, {
      query: checkIn && checkOut ? { checkIn, checkOut } : undefined,
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const hotel = await loadHotel(id).catch(() => null);
  if (!hotel) return { title: 'Hotel not found' };
  return {
    title: hotel.name,
    description: (hotel.description ?? `${hotel.starRating}-star hotel at ${hotel.address}.`).slice(0, 160),
    openGraph: { title: hotel.name, images: hotel.photos[0] ? [hotel.photos[0].url] : undefined },
  };
}

/**
 * Hotel details (HTL-02, HTL-15). Dynamic SSR: free rooms change all the time, and the
 * hotel's own moderator may open it while it is deactivated. Client parts: the photo gallery,
 * the room picker (dates -> free rooms -> rooms and guests) and the favourite button.
 */
export default async function HotelPage({ params, searchParams }: { params: Params; searchParams: SP }) {
  const { id } = await params;
  const search = readHotelSearchParams(await searchParams);

  let hotel: HotelDetails | null;
  try {
    // With valid dates the backend also lists the free rooms. Past or bad dates: load without them.
    hotel = await loadHotel(id, search.checkIn, search.checkOut).catch((err) =>
      err instanceof ApiError && err.status === 400 ? loadHotel(id) : Promise.reject(err),
    );
  } catch (err) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <ErrorState title="We could not load this hotel" message={messageOf(err)} />
      </div>
    );
  }
  if (!hotel) notFound();

  const cities = await apiServer<City[]>('/cities', { auth: false, next: { revalidate: 3600 } }).catch(() => [] as City[]);
  const city = cityLabel(hotel.city, cities);
  const backToSearch =
    search.checkIn && search.checkOut
      ? `/hotels/search?${new URLSearchParams({ city: hotel.city, checkIn: search.checkIn, checkOut: search.checkOut, guests: String(search.guests) })}`
      : `/hotels/search?city=${encodeURIComponent(hotel.city)}`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <nav className="mb-4 text-sm text-ink-500" aria-label="Breadcrumb">
        <Link href="/hotels" className="hover:text-brand-700">
          Hotels
        </Link>{' '}
        /{' '}
        <Link href={backToSearch} className="hover:text-brand-700">
          {city}
        </Link>
      </nav>

      {!hotel.isActive && (
        <div className="mb-4">
          <Alert kind="warning">This hotel is deactivated: travellers cannot find or book it. You see it because you manage it.</Alert>
        </div>
      )}

      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Stars count={hotel.starRating} />
          <h1 className="mt-1 text-3xl font-bold text-ink-900 sm:text-4xl">{hotel.name}</h1>
          <p className="mt-1 text-ink-500">
            {hotel.address} · {city}, {hotel.country}
          </p>
          <RatingBadge rating={hotel.averageRating} count={hotel.reviewCount} className="mt-2" />
        </div>
        <FavouriteButton type="hotel" id={hotel.id} />
      </header>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="min-w-0 space-y-8 lg:col-span-2">
          <PhotoGallery photos={hotel.photos} name={hotel.name} />

          {hotel.description && (
            <section aria-labelledby="about-heading">
              <h2 id="about-heading" className="mb-2 text-xl font-bold text-ink-900">
                About
              </h2>
              <p className="leading-relaxed whitespace-pre-line text-ink-700">{hotel.description}</p>
            </section>
          )}

          <RoomPicker
            key={`${search.checkIn}-${search.checkOut}`}
            hotelId={hotel.id}
            initial={hotel.availableRooms}
            initialCheckIn={search.checkIn}
            initialCheckOut={search.checkOut}
            guests={search.guests}
          />

          <section aria-labelledby="reviews-heading">
            <h2 id="reviews-heading" className="mb-3 text-xl font-bold text-ink-900">
              Reviews
            </h2>
            {/* PLACEHOLDER: replace with Omar's <HotelReviews hotelId={hotel.id} /> when it is on develop */}
            <HotelReviewsPlaceholder hotelId={hotel.id} averageRating={hotel.averageRating} reviewCount={hotel.reviewCount} />
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {hotel.amenities.length > 0 && (
            <Card>
              <h2 className="mb-3 font-semibold text-ink-900">Amenities</h2>
              <ul className="flex flex-wrap gap-2">
                {hotel.amenities.map((a) => (
                  <li key={a} className="rounded-full bg-ink-50 px-3 py-1 text-sm text-ink-700 capitalize">
                    {a}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <h2 className="mb-3 font-semibold text-ink-900">Policies</h2>
            <PolicyView
              checkInTime={hotel.policies.checkInTime}
              checkOutTime={hotel.policies.checkOutTime}
              tiers={hotel.policies.cancellationTiers}
              notes={hotel.policies.notes}
            />
          </Card>
          <p className="px-1 text-xs text-ink-500">All prices are in US dollars and include every night of your stay.</p>
        </aside>
      </div>
    </div>
  );
}
