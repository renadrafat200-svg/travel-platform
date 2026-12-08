'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Money } from '@/components/ui/Money';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { HotelBooking, RefundPreview } from '@/lib/hotels';

/**
 * HTL-21: cancel a confirmed reservation as a whole, before the check-in date.
 * First shows the refund (GET …/refund-preview, the hotel's tiers on the full total),
 * then cancels (POST …/cancel). The rooms are released and the refund is created.
 */
export function CancelReservation({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [preview, setPreview] = useState<RefundPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const open = async () => {
    setLoading(true);
    try {
      setPreview(await apiClient<RefundPreview>(`/hotel-bookings/${bookingId}/refund-preview`));
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setLoading(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      const done = await apiClient<HotelBooking>(`/hotel-bookings/${bookingId}/cancel`, { method: 'POST', json: {} });
      toast.success(
        done.refundAmount && done.refundAmount > 0
          ? `Reservation cancelled. A refund of $${done.refundAmount.toFixed(2)} is on its way.`
          : 'Reservation cancelled.',
      );
      setPreview(null);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="danger" onClick={open} loading={loading}>
        Cancel reservation
      </Button>
      <ConfirmDialog
        open={preview !== null}
        danger
        loading={busy}
        title="Cancel this reservation?"
        confirmLabel="Cancel reservation"
        cancelLabel="Keep it"
        onCancel={() => setPreview(null)}
        onConfirm={cancel}
        message={
          preview && (
            <div className="space-y-3">
              <p>
                The whole reservation {preview.reference} is cancelled and the rooms are released. This cannot be undone.
              </p>
              <dl className="space-y-1 rounded-lg bg-ink-50 p-3">
                <div className="flex justify-between gap-3">
                  <dt>You paid</dt>
                  <dd><Money amount={preview.totalAmount} /></dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>
                    {preview.daysBeforeCheckIn} day{preview.daysBeforeCheckIn === 1 ? '' : 's'} before check-in
                  </dt>
                  <dd>{preview.refundPercent}% back</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-ink-100 pt-1 font-semibold text-ink-900">
                  <dt>Your refund</dt>
                  <dd><Money amount={preview.refundAmount} /></dd>
                </div>
              </dl>
              {preview.refundAmount === 0 && <p className="text-amber-800">Under the hotel’s policy you get nothing back if you cancel now.</p>}
            </div>
          )
        }
      />
    </>
  );
}
