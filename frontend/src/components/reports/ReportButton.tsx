'use client';

import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { ApiError, messageOf } from '@/lib/api/types';
import { useUser } from '@/lib/auth/AuthProvider';
import { cn } from '@/lib/cn';

export type ReportTargetType = 'post' | 'comment' | 'review' | 'itinerary';

const REASONS = [
  { value: 'spam', label: 'Spam or advertising' },
  { value: 'offensive', label: 'Offensive or hateful' },
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'false_information', label: 'False information' },
  { value: 'other', label: 'Something else' },
] as const;

const NAMES: Record<ReportTargetType, string> = { post: 'post', comment: 'comment', review: 'review', itinerary: 'itinerary' };

/**
 * GEN-09: "Report" link + dialog (Member 1, Judy). Place it on content other people wrote:
 *   <ReportButton type="post" id={post.id} />          Member 5 (posts, comments, reviews)
 *   <ReportButton type="itinerary" id={itinerary.id} /> Member 7 (public itineraries)
 * Guests are sent to log in first. Hide it on the user's own content.
 */
export function ReportButton({ type, id, className }: { type: ReportTargetType; id: string; className?: string }) {
  const { user } = useUser();
  const pathname = usePathname();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    if (!user) {
      window.location.href = `/login?next=${encodeURIComponent(pathname)}`;
      return;
    }
    setReason('');
    setDetails('');
    setError(null);
    setOpen(true);
  };

  const send = async () => {
    if (!reason) return setError('Choose a reason');
    if (reason === 'other' && !details.trim()) return setError('Tell us what is wrong');
    setBusy(true);
    setError(null);
    try {
      const r = await apiClient<{ message: string }>('/reports', {
        method: 'POST',
        json: { targetType: type, targetId: id, reason, ...(details.trim() && { details: details.trim() }) },
      });
      setOpen(false);
      toast.success(r.message);
    } catch (err) {
      // 409: this user already has an open report on it
      if (err instanceof ApiError && err.status === 409) {
        setOpen(false);
        toast.info(err.message);
      } else setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button suppressHydrationWarning
        type="button"
        onClick={start}
        className={cn('inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-700', className)}
      >
        <span aria-hidden>⚑</span> Report
      </button>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={`Report this ${NAMES[type]}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="danger" onClick={send} loading={busy}>Send report</Button>
          </>
        }
      >
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm text-slate-600">Why are you reporting it? An administrator will review it.</legend>
          {REASONS.map((r) => (
            <label key={r.value} className="flex items-center gap-2 text-sm text-slate-800">
              <input suppressHydrationWarning type="radio" name="report-reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="accent-brand-600" />
              {r.label}
            </label>
          ))}
        </fieldset>
        <Field label="Details" htmlFor="report-details" hint="Optional, up to 1000 characters" className="mt-4">
          <Textarea id="report-details" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
        </Field>
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      </Modal>
    </>
  );
}
