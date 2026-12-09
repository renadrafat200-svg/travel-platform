import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ItineraryEditor } from '@/components/itineraries/editor/ItineraryEditor';
import { AttractionsList } from '@/components/pickers/AttractionsList';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import type { Itinerary } from '@/lib/itineraries';

export const metadata: Metadata = { title: 'Edit itinerary', robots: { index: false } };

type Props = { params: Promise<{ id: string }> };

/**
 * ITN-05..16 (Member 7): the itinerary editor.
 * RENDERING: Dynamic SSR for the first load (private, read with my login cookie); the editor
 * itself is a Client Component that sends each change and shows the backend's answer.
 * Below it: "things to see" in every city of the trip (Malak's AttractionsList) as activity ideas.
 */
export default async function EditItineraryPage({ params }: Props) {
  const { id } = await params;
  let itinerary: Itinerary;
  try {
    itinerary = await apiServer<Itinerary>(`/itineraries/${id}`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400 || err.status === 403)) notFound();
    throw err;
  }

  // one list per city of the trip, in the order they are visited
  const cities = [...new Map(itinerary.days.map((d) => [d.city, d.cityName])).entries()];

  return (
    <div className="space-y-8">
      <Link href={`/account/itineraries/${itinerary.id}`} className="text-sm font-medium text-brand-700 hover:underline">← Back to the itinerary</Link>
      <ItineraryEditor initial={itinerary} />
      {cities.length > 0 && (
        <section aria-labelledby="ideas" className="space-y-4">
          <div>
            <h2 id="ideas" className="text-xl font-bold text-ink-900">Activity ideas</h2>
            <p className="text-sm text-ink-500">Attractions in the cities of your trip. Use “Ideas” in a day’s activity form to add one.</p>
          </div>
          {cities.map(([city, name]) => (
            <AttractionsList key={city} city={city} cityName={name} />
          ))}
        </section>
      )}
    </div>
  );
}
