import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PostEditor } from '@/components/blog/PostEditor';
import { Alert } from '@/components/ui/States';
import { PageHeader } from '@/components/ui/Card';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import type { Post } from '@/lib/blog';
import { requireSession } from '@/lib/auth/session';
import { myPublicItineraries } from '@/lib/blog-server';

export const metadata: Metadata = { title: 'Edit post', robots: { index: false } };

/** BLG-03 / BLG-04 (Member 5, Omar): edit or delete my post. Dynamic SSR + Client editor. */
export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireSession('any');
  let post: Post;
  try {
    post = await apiServer<Post>(`/posts/${id}`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
  if (post.author.id !== user.id && user.role !== 'admin') notFound();
  const itineraries = await myPublicItineraries();
  return (
    <>
      <PageHeader title="Edit post" />
      {post.isHidden && (
        <div className="mb-4">
          <Alert kind="warning">An administrator hid this post after a report. It is not visible to others.</Alert>
        </div>
      )}
      <PostEditor post={post} itineraries={itineraries} />
    </>
  );
}
