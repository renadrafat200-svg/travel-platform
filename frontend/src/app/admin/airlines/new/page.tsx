import type { Metadata } from 'next';
import { NewAirlineForm } from '@/components/airline/NewAirlineForm';
import { PageHeader } from '@/components/ui/Card';
import { getCountries } from '@/lib/reference';

export const metadata: Metadata = { title: 'New airline', robots: { index: false } };

/** Admin pages are never cached: render on each request */
export const dynamic = 'force-dynamic';

/**
 * Admin: create an airline (Member 2, linked from Airlines & hotels and New moderator).
 * Dynamic SSR like every /admin page; the admin layout checks the role, the backend checks it again.
 */
export default async function NewAirlinePage() {
  const countries = await getCountries();
  return (
    <>
      <PageHeader
        title="New airline"
        description="Add an airline to the platform. Then create its moderator, who manages its flights and policies."
      />
      <NewAirlineForm countries={countries} />
    </>
  );
}
