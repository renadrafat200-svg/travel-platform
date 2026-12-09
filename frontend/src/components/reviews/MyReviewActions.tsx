'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Textarea } from '@/components/ui/Field';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { Review } from '@/lib/reviews';
import { StarInput } from './StarInput';

/** Edit (rating and text) or delete one of my reviews */
export function MyReviewActions({ review }: { review: Review }) {
  const router = useRouter();
  const toast = useToast();
  const [mode, setMode] = useState<'edit' | 'delete' | null>(null);
  const [rating, setRating] = useState(review.rating);
  const [comment, setComment] = useState(review.comment ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      // An empty comment removes the text and keeps only the rating
      await apiClient(`/reviews/${review.id}`, { method: 'PATCH', json: { rating, comment: comment.trim() } });
      toast.success('Review updated');
      setMode(null);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await apiClient(`/reviews/${review.id}`, { method: 'DELETE' });
      toast.info('Review deleted');
      setMode(null);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button suppressHydrationWarning type="button" onClick={() => setMode('edit')} className="text-xs font-medium text-ink-700 hover:text-brand-700">
        Edit
      </button>
      <button suppressHydrationWarning type="button" onClick={() => setMode('delete')} className="text-xs font-medium text-ink-700 hover:text-red-700">
        Delete
      </button>
      <Modal
        open={mode === 'edit'}
        onClose={() => !busy && setMode(null)}
        title="Edit your review"
        footer={
          <>
            <Button variant="secondary" onClick={() => setMode(null)} disabled={busy}>Cancel</Button>
            <Button onClick={save} loading={busy}>Save changes</Button>
          </>
        }
      >
        <StarInput value={rating} onChange={setRating} name={`edit-${review.id}`} />
        <Field label="Comment" htmlFor={`edit-c-${review.id}`} hint="Leave empty to keep only the rating" className="mt-4">
          <Textarea id={`edit-c-${review.id}`} rows={4} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
      </Modal>
      <ConfirmDialog
        open={mode === 'delete'}
        danger
        title="Delete this review?"
        message="It disappears from the hotel page and the hotel's rating is recalculated. This cannot be undone."
        confirmLabel="Delete review"
        loading={busy}
        onConfirm={remove}
        onCancel={() => setMode(null)}
      />
    </>
  );
}
