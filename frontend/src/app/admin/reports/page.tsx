import type { Metadata } from 'next';
import Link from 'next/link';
import { FilterBar, FilterSelect } from '@/components/admin/FilterBar';
import { one, REASON_LABELS, type AdminReport, type SearchParams } from '@/components/admin/types';
import { PageHeader } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';
import { ReportActions } from './ReportActions';

export const metadata: Metadata = { title: 'Reports', robots: { index: false } };

const STATUS_LABEL: Record<string, string> = {
  open: 'open',
  dismissed: 'dismissed',
  content_hidden: 'hidden',
  content_deleted: 'deleted',
};

/** Where the reported content can be seen (posts and itineraries have their own pages) */
function contentLink(r: AdminReport): string | null {
  if (r.targetType === 'post') return `/blog/${r.targetId}`;
  if (r.targetType === 'itinerary') return `/itineraries/${r.targetId}`;
  return null;
}

/** GEN-09 / GEN-10 (Member 1, Judy): reported content; dismiss, hide or delete it. Dynamic SSR. */
export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  // Open reports first: that is the admin's to-do list
  const status = one(sp.status) ?? (sp.status === '' ? undefined : 'open');
  const targetType = one(sp.targetType);
  const page = Number(one(sp.page)) || 1;
  const data = await apiServer<Paginated<AdminReport>>('/admin/reports', { query: { status, targetType, page, limit: 20 } });

  return (
    <>
      <PageHeader title="Reports" description="Content users reported. Hide it to keep it but make it invisible, or delete it for good." />
      <FilterBar action="/admin/reports">
        <FilterSelect
          label="Status"
          name="status"
          defaultValue={status}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'dismissed', label: 'Dismissed' },
            { value: 'content_hidden', label: 'Content hidden' },
            { value: 'content_deleted', label: 'Content deleted' },
          ]}
        />
        <FilterSelect
          label="Content"
          name="targetType"
          defaultValue={targetType}
          options={[
            { value: 'post', label: 'Blog posts' },
            { value: 'comment', label: 'Comments' },
            { value: 'review', label: 'Reviews' },
            { value: 'itinerary', label: 'Itineraries' },
          ]}
        />
      </FilterBar>

      {data.items.length === 0 ? (
        <EmptyState title={status === 'open' ? 'No open reports' : 'No reports'} message={status === 'open' ? 'Nothing to review right now.' : undefined} />
      ) : (
        <ul className="space-y-3">
          {data.items.map((r) => {
            const href = contentLink(r);
            return (
              <li key={r._id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={r.status === 'open' ? 'open' : r.status === 'dismissed' ? 'dismissed' : 'hidden'} label={STATUS_LABEL[r.status]} />
                      <span className="text-sm font-semibold text-slate-900 capitalize">{r.targetType}</span>
                      <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">{REASON_LABELS[r.reason] ?? r.reason}</span>
                    </div>
                    {r.details && <p className="text-sm text-slate-700">“{r.details}”</p>}
                    <p className="text-xs text-slate-500">
                      Reported by {r.reporter ? `${r.reporter.firstName} ${r.reporter.lastName} (${r.reporter.email})` : 'a deleted user'} ·{' '}
                      {formatDateTime(r.createdAt)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {href ? (
                        <Link href={href} target="_blank" className="font-medium text-brand-700 hover:underline">Open the {r.targetType} ↗</Link>
                      ) : (
                        <>Content id <span className="font-mono">{r.targetId}</span></>
                      )}
                    </p>
                    {r.resolutionNote && <p className="text-xs text-slate-600">Admin note: {r.resolutionNote}</p>}
                  </div>
                  {r.status === 'open' && <ReportActions report={r} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/admin/reports" searchParams={sp} />
    </>
  );
}
