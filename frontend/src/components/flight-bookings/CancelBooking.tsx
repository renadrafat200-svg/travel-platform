'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Money } from '@/components/ui/Money';
import { Spinner } from '@/components/ui/Spinner';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { CancelPreview } from '@/lib/flight-bookings';

/**
 * FLT-26: cancel a booking. First asks GET /cancel-preview so the user sees the refund
 * (tier by days before departure) before confirming with POST /cancel.
 */
export function CancelBooking({ bookingId, pending }: { bookingId: string; pending: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<CancelPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setOpen(true);
    setPreview(null);
    setError(null);
    setLoading(true);
    try {
      setPreview(await apiClient<CancelPreview>(`/flight-bookings/${bookingId}/cancel-preview`));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/flight-bookings/${bookingId}/cancel`, {
        method: 'POST',
        json: reason.trim() ? { reason: reason.trim() } : {},
      });
      toast.success(pending ? 'Hold released.' : 'Booking cancelled. Any refund is on its way.');
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const label = pending ? 'Release hold' : 'Cancel booking';

  return (
    <>
      <Button variant="danger" onClick={start} className="w-full justify-center">
        {label}
      </Button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title={`${label}?`}>
        {loading && (
          <div className="flex items-center gap-2 py-4 text-sm text-ink-500">
            <Spinner size="sm" /> Working out your refund…
          </div>
        )}
        {preview && !preview.cancellable && <Alert kind="warning">{preview.reason ?? 'This booking can no longer be cancelled.'}</Alert>}
        {preview && preview.cancellable && (
          <div className="space-y-4">
            {preview.paid ? (
              <dl className="space-y-1 rounded-lg bg-ink-50 p-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-500">You paid</dt>
                  <dd>
                    <Money amount={preview.totalAmount} />
                  </dd>
                </div>
                {preview.hoursBeforeDeparture !== null && (
                  <div className="flex justify-between">
                    <dt className="text-ink-500">Time before departure</dt>
                    <dd>{formatLead(preview.hoursBeforeDeparture)}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-ink-200 pt-2 text-base font-semibold text-ink-900">
                  <dt>Refund ({preview.refundPercent}%)</dt>
                  <dd>
                    <Money amount={preview.refundAmount} />
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-ink-600">This booking is not paid yet, so nothing is charged. The held seats go back on sale.</p>
            )}
            {preview.paid && preview.refundAmount === 0 && (
              <Alert kind="warning">Under the airline’s policy you get no refund if you cancel now.</Alert>
            )}
            <Field label="Reason (optional)" htmlFor="cancel-reason">
              <Textarea id="cancel-reason" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <p className="text-sm font-medium text-red-700">This cannot be undone.</p>
          </div>
        )}
        {error && (
          <div className="mt-3">
            <Alert kind="error">{error}</Alert>
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
            Go back
          </Button>
          {preview?.cancellable && (
            <Button variant="danger" loading={busy} onClick={confirm}>
              {pending ? 'Release seats' : `Cancel${preview.paid ? ` and refund ${preview.refundPercent}%` : ''}`}
            </Button>
          )}
        </div>
      </Modal>
    </>
  );
}

function formatLead(hours: number): string {
  if (hours < 24) return `${Math.max(0, Math.floor(hours))} hours`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'}`;
}
