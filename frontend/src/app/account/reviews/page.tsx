import type { Metadata } from 'next';
import Link from 'next/link';
import { MyReviewActions } from '@/components/reviews/MyReviewActions';
import { ReviewItem } from '@/components/reviews/ReviewItem';
import { PageHeader } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { Alert, EmptyState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import type { Review } from '@/lib/reviews';

export const metadata: Metadata = { title: 'My reviews', robots: { index: false } };

/** HTL-23 (Member 5, Omar): the reviews I wrote; edit or delete them. Dynamic SSR. */
export default async function MyReviewsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await apiServer<Paginated<Review>>('/reviews/mine', { query: { page, limit: 10 } });
  return (
    <>
      <PageHeader title="My reviews" description="Reviews you wrote after your hotel stays." />
      {data.items.length === 0 ? (
        <EmptyState
          title="No reviews yet"
          message="After a completed stay, open the reservation in Hotel reservations to rate the hotel."
          action={<Link href="/account/hotels" className="font-semibold text-brand-700 hover:underline">My hotel reservations</Link>}
        />
      ) : (
        <div className="rounded-xl border border-ink-100 bg-white px-5">
          {data.items.map((r) => (
            <div key={r.id}>
              {r.isHidden && (
                <div className="pt-4">
                  <Alert kind="warning">An administrator hid this review, so only you can see it.</Alert>
                </div>
              )}
              <ReviewItem
                review={r}
                showReport={false}
                actions={
                  <>
                    <Link href={`/hotels/${r.hotelId}`} className="text-xs font-medium text-brand-700 hover:underline">View hotel</Link>
                    <MyReviewActions review={r} />
                  </>
                }
              />
            </div>
          ))}
        </div>
      )}
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/account/reviews" searchParams={sp} />
    </>
  );
}
