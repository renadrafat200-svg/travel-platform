import type { Metadata } from 'next';
import { RatingSummary } from '@/components/reviews/HotelReviews';
import { ReplyActions } from '@/components/reviews/ReplyActions';
import { ReviewItem } from '@/components/reviews/ReviewItem';
import { PageHeader } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { myHotel } from '@/lib/hotel-moderator';
import type { HotelReviewsPage } from '@/lib/reviews';

export const metadata: Metadata = { title: 'Guest reviews', robots: { index: false } };

/** HTL-26 (bonus, Member 5, Omar): reviews of my hotel; write, edit or delete the public reply. Dynamic SSR. */
export default async function HotelReviewsModeratorPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const hotel = await myHotel();
  const data = await apiServer<HotelReviewsPage>(`/hotels/${hotel.id}/reviews`, { query: { page, limit: 10 } });
  return (
    <>
      <PageHeader title="Guest reviews" description="Reply publicly to thank guests or answer a complaint. Your reply appears under the review." />
      <div className="mb-6 rounded-xl border border-ink-100 bg-white p-5">
        <RatingSummary average={data.averageRating} count={data.ratingCount} />
      </div>
      {data.reviews.items.length === 0 ? (
        <EmptyState title="No reviews yet" message="Guests can review your hotel after a completed stay." />
      ) : (
        <div className="rounded-xl border border-ink-100 bg-white px-5">
          {data.reviews.items.map((r) => (
            <ReviewItem key={r.id} review={r} showReport={false} actions={<ReplyActions review={r} />} />
          ))}
        </div>
      )}
      <Pagination page={data.reviews.page} totalPages={data.reviews.totalPages} pathname="/hotel/reviews" searchParams={sp} />
    </>
  );
}
