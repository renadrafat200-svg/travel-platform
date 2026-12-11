import type { Metadata } from 'next';
import Link from 'next/link';
import { PostGrid } from '@/components/blog/PostCard';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import type { PostListItem } from '@/lib/blog';

type Props = { params: Promise<{ tag: string }>; searchParams: Promise<Record<string, string | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tag } = await params;
  return { title: `#${decodeURIComponent(tag)} posts`, description: `Travel blog posts tagged #${decodeURIComponent(tag)}.` };
}

/** BLG-02 (Member 5, Omar): posts with one tag. Dynamic SSR. */
export default async function TagPage({ params, searchParams }: Props) {
  const tag = decodeURIComponent((await params).tag);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await apiServer<{ tag: string; items: PostListItem[]; page: number; totalPages: number; total: number }>(
    `/tags/${encodeURIComponent(tag)}/posts`,
    { query: { page, limit: 10 }, auth: false },
  );
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Link href="/blog" className="text-sm font-medium text-brand-700 hover:underline">All posts</Link>
      <h1 className="mt-2 text-4xl font-extrabold text-ink-900">#{data.tag}</h1>
      <p className="mt-1 mb-8 text-ink-500">{data.total} post{data.total === 1 ? '' : 's'}</p>
      {data.items.length === 0 ? <EmptyState title="No posts with this tag yet" /> : <PostGrid posts={data.items} />}
      <Pagination page={data.page} totalPages={data.totalPages} pathname={`/blog/tags/${encodeURIComponent(tag)}`} searchParams={sp} />
    </div>
  );
}
