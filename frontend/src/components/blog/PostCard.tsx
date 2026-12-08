import Link from 'next/link';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import type { PostListItem } from '@/lib/blog';

/** A post in a list: cover, title, excerpt, author, date, tags, likes and comments */
export function PostCard({ post, featured }: { post: PostListItem; featured?: boolean }) {
  return (
    <article className={cn('flex flex-col', featured && 'md:col-span-2')}>
      <Link href={`/blog/${post.id}`} className="group block">
        <div className={cn('overflow-hidden rounded-xl bg-ink-100', featured ? 'aspect-[16/8]' : 'aspect-[16/10]')}>
          {post.coverImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={post.coverImage} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
          ) : (
            <div className="airmail h-full w-full opacity-[0.12]" aria-hidden />
          )}
        </div>
        <h2 className={cn('mt-3 font-bold text-ink-900 group-hover:text-brand-700', featured ? 'text-2xl' : 'text-lg')}>{post.title}</h2>
      </Link>
      <p className={cn('mt-1 text-ink-500', featured ? 'line-clamp-3' : 'line-clamp-2 text-sm')}>{post.excerpt}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-500">
        <Link href={`/authors/${post.author.id}`} className="font-medium text-ink-700 hover:underline">{post.author.name}</Link>
        <span>{formatDate(post.date)}</span>
        <span>♥ {post.likeCount}</span>
        <span>{post.commentCount} comment{post.commentCount === 1 ? '' : 's'}</span>
      </div>
      {post.tags.length > 0 && <TagList tags={post.tags} className="mt-2" />}
    </article>
  );
}

export function TagList({ tags, className }: { tags: string[]; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-1.5', className)}>
      {tags.map((t) => (
        <li key={t}>
          <Link href={`/blog/tags/${encodeURIComponent(t)}`} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-100">
            #{t}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function PostGrid({ posts }: { posts: PostListItem[] }) {
  return (
    <div className="grid gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
    </div>
  );
}
