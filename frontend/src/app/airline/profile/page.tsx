import type { Metadata } from 'next';
import { AirlineLogo, AirlineProfileForm } from '@/components/airline/AirlineProfileForm';
import { PageHeader } from '@/components/ui/Card';
import { apiServer } from '@/lib/api/server';
import type { Airline, Country } from '@/lib/flights';

export const metadata: Metadata = { title: 'Airline profile', robots: { index: false } };

/** Dynamic SSR (inside /airline). Edits go to PATCH /airlines/:id, the backend checks it is this moderator's airline. */
export default async function AirlineProfilePage() {
  const [airline, countries] = await Promise.all([
    apiServer<Airline>('/airlines/mine'),
    apiServer<Country[]>('/countries', { auth: false, next: { revalidate: 86400 } }),
  ]);
  return (
    <>
      <PageHeader title="Airline profile" description="What travellers see about your airline." />
      <div className="space-y-6">
        <AirlineLogo airline={airline} />
        <AirlineProfileForm key={JSON.stringify([airline.name, airline.country, airline.description, airline.website])} airline={airline} countries={countries} />
      </div>
    </>
  );
}
