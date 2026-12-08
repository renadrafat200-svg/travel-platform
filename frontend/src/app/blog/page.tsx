import type { Metadata } from 'next';
import Link from 'next/link';
import { PostGrid } from '@/components/blog/PostCard';
import { ButtonLink, buttonClasses } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import type { PostListItem } from '@/lib/blog';

export const metadata: Metadata = {
  title: 'Travel blog',
  description: 'Travel stories, tips and itineraries written by Travel Platform travellers.',
};

type SP = Promise<Record<string, string | undefined>>;

/**
 * BLG-08 / BLG-09 (Member 5, Omar): published posts with search, tag filter and pagination.
 * Dynamic SSR: the result depends on the search box and the page number in the URL.
 */
export default async function BlogPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = sp.q?.trim() || undefined;
  const tag = sp.tag?.trim().replace(/^#+/, '') || undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await apiServer<Paginated<PostListItem>>('/posts', { query: { q, tag, page, limit: 12 }, auth: false });

  return (
    <>
      <section className="border-b border-ink-100 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-4xl font-extrabold text-ink-900">Travel blog</h1>
              <p className="mt-2 max-w-xl text-ink-500">Stories and tips from people who went there first.</p>
            </div>
            <ButtonLink href="/account/posts/new">Write a post</ButtonLink>
          </div>
          <form action="/blog" className="mt-6 flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="blog-q">Search posts</label>
            <input
              suppressHydrationWarning
              id="blog-q"
              name="q"
              defaultValue={q}
              placeholder="Search by title, tag or author"
              className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2.5 text-sm focus:border-brand-600 focus:ring-4 focus:ring-brand-600/15 focus:outline-none sm:max-w-md"
            />
            <label className="sr-only" htmlFor="blog-tag">Tag</label>
            <input
              suppressHydrationWarning
              id="blog-tag"
              name="tag"
              defaultValue={tag}
              placeholder="Tag, e.g. egypt"
              className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2.5 text-sm focus:border-brand-600 focus:ring-4 focus:ring-brand-600/15 focus:outline-none sm:w-48"
            />
            <button suppressHydrationWarning type="submit" className={buttonClasses('secondary', 'md')}>Search</button>
          </form>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {(q || tag) && (
          <p className="mb-6 text-sm text-ink-500">
            {data.total} post{data.total === 1 ? '' : 's'}
            {q && <> for “{q}”</>}
            {tag && <> tagged #{tag}</>}. <Link href="/blog" className="font-medium text-brand-700 hover:underline">Clear</Link>
          </p>
        )}
        {data.items.length === 0 ? (
          <EmptyState
            title={q || tag ? 'No posts match your search' : 'No posts yet'}
            message={q || tag ? 'Try another word or tag.' : 'Be the first to share a trip.'}
            action={<ButtonLink href="/account/posts/new" variant="secondary">Write a post</ButtonLink>}
          />
        ) : (
          <PostGrid posts={data.items} />
        )}
        <Pagination page={data.page} totalPages={data.totalPages} pathname="/blog" searchParams={sp} />
      </div>
    </>
  );
}
