'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';

/** ACC-02 (bonus): send the confirmation link again (the backend allows one per minute) */
export function ResendVerification() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={busy}
      disabled={sent}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await apiClient<{ message: string }>('/auth/resend-verification', { method: 'POST' });
          toast.success(r.message);
          setSent(true);
        } catch (err) {
          toast.error(messageOf(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      {sent ? 'Email sent' : 'Resend confirmation email'}
    </Button>
  );
}
