import type { Metadata } from 'next';
import { NewHotelForm } from '@/components/hotel/NewHotelForm';
import { PageHeader } from '@/components/ui/Card';
import { apiServer } from '@/lib/api/server';
import type { City } from '@/lib/hotels';

export const metadata: Metadata = { title: 'New hotel', robots: { index: false } };

/** HTL-01: admin creates a hotel (Dynamic SSR; the /admin layout checks the role). Member 4. */
export default async function NewHotelPage() {
  const cities = await apiServer<City[]>('/cities', { auth: false, next: { revalidate: 3600 } }).catch(() => [] as City[]);
  return (
    <>
      <PageHeader title="New hotel" description="Create the hotel, then create the hotel moderator who manages it." />
      <NewHotelForm cities={cities} />
    </>
  );
}
