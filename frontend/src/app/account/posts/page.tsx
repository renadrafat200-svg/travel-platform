import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import type { PostListItem } from '@/lib/blog';
import { formatDate } from '@/lib/format';

export const metadata: Metadata = { title: 'My blog posts', robots: { index: false } };

/** BLG-03 (Member 5, Omar): my drafts and published posts. Dynamic SSR. */
export default async function MyPostsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await apiServer<Paginated<PostListItem>>('/posts/mine', { query: { page, limit: 20 } });
  return (
    <>
      <PageHeader title="My blog posts" description="Drafts are only visible to you until you publish them." actions={<ButtonLink href="/account/posts/new">Write a post</ButtonLink>} />
      {data.items.length === 0 ? (
        <EmptyState title="You haven't written anything yet" message="Share a trip, a tip or an itinerary." action={<ButtonLink href="/account/posts/new">Write your first post</ButtonLink>} />
      ) : (
        <DataTable
          rows={data.items}
          rowKey={(p) => p.id}
          columns={[
            {
              key: 'title',
              header: 'Title',
              cell: (p) => (
                <div className="min-w-48">
                  <Link href={`/account/posts/${p.id}/edit`} className="font-semibold text-ink-900 hover:underline">{p.title}</Link>
                  {p.tags.length > 0 && <p className="text-xs text-ink-500">{p.tags.map((t) => `#${t}`).join(' ')}</p>}
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              cell: (p) => (
                <div className="flex flex-wrap gap-1">
                  <StatusBadge status={p.status ?? 'draft'} />
                  {p.isHidden && <StatusBadge status="hidden" label="hidden by admin" />}
                </div>
              ),
            },
            { key: 'stats', header: 'Likes / comments', cell: (p) => `${p.likeCount} / ${p.commentCount}` },
            { key: 'date', header: 'Updated', cell: (p) => formatDate(p.updatedAt ?? p.date), className: 'whitespace-nowrap' },
            {
              key: 'actions',
              header: <span className="sr-only">Actions</span>,
              className: 'text-right whitespace-nowrap',
              cell: (p) => (
                <span className="flex justify-end gap-3 text-sm font-medium">
                  {p.status === 'published' && !p.isHidden && <Link href={`/blog/${p.id}`} className="text-brand-700 hover:underline">View</Link>}
                  <Link href={`/account/posts/${p.id}/edit`} className="text-brand-700 hover:underline">Edit</Link>
                </span>
              ),
            },
          ]}
        />
      )}
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/account/posts" searchParams={sp} />
    </>
  );
}
