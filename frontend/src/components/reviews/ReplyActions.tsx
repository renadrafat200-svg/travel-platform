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

/** Hotel moderator: write, edit or delete the public reply to a review */
export function ReplyActions({ review }: { review: Review }) {
  const router = useRouter();
  const toast = useToast();
  const [mode, setMode] = useState<'write' | 'delete' | null>(null);
  const [text, setText] = useState(review.reply?.text ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!text.trim()) return toast.error('The reply cannot be empty');
    setBusy(true);
    try {
      await apiClient(`/reviews/${review.id}/reply`, { method: review.reply ? 'PATCH' : 'POST', json: { text: text.trim() } });
      toast.success(review.reply ? 'Reply updated' : 'Reply published');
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
      await apiClient(`/reviews/${review.id}/reply`, { method: 'DELETE' });
      toast.info('Reply deleted');
      setMode(null);
      setText('');
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setMode('write')}>
        {review.reply ? 'Edit reply' : 'Reply'}
      </Button>
      {review.reply && (
        <Button size="sm" variant="ghost" onClick={() => setMode('delete')}>Delete reply</Button>
      )}
      <Modal
        open={mode === 'write'}
        onClose={() => !busy && setMode(null)}
        title={review.reply ? 'Edit your reply' : `Reply to ${review.author.name}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setMode(null)} disabled={busy}>Cancel</Button>
            <Button onClick={save} loading={busy}>{review.reply ? 'Save reply' : 'Publish reply'}</Button>
          </>
        }
      >
        {review.comment && <p className="mb-4 rounded-lg bg-ink-50 p-3 text-sm text-ink-700">“{review.comment}”</p>}
        <Field label="Your public reply" htmlFor={`reply-${review.id}`}>
          <Textarea id={`reply-${review.id}`} rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
      </Modal>
      <ConfirmDialog
        open={mode === 'delete'}
        danger
        title="Delete your reply?"
        message="The review stays; only your reply is removed."
        confirmLabel="Delete reply"
        loading={busy}
        onConfirm={remove}
        onCancel={() => setMode(null)}
      />
    </>
  );
}
