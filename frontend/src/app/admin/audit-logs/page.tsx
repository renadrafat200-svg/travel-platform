import type { Metadata } from 'next';
import { FilterBar, FilterInput } from '@/components/admin/FilterBar';
import { one, type AuditLog, type SearchParams } from '@/components/admin/types';
import { FilterError } from '@/components/admin/FilterError';
import { PageHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';

export const metadata: Metadata = { title: 'Audit log', robots: { index: false } };

/** GEN-07 (Member 1, Judy): who did what and when. Dynamic SSR. */
export default async function AuditLogsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const query = {
    action: one(sp.action),
    actorId: one(sp.actorId),
    targetType: one(sp.targetType),
    from: one(sp.from),
    to: one(sp.to),
    page: Number(one(sp.page)) || 1,
    limit: 25,
  };
  let data: Paginated<AuditLog>;
  try {
    data = await apiServer<Paginated<AuditLog>>('/admin/audit-logs', { query });
  } catch (err) {
    return <FilterError title="Audit log" err={err} reset="/admin/audit-logs" />;
  }

  return (
    <>
      <PageHeader title="Audit log" description={`${data.total} entr${data.total === 1 ? 'y' : 'ies'}, newest first`} />
      <FilterBar action="/admin/audit-logs" resetHref="/admin/audit-logs">
        <FilterInput label="Action" name="action" defaultValue={query.action} placeholder="e.g. account.suspend" />
        <FilterInput label="Target type" name="targetType" defaultValue={query.targetType} placeholder="e.g. user, hotel" />
        <FilterInput label="Actor id" name="actorId" defaultValue={query.actorId} />
        <FilterInput label="From" name="from" type="date" defaultValue={query.from} />
        <FilterInput label="To" name="to" type="date" defaultValue={query.to} />
      </FilterBar>
      <DataTable
        rows={data.items}
        rowKey={(l) => l._id}
        empty="No entries match these filters."
        columns={[
          { key: 'when', header: 'When', cell: (l) => formatDateTime(l.createdAt), className: 'whitespace-nowrap' },
          {
            key: 'who',
            header: 'Who',
            cell: (l) => (
              <div>
                <p>{l.actorEmail ?? 'system'}</p>
                {l.actorRole && <p className="text-xs text-slate-500">{l.actorRole.replace(/_/g, ' ')}</p>}
              </div>
            ),
          },
          { key: 'action', header: 'Action', cell: (l) => <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{l.action}</code> },
          {
            key: 'target',
            header: 'Target',
            cell: (l) =>
              l.targetType ? (
                <span>
                  {l.targetType} <span className="font-mono text-xs text-slate-500">{l.targetId?.slice(-6)}</span>
                </span>
              ) : (
                '–'
              ),
          },
          {
            key: 'details',
            header: 'Details',
            cell: (l) => <Details details={l.details} />,
          },
        ]}
      />
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/admin/audit-logs" searchParams={sp} />
    </>
  );
}

function Details({ details }: { details?: Record<string, unknown> }) {
  const entries = Object.entries(details ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!entries.length) return <span className="text-slate-400">–</span>;
  return (
    <dl className="max-w-xs space-y-0.5 text-xs">
      {entries.slice(0, 5).map(([k, v]) => (
        <div key={k} className="flex gap-1">
          <dt className="text-slate-500">{k}:</dt>
          <dd className="truncate text-slate-800">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}
