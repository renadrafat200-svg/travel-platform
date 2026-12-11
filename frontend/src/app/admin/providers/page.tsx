import type { Metadata } from 'next';
import Link from 'next/link';
import { one, type Provider, type SearchParams } from '@/components/admin/types';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import { cn } from '@/lib/cn';
import { ProviderActions } from './ProviderActions';

export const metadata: Metadata = { title: 'Airlines & hotels', robots: { index: false } };

/** ACC-15 (Member 1, Judy): airlines and hotels, deactivate / reactivate. Dynamic SSR. */
export default async function ProvidersPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const type = one(sp.type) === 'hotel' ? 'hotel' : 'airline';
  const search = one(sp.search);
  const page = Number(one(sp.page)) || 1;
  const data = await apiServer<Paginated<Provider>>(type === 'airline' ? '/airlines' : '/hotels', {
    query: { includeInactive: true, search, page, limit: 10 },
  });

  const tab = (t: 'airline' | 'hotel', label: string) => (
    <Link
      href={`/admin/providers?type=${t}`}
      aria-current={t === type ? 'page' : undefined}
      className={cn(
        '-mb-px border-b-2 px-4 py-2 text-sm font-medium',
        t === type ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-600 hover:text-slate-900',
      )}
    >
      {label}
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Airlines & hotels"
        description="A deactivated airline or hotel is hidden from search and cannot be booked. Existing bookings are kept."
        actions={
          <ButtonLink href={type === 'airline' ? '/admin/airlines/new' : '/admin/hotels/new'}>
            New {type}
          </ButtonLink>
        }
      />
      <nav className="mb-4 flex border-b border-slate-200">
        {tab('airline', 'Airlines')}
        {tab('hotel', 'Hotels')}
      </nav>
      <form action="/admin/providers" className="mb-4 flex gap-2">
        <input suppressHydrationWarning type="hidden" name="type" value={type} />
        <input
          name="search"
          defaultValue={search}
          placeholder={`Search ${type}s by name`}
          suppressHydrationWarning
          className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
        />
      </form>
      <DataTable
        rows={data.items}
        rowKey={(p) => p.id}
        empty={`No ${type}s found.`}
        columns={[
          {
            key: 'name',
            header: 'Name',
            cell: (p) => (
              <Link href={type === 'airline' ? `/airlines/${p.id}` : `/hotels/${p.id}`} className="font-medium text-slate-900 hover:underline">
                {p.name}
              </Link>
            ),
          },
          type === 'airline'
            ? { key: 'code', header: 'Code / country', cell: (p: Provider) => `${p.iataCode ?? ''} · ${p.country ?? ''}` }
            : { key: 'city', header: 'City / stars', cell: (p: Provider) => `${p.city ?? ''} · ${p.starRating ?? '–'}★` },
          { key: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.isActive ? 'active' : 'inactive'} label={p.isActive ? 'active' : 'deactivated'} /> },
          { key: 'actions', header: <span className="sr-only">Actions</span>, cell: (p) => <ProviderActions type={type} provider={p} />, className: 'text-right' },
        ]}
      />
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/admin/providers" searchParams={sp} />
    </>
  );
}
