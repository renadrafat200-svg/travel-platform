import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { RatingSummary } from '@/components/reviews/HotelReviews';
import { ReviewItem } from '@/components/reviews/ReviewItem';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import type { HotelReviewsPage } from '@/lib/reviews';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };

async function load(id: string, page: number) {
  try {
    return await apiServer<HotelReviewsPage>(`/hotels/${id}/reviews`, { query: { page, limit: 10 }, auth: false });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const data = await load(id, 1);
  return {
    title: `Reviews of ${data.hotelName}`,
    description: data.averageRating
      ? `${data.hotelName} is rated ${data.averageRating.toFixed(1)} out of 5 by ${data.ratingCount} guests.`
      : `Guest reviews of ${data.hotelName}.`,
  };
}

/** HTL-24 (Member 5, Omar): every review of a hotel, newest first, paginated. Dynamic SSR. */
export default async function HotelReviewsPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await load(id, page);
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href={`/hotels/${id}`} className="text-sm font-medium text-brand-700 hover:underline">Back to {data.hotelName}</Link>
      <h1 className="mt-2 text-3xl font-bold text-ink-900">Reviews of {data.hotelName}</h1>
      <div className="mt-6 rounded-xl border border-ink-100 bg-white p-5">
        <RatingSummary average={data.averageRating} count={data.ratingCount} />
        {data.reviews.items.length === 0 ? (
          <EmptyState className="mt-4" title="No reviews yet" message="Guests can review the hotel after a completed stay." />
        ) : (
          <div className="mt-2">
            {data.reviews.items.map((r) => (
              <ReviewItem key={r.id} review={r} />
            ))}
          </div>
        )}
      </div>
      <Pagination page={data.reviews.page} totalPages={data.reviews.totalPages} pathname={`/hotels/${id}/reviews`} searchParams={sp} />
    </div>
  );
}
