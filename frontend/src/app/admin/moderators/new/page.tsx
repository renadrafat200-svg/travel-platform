import type { Metadata } from 'next';
import type { Provider } from '@/components/admin/types';
import { PageHeader } from '@/components/ui/Card';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import { ModeratorForm } from './ModeratorForm';

export const metadata: Metadata = { title: 'New moderator', robots: { index: false } };

/** ACC-14 (Member 1, Judy): create an airline or hotel moderator account. Dynamic SSR. */
export default async function NewModeratorPage() {
  const [airlines, hotels] = await Promise.all([
    apiServer<Paginated<Provider>>('/airlines', { query: { limit: 100, includeInactive: true } }),
    apiServer<Paginated<Provider>>('/hotels', { query: { limit: 100, includeInactive: true } }),
  ]);
  return (
    <>
      <PageHeader
        title="New moderator"
        description="A moderator manages one airline or one hotel. They must change the password you set here at their first login."
      />
      <ModeratorForm airlines={airlines.items} hotels={hotels.items} />
    </>
  );
}
