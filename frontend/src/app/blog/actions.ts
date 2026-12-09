'use server';

import { revalidatePath, revalidateTag } from 'next/cache';

/**
 * The post page and the author page are ISR (static, rebuilt at most every 5 minutes).
 * After a change (publish, edit, delete, new comment, like) we ask Next.js to rebuild them now,
 * so nobody sees stale content: the cached backend answers (tags) and the cached pages (paths).
 */
export async function refreshBlogPages(postId?: string, authorId?: string) {
  if (postId) {
    revalidateTag(`post-${postId}`);
    revalidatePath(`/blog/${postId}`);
  }
  if (authorId) {
    revalidateTag(`author-${authorId}`);
    revalidatePath(`/authors/${authorId}`);
  }
  revalidateTag('posts');
  revalidatePath('/'); // the home page lists the latest posts
}
