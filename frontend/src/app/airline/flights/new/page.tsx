import type { Metadata } from 'next';
import { NewFlightForm } from '@/components/airline/NewFlightForm';
import { PageHeader } from '@/components/ui/Card';
import { apiServer } from '@/lib/api/server';
import type { Airline, Airport } from '@/lib/flights';

export const metadata: Metadata = { title: 'New flight', robots: { index: false } };

/** Dynamic SSR (inside /airline). The form itself is a Client Component. */
export default async function NewFlightPage() {
  const [airline, airports] = await Promise.all([
    apiServer<Airline>('/airlines/mine'),
    apiServer<Airport[]>('/airports', { auth: false, next: { revalidate: 3600 } }),
  ]);
  return (
    <>
      <PageHeader
        title="New flight"
        description={`For ${airline.name}. Enter every time in the airport’s own local time; the duration is worked out for you.`}
      />
      <NewFlightForm airports={airports} iataCode={airline.iataCode} />
    </>
  );
}
