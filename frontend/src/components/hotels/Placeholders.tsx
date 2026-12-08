/**
 * PLACEHOLDERS for teammates' components that are not on develop yet (Member 4).
 * Each one has the props the real component is expected to need. When the real one is merged,
 * replace the import where it is used (search for "PLACEHOLDER") and delete it from this file.
 *
 *   <HotelReviewsPlaceholder>  ->  Omar's <HotelReviews hotelId={…} />        (hotel page)
 *   <ReviewFormPlaceholder>    ->  Omar's <ReviewForm bookingId={…} />        (completed stay)
 *   <PoliciesStepPlaceholder>  ->  Youssef Samy's <PoliciesStep type="hotel" bookingId={…} />
 *   <PaymentStepPlaceholder>   ->  Youssef Samy's <PaymentStep type="hotel" bookingId={…} />
 */
import type { ReactNode } from 'react';
import { Money } from '@/components/ui/Money';
import { RatingBadge } from './Stars';

function Slot({ owner, component, id, children }: { owner: string; component: string; id?: string; children?: ReactNode }) {
  return (
    <div id={id} className="rounded-xl border border-dashed border-ink-200 bg-white p-5">
      <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">
        {component} · coming from {owner}
      </p>
      {children && <div className="mt-2 text-sm text-ink-700">{children}</div>}
    </div>
  );
}

/** PLACEHOLDER for Omar's <HotelReviews hotelId={…} /> (latest reviews, HTL-24) */
export function HotelReviewsPlaceholder({
  averageRating,
  reviewCount,
}: {
  hotelId: string;
  averageRating: number | null;
  reviewCount: number;
}) {
  return (
    <Slot owner="Omar" component="<HotelReviews>">
      <RatingBadge rating={averageRating} count={reviewCount} />
    </Slot>
  );
}

/** PLACEHOLDER for Omar's <ReviewForm bookingId={…} /> (one review per completed stay, HTL-23) */
export function ReviewFormPlaceholder({ bookingId }: { bookingId: string; hotelId: string }) {
  return (
    <Slot owner="Omar" component="<ReviewForm>" id={`review-${bookingId}`}>
      Your stay is completed, so you can rate the hotel here once the review form is added.
    </Slot>
  );
}

/** PLACEHOLDER for Youssef Samy's <PoliciesStep type="hotel" bookingId={…} /> (accept policies, PAY-02) */
export function PoliciesStepPlaceholder({ children }: { type: 'hotel'; bookingId: string; children?: ReactNode }) {
  return (
    <Slot owner="Youssef Samy" component="<PoliciesStep>">
      {children ?? 'Accept the hotel’s policies here before paying.'}
    </Slot>
  );
}

/** PLACEHOLDER for Youssef Samy's <PaymentStep type="hotel" bookingId={…} /> (Stripe payment, PAY-01) */
export function PaymentStepPlaceholder({ amount }: { type: 'hotel'; bookingId: string; amount: number; holdExpiresAt: string }) {
  return (
    <Slot owner="Youssef Samy" component="<PaymentStep>">
      Card payment of <Money amount={amount} className="font-semibold" /> with Stripe goes here. Once paid, the reservation is
      confirmed automatically.
    </Slot>
  );
}
