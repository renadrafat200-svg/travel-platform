'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { HoldCountdown } from '@/components/ui/HoldCountdown';
import { checkoutHref } from '@/lib/flight-bookings';

/** An unpaid booking whose seats are still held: timer plus the next step (passengers or payment) */
export function PendingHold({
  bookingId,
  expiresAt,
  detailsComplete,
  hideAction,
}: {
  bookingId: string;
  expiresAt: string;
  detailsComplete: boolean;
  /** On the checkout page itself the button is not needed */
  hideAction?: boolean;
}) {
  const router = useRouter();
  const onExpire = useCallback(() => router.refresh(), [router]);
  return (
    <div className="mb-5 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-medium text-amber-900">Not paid yet: your seats are held for a few more minutes.</p>
        <div className="mt-2">
          <HoldCountdown expiresAt={expiresAt} onExpire={onExpire} />
        </div>
      </div>
      {hideAction ? null : detailsComplete ? (
        <ButtonLink href={checkoutHref(bookingId)}>Continue to payment</ButtonLink>
      ) : (
        <ButtonLink href={`/flights/book/${bookingId}`}>Add passengers</ButtonLink>
      )}
    </div>
  );
}
