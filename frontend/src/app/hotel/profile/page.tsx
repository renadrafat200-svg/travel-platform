import type { Metadata } from 'next';
import { HotelProfileForm } from '@/components/hotel/HotelProfileForm';
import { PhotoManager } from '@/components/hotel/PhotoManager';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Card';
import { apiServer } from '@/lib/api/server';
import { myHotel } from '@/lib/hotel-moderator';
import { cityLabel, type City } from '@/lib/hotels';

export const metadata: Metadata = { title: 'Hotel profile', robots: { index: false } };

/** HTL-01 / HTL-02 / GEN-08: edit the hotel's details and photos (Dynamic SSR, hotel moderators only) */
export default async function HotelProfilePage() {
  const [hotel, cities] = await Promise.all([
    myHotel(),
    apiServer<City[]>('/cities', { auth: false, next: { revalidate: 3600 } }).catch(() => [] as City[]),
  ]);
  return (
    <>
      <PageHeader
        title="Hotel profile"
        description="What travellers see on your hotel’s page and in search results."
        actions={
          <ButtonLink href={`/hotels/${hotel.id}`} variant="secondary">
            View public page
          </ButtonLink>
        }
      />
      <div className="space-y-6">
        <HotelProfileForm hotel={hotel} cityName={cityLabel(hotel.city, cities)} />
        <PhotoManager hotelId={hotel.id} photos={hotel.photos} />
      </div>
    </>
  );
}
