'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { AdminReport } from '@/components/admin/types';
import { Button } from '@/components/ui/Button';
import { Field, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';

type Action = 'dismiss' | 'hide' | 'delete';

const TEXT: Record<Action, { title: string; body: string; button: string }> = {
  dismiss: { title: 'Dismiss this report?', body: 'The content is fine and stays visible.', button: 'Dismiss' },
  hide: { title: 'Hide this content?', body: 'It stays in the database but nobody else can see it. The author is notified.', button: 'Hide content' },
  delete: { title: 'Delete this content?', body: 'It is removed for good. This cannot be undone. The author is notified.', button: 'Delete content' },
};

/** Resolve an open report: PATCH /admin/reports/:id { action, note }. Other open reports on the same content are closed too. */
export function ReportActions({ report }: { report: AdminReport }) {
  const router = useRouter();
  const toast = useToast();
  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (!action) return;
    setBusy(true);
    try {
      const r = await apiClient<{ message?: string }>(`/admin/reports/${report._id}`, {
        method: 'PATCH',
        json: { action, ...(note.trim() && { note: note.trim() }) },
      });
      toast.success(r.message ?? 'Report resolved');
      setAction(null);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const open = (a: Action) => {
    setNote('');
    setAction(a);
  };

  return (
    <div className="flex shrink-0 flex-wrap gap-2">
      <Button size="sm" variant="secondary" onClick={() => open('dismiss')}>Dismiss</Button>
      <Button size="sm" variant="secondary" onClick={() => open('hide')}>Hide</Button>
      <Button size="sm" variant="danger" onClick={() => open('delete')}>Delete</Button>
      <Modal
        open={action !== null}
        onClose={() => !busy && setAction(null)}
        title={action ? TEXT[action].title : ''}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAction(null)} disabled={busy}>Go back</Button>
            <Button variant={action === 'dismiss' ? 'primary' : 'danger'} loading={busy} onClick={run}>
              {action ? TEXT[action].button : ''}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">{action && TEXT[action].body}</p>
        <Field label="Note (optional)" htmlFor={`note-${report._id}`} className="mt-4">
          <Textarea id={`note-${report._id}`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Modal>
    </div>
  );
}
