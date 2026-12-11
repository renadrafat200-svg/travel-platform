import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PostCard } from '@/components/blog/PostCard';
import { PagedList } from '@/components/ui/ClientPager';
import { EmptyState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { BLOG_REVALIDATE_SECONDS, type AuthorPage } from '@/lib/blog';
import { formatDate } from '@/lib/format';

/**
 * BLG-10 (Member 5, Omar): public author page. RENDERING: ISR, like the post page:
 * the same for every visitor, built once and kept for 5 minutes, rebuilt right away after
 * the author publishes, edits or deletes a post (refreshBlogPages).
 */
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ id: string }> };

const getAuthor = cache(async (id: string) => {
  try {
    return await apiServer<AuthorPage>(`/authors/${id}`, { auth: false, query: { limit: 100 }, next: { revalidate: BLOG_REVALIDATE_SECONDS, tags: [`author-${id}`, 'posts'] } });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getAuthor((await params).id);
  return {
    title: `${a.name}, travel writer`,
    description: `${a.posts.total} travel post${a.posts.total === 1 ? '' : 's'} and ${a.publicItineraries.length} public itineraries by ${a.name}.`,
  };
}

export default async function AuthorPageView({ params }: Props) {
  const a = await getAuthor((await params).id);
  return (
    <>
      <section className="bg-ink-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-12 sm:flex-row sm:items-center sm:px-6">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white/10 font-display text-4xl font-bold uppercase">
            {a.name.slice(0, 1)}
          </span>
          <div>
            <h1 className="text-4xl font-extrabold">{a.name}</h1>
            <p className="mt-1 text-ink-200">
              Writing since {formatDate(a.joinedAt)}. {a.posts.total} post{a.posts.total === 1 ? '' : 's'}, {a.publicItineraries.length} public
              itinerar{a.publicItineraries.length === 1 ? 'y' : 'ies'}.
            </p>
          </div>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h2 className="mb-6 text-2xl font-bold text-ink-900">Posts</h2>
        {a.posts.items.length === 0 ? <EmptyState title="No published posts yet" /> : (
          <PagedList className="grid gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {a.posts.items.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </PagedList>
        )}

        {a.publicItineraries.length > 0 && (
          <>
            <h2 className="mt-14 mb-6 text-2xl font-bold text-ink-900">Public itineraries</h2>
            <PagedList as="ul" className="divide-y divide-ink-100 overflow-hidden rounded-xl border border-ink-100 bg-white">
              {a.publicItineraries.map((it) => (
                <li key={it.id}>
                  <Link href={`/itineraries/${it.id}`} className="flex items-center gap-5 px-5 py-4 hover:bg-ink-50">
                    <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-ink-900 text-white">
                      <span className="font-display text-lg leading-none font-bold">{it.days}</span>
                      <span className="text-[10px] text-ink-300">{it.days === 1 ? 'day' : 'days'}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink-900">{it.title}</span>
                      <span className="block truncate text-sm text-ink-500">{it.countries.join(', ')}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </PagedList>
          </>
        )}
      </div>
    </>
  );
}
