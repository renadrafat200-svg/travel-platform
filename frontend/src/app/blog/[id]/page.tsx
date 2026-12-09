import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Comments } from '@/components/blog/Comments';
import { LikeButton } from '@/components/blog/LikeButton';
import { OwnerBar } from '@/components/blog/OwnerBar';
import { TagList } from '@/components/blog/PostCard';
import { FavouriteButton } from '@/components/favourites/FavouriteButton';
import { ReportButton } from '@/components/reports/ReportButton';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { BLOG_REVALIDATE_SECONDS, type Post } from '@/lib/blog';
import { formatDate } from '@/lib/format';

/**
 * BLG-01 (Member 5, Omar): a published post. RENDERING: ISR.
 *  - The page is built once as static HTML and kept for 5 minutes (revalidate). Readers get it instantly,
 *    search engines see the full text, and the backend is not called for every visit.
 *  - Pages are built on the first visit (generateStaticParams returns []), then cached.
 *  - After a change (edit, delete, comment, like) the editor calls refreshBlogPages() (revalidatePath),
 *    so the page is rebuilt right away instead of waiting.
 *  - Everything that depends on WHO is looking ("liked by me", my comments' edit buttons, Edit post)
 *    is loaded in Client Components, so the static page is the same for everyone.
 */
export const revalidate = 300;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ id: string }> };

const getPost = cache(async (id: string): Promise<Post> => {
  try {
    // auth: false = no cookies, so the page can be cached and shared by everyone
    return await apiServer<Post>(`/posts/${id}`, { auth: false, next: { revalidate: BLOG_REVALIDATE_SECONDS, tags: [`post-${id}`] } });
  } catch (err) {
    // drafts, hidden and deleted posts are 404 for the public
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).id);
  const description = post.body.replace(/\s+/g, ' ').slice(0, 160);
  return {
    title: post.title,
    description,
    authors: [{ name: post.author.name, url: `/authors/${post.author.id}` }],
    openGraph: {
      type: 'article',
      title: post.title,
      description,
      publishedTime: post.date,
      tags: post.tags,
      images: post.images[0] ? [post.images[0].url] : undefined,
    },
  };
}

export default async function PostPage({ params }: Props) {
  const post = await getPost((await params).id);
  const paragraphs = post.body.split(/\n{2,}/);
  const [cover, ...gallery] = post.images;

  return (
    <article className="pb-10">
      <header className="bg-white">
        <div className="mx-auto max-w-3xl px-4 pt-10 pb-6 sm:px-6">
          <Link href="/blog" className="text-sm font-medium text-brand-700 hover:underline">Travel blog</Link>
          <h1 className="mt-3 text-4xl leading-tight font-extrabold text-balance text-ink-900 sm:text-5xl">{post.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-ink-500">
            <Link href={`/authors/${post.author.id}`} className="flex items-center gap-2 font-semibold text-ink-800 hover:underline">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-900 text-sm text-white uppercase">{post.author.name.slice(0, 1)}</span>
              {post.author.name}
            </Link>
            <time dateTime={post.date}>{formatDate(post.date)}</time>
            {post.updatedAt && post.updatedAt.slice(0, 10) !== post.date.slice(0, 10) && <span>updated {formatDate(post.updatedAt)}</span>}
          </div>
          {post.tags.length > 0 && <TagList tags={post.tags} className="mt-4" />}
          <OwnerBar postId={post.id} authorId={post.author.id} />
        </div>
      </header>

      {cover && (
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cover.url} alt="" className="aspect-[16/9] w-full rounded-2xl object-cover" />
        </div>
      )}

      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="mt-8 space-y-5 text-lg leading-relaxed text-ink-800">
          {paragraphs.map((p, i) => (
            <p key={i} className="whitespace-pre-line">{p}</p>
          ))}
        </div>

        {gallery.length > 0 && (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {gallery.map((img) => (
              <a key={img.id} href={img.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
              </a>
            ))}
          </div>
        )}

        {post.itinerary && (
          <Link
            href={`/itineraries/${post.itinerary.id}`}
            className="mt-8 flex items-center gap-4 rounded-xl border border-ink-100 bg-white p-4 hover:border-brand-300"
          >
            <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-ink-900 text-white">
              <span className="font-display text-xl leading-none font-bold">{post.itinerary.days}</span>
              <span className="text-[11px] text-ink-300">{post.itinerary.days === 1 ? 'day' : 'days'}</span>
            </span>
            <span className="min-w-0">
              <span className="block text-xs text-ink-500">The itinerary of this trip</span>
              <span className="block truncate font-semibold text-ink-900">{post.itinerary.title}</span>
              <span className="block truncate text-sm text-ink-500">
                {[...post.itinerary.cities, ...post.itinerary.countries].slice(0, 4).join(', ')}, {formatDate(post.itinerary.startDate)}
              </span>
            </span>
          </Link>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-3 border-y border-ink-100 py-4">
          <LikeButton postId={post.id} authorId={post.author.id} initialCount={post.likeCount} />
          <FavouriteButton type="post" id={post.id} />
          <span className="flex-1" />
          <ReportButton type="post" id={post.id} />
        </div>

        <Comments postId={post.id} authorId={post.author.id} initial={post.comments} />
      </div>
    </article>
  );
}
