'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Provider } from '@/components/admin/types';
import { Button } from '@/components/ui/Button';
import { Field, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';

export function ProviderActions({ type, provider }: { type: 'airline' | 'hotel'; provider: Provider }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const action = provider.isActive ? 'deactivate' : 'reactivate';

  const run = async () => {
    setBusy(true);
    try {
      const r = await apiClient<{ message: string }>(`/admin/providers/${type}/${provider.id}/${action}`, {
        method: 'PATCH',
        json: reason.trim() ? { reason: reason.trim() } : {},
      });
      toast.success(r.message);
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        className={provider.isActive ? 'text-red-700' : undefined}
        onClick={() => {
          setReason('');
          setOpen(true);
        }}
      >
        {provider.isActive ? 'Deactivate' : 'Reactivate'}
      </Button>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={`${provider.isActive ? 'Deactivate' : 'Reactivate'} ${provider.name}?`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Go back</Button>
            <Button variant={provider.isActive ? 'danger' : 'primary'} loading={busy} onClick={run}>
              {provider.isActive ? 'Deactivate' : 'Reactivate'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          {provider.isActive
            ? `The ${type} will be hidden from search and cannot be booked. Its moderators are notified.`
            : `The ${type} will appear in search again and can be booked.`}
        </p>
        <Field label="Reason (optional)" htmlFor={`pr-${provider.id}`} className="mt-4">
          <Textarea id={`pr-${provider.id}`} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </Modal>
    </>
  );
}
