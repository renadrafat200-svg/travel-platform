import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BaggagePolicyView, CancellationRulesList } from '@/components/flights/PolicyView';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import type { Airline } from '@/lib/flights';
import { getCountries, type Country } from '@/lib/reference';

type Props = { params: Promise<{ id: string }> };

/**
 * Public airline page (FLT-01). ISR: built the first time someone opens it and rebuilt at most
 * every 5 minutes, because a profile changes rarely. No cookies are read, so it can be cached.
 * A deactivated airline answers 404 (the backend hides it from the public).
 */
export const revalidate = 300;

/** No pages are built ahead of time; each airline page is built on its first visit, then cached */
export async function generateStaticParams() {
  return [];
}

async function loadAirline(id: string): Promise<Airline> {
  try {
    return await apiServer<Airline>(`/airlines/${encodeURIComponent(id)}`, { auth: false, next: { revalidate } });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const a = await apiServer<Airline>(`/airlines/${encodeURIComponent(id)}`, { auth: false, next: { revalidate } });
    return { title: a.name, description: a.description?.slice(0, 160) ?? `${a.name} (${a.iataCode}) on Travel Platform` };
  } catch {
    return { title: 'Airline' };
  }
}

export default async function AirlinePage({ params }: Props) {
  const { id } = await params;
  const [airline, countries] = await Promise.all([loadAirline(id), getCountries().catch(() => [] as Country[])]);
  const country = countries.find((c) => c.code === airline.country);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <nav className="mb-4 text-sm text-ink-500" aria-label="Breadcrumb">
        <Link href="/flights" className="hover:underline">Flights</Link> <span aria-hidden>/</span> Airlines <span aria-hidden>/</span>{' '}
        {airline.name}
      </nav>

      <header className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border border-ink-100 bg-white shadow-sm">
          {airline.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={airline.logoUrl} alt={`${airline.name} logo`} className="max-h-20 max-w-20 object-contain" />
          ) : (
            <span className="font-display text-2xl font-bold text-brand-700" aria-hidden>
              {airline.iataCode}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink-900">{airline.name}</h1>
          <p className="mt-1 text-ink-500">
            IATA code {airline.iataCode} · {country?.name ?? airline.country}
          </p>
        </div>
        <ButtonLink href="/flights" size="lg">Search flights</ButtonLink>
      </header>

      {airline.description && <p className="mt-6 max-w-3xl whitespace-pre-line text-ink-700">{airline.description}</p>}

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-1">
          <h2 className="mb-3 font-semibold text-ink-900">Contact</h2>
          <dl className="space-y-2 text-sm">
            {airline.website && (
              <div>
                <dt className="text-ink-500">Website</dt>
                <dd>
                  <a href={airline.website} target="_blank" rel="noopener noreferrer" className="break-all text-brand-700 hover:underline">
                    {airline.website.replace(/^https?:\/\//, '')}
                  </a>
                </dd>
              </div>
            )}
            {airline.contactEmail && (
              <div>
                <dt className="text-ink-500">Email</dt>
                <dd>
                  <a href={`mailto:${airline.contactEmail}`} className="break-all text-brand-700 hover:underline">{airline.contactEmail}</a>
                </dd>
              </div>
            )}
            {airline.contactPhone && (
              <div>
                <dt className="text-ink-500">Phone</dt>
                <dd className="text-ink-900">{airline.contactPhone}</dd>
              </div>
            )}
            {!airline.website && !airline.contactEmail && !airline.contactPhone && <p className="text-ink-500">No contact details yet.</p>}
          </dl>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold text-ink-900">Baggage</h2>
          <p className="mb-2 text-sm text-ink-500">The free allowance depends on the cabin; see each flight.</p>
          <BaggagePolicyView policy={airline.baggagePolicy} />
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold text-ink-900">Cancellation and refunds</h2>
          <CancellationRulesList policy={airline.cancellationPolicy} />
          {airline.cancellationPolicy.notes && <p className="mt-2 text-sm text-ink-500">{airline.cancellationPolicy.notes}</p>}
        </Card>
      </div>
    </div>
  );
}
