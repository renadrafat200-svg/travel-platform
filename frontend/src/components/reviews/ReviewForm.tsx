'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Textarea } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { ApiError, messageOf, type Paginated } from '@/lib/api/types';
import type { Review } from '@/lib/reviews';
import { StarInput } from './StarInput';

/**
 * HTL-23 (Member 5, Omar): rate a completed stay, 1–5 stars + an optional comment.
 * Placed on Obay's reservation page: <ReviewForm bookingId={booking.id} />.
 * The backend allows one review per stay; if it already exists the form says so.
 */
export function ReviewForm({ bookingId }: { bookingId: string; hotelId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<'saved' | 'exists' | null>(null);

  // Already reviewed this stay? Then show that instead of an empty form
  useEffect(() => {
    apiClient<Paginated<Review>>('/reviews/mine', { query: { limit: 100 }, noRedirect: true })
      .then((r) => r.items.some((x) => x.bookingId === bookingId) && setDone('exists'))
      .catch(() => undefined);
  }, [bookingId]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rating) return setError('Choose from 1 to 5 stars');
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/hotel-bookings/${bookingId}/review`, {
        method: 'POST',
        json: { rating, ...(comment.trim() && { comment: comment.trim() }) },
      });
      toast.success('Thank you! Your review is published.');
      setDone('saved');
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setDone('exists');
      else setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Alert kind={done === 'saved' ? 'success' : 'info'}>
        {done === 'saved' ? 'Your review is published.' : 'You already reviewed this stay.'} You can edit it in{' '}
        <a href="/account/reviews" className="font-medium underline">My reviews</a>.
      </Alert>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-ink-100 bg-white p-5">
      <div>
        <h2 className="text-lg font-bold text-ink-900">How was your stay?</h2>
        <p className="text-sm text-ink-500">Your review appears on the hotel page with your first name.</p>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      <StarInput value={rating} onChange={setRating} name={`rating-${bookingId}`} />
      <Field label="Comment" htmlFor={`comment-${bookingId}`} hint="Optional, up to 1000 characters">
        <Textarea id={`comment-${bookingId}`} rows={4} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
      <Button type="submit" loading={busy}>Publish review</Button>
    </form>
  );
}
