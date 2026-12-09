import Link from 'next/link';
import { apiServer } from '@/lib/api/server';
import type { HotelReviewsPage } from '@/lib/reviews';
import { RATING_WORDS } from '@/lib/reviews';
import { RatingStars } from './RatingStars';
import { ReviewItem } from './ReviewItem';

/**
 * HTL-24 (Member 5, Omar): average rating and the newest reviews, with the hotel's reply under each.
 * Server component for Obay's hotel page: <HotelReviews hotelId={hotel.id} />.
 * The full paginated list is at /hotels/[id]/reviews.
 */
export async function HotelReviews({ hotelId, limit = 3 }: { hotelId: string; limit?: number }) {
  let data: HotelReviewsPage;
  try {
    data = await apiServer<HotelReviewsPage>(`/hotels/${hotelId}/reviews`, { query: { limit }, auth: false });
  } catch {
    return <p className="text-sm text-ink-500">Reviews could not be loaded right now.</p>;
  }
  return (
    <div className="rounded-xl border border-ink-100 bg-white p-5">
      <RatingSummary average={data.averageRating} count={data.ratingCount} />
      {data.reviews.items.length === 0 ? (
        <p className="mt-4 text-sm text-ink-500">No reviews yet. Guests can review the hotel after a completed stay.</p>
      ) : (
        <div className="mt-2">
          {data.reviews.items.map((r) => (
            <ReviewItem key={r.id} review={r} />
          ))}
        </div>
      )}
      {data.reviews.total > data.reviews.items.length && (
        <Link href={`/hotels/${hotelId}/reviews`} className="mt-3 inline-block font-semibold text-brand-700 hover:underline">
          Read all {data.reviews.total} reviews
        </Link>
      )}
    </div>
  );
}

export function RatingSummary({ average, count }: { average: number | null; count: number }) {
  if (average === null || count === 0) return <p className="font-semibold text-ink-900">Not rated yet</p>;
  return (
    <div className="flex items-center gap-4">
      <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-ink-900 font-display text-2xl font-bold text-white">
        {average.toFixed(1)}
      </span>
      <div>
        <p className="font-semibold text-ink-900">{RATING_WORDS[Math.round(average)]}</p>
        <p className="flex items-center gap-2 text-sm text-ink-500">
          <RatingStars rating={average} /> {count} review{count === 1 ? '' : 's'}
        </p>
      </div>
    </div>
  );
}
