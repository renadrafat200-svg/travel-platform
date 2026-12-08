import { getAttractions, type Attraction } from '@/lib/reference';

/**
 * Server component: the attractions of a city from Attractions.csv, e.g. on a hotel or
 * itinerary page: <AttractionsList city="cairo" cityName="Cairo" />.
 * Pass `attractions` if the page already loaded them. Renders nothing if the city has none
 * (or the list cannot be loaded), so it never breaks the page around it.
 */
export async function AttractionsList({
  city,
  cityName,
  attractions,
  title,
}: {
  /** city id, e.g. "cairo" */
  city: string;
  cityName?: string;
  attractions?: Attraction[];
  title?: string;
}) {
  const list = attractions ?? (await getAttractions(city).catch(() => [] as Attraction[]));
  const items = list.filter((a) => a.cityId === city.toLowerCase());
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={`attractions-${city}`} className="rounded-xl border border-ink-100 bg-white p-5 shadow-sm">
      <h2 id={`attractions-${city}`} className="font-display text-lg font-semibold text-ink-900">
        {title ?? `Things to see${cityName ? ` in ${cityName}` : ''}`}
      </h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {items.map((a) => (
          <li key={a.id} className="flex items-center gap-2 text-sm text-ink-700">
            <span aria-hidden className="text-brand-600">◆</span>
            {a.name}
          </li>
        ))}
      </ul>
    </section>
  );
}
