import type { Metadata } from 'next';
import { FilterBar, FilterInput, FilterSelect } from '@/components/admin/FilterBar';
import { one, ROLE_OPTIONS, type AdminAccount, type SearchParams } from '@/components/admin/types';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import { ROLE_LABELS } from '@/lib/auth/roles';
import { formatDate } from '@/lib/format';
import { AccountActions } from './AccountActions';

export const metadata: Metadata = { title: 'Accounts', robots: { index: false } };

/** ACC-13..16, ACC-07a (Member 1, Judy): all accounts; suspend, reactivate, reset password. Dynamic SSR. */
export default async function AccountsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const query = {
    search: one(sp.search),
    role: one(sp.role),
    status: one(sp.status),
    page: Number(one(sp.page)) || 1,
    limit: 20,
  };
  const data = await apiServer<Paginated<AdminAccount>>('/admin/accounts', { query });

  return (
    <>
      <PageHeader
        title="Accounts"
        description={`${data.total} account${data.total === 1 ? '' : 's'}`}
        actions={<ButtonLink href="/admin/moderators/new">New moderator</ButtonLink>}
      />
      <FilterBar action="/admin/accounts" resetHref="/admin/accounts">
        <FilterInput label="Search" name="search" defaultValue={query.search} placeholder="Name or email" className="min-w-56 flex-1" />
        <FilterSelect label="Role" name="role" defaultValue={query.role} options={ROLE_OPTIONS} />
        <FilterSelect
          label="Status"
          name="status"
          defaultValue={query.status}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'suspended', label: 'Suspended' },
            { value: 'deactivated', label: 'Deleted by the user' },
          ]}
        />
      </FilterBar>

      <DataTable
        rows={data.items}
        rowKey={(a) => a.id}
        empty="No accounts match these filters."
        columns={[
          {
            key: 'name',
            header: 'Name',
            cell: (a) => (
              <div>
                <p className="font-medium text-slate-900">{a.firstName} {a.lastName}</p>
                <p className="text-xs text-slate-500">{a.email}</p>
              </div>
            ),
          },
          {
            key: 'role',
            header: 'Role',
            cell: (a) => (
              <div>
                <p>{ROLE_LABELS[a.role]}</p>
                {a.providerType && <p className="text-xs text-slate-500 capitalize">{a.providerType} account</p>}
              </div>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            cell: (a) => (
              <div className="flex flex-wrap gap-1">
                <StatusBadge status={a.status} label={a.status === 'deactivated' ? 'deleted' : undefined} />
                {a.mustChangePassword && <StatusBadge status="pending" label="temp. password" />}
                {!a.emailVerified && <StatusBadge status="inactive" label="email not confirmed" />}
              </div>
            ),
          },
          { key: 'created', header: 'Joined', cell: (a) => formatDate(a.createdAt), className: 'whitespace-nowrap' },
          { key: 'actions', header: <span className="sr-only">Actions</span>, cell: (a) => <AccountActions account={a} />, className: 'text-right' },
        ]}
      />
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/admin/accounts" searchParams={sp} />
    </>
  );
}
