import type { Metadata } from 'next';
import { PostEditor } from '@/components/blog/PostEditor';
import { PageHeader } from '@/components/ui/Card';
import { myPublicItineraries } from '@/lib/blog-server';

export const metadata: Metadata = { title: 'New post', robots: { index: false } };

/** BLG-03 (Member 5, Omar): write a post. Dynamic SSR + Client editor. */
export default async function NewPostPage() {
  const itineraries = await myPublicItineraries();
  return (
    <>
      <PageHeader title="Write a post" />
      <PostEditor itineraries={itineraries} />
    </>
  );
}
