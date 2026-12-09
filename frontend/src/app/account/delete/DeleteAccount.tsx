'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { ApiError, messageOf } from '@/lib/api/types';

export function DeleteAccount({ email }: { email: string }) {
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiClient('/users/me', { method: 'DELETE' });
      window.location.href = '/login?deleted=1';
    } catch (err) {
      setOpen(false);
      setBusy(false);
      // 409: upcoming confirmed bookings
      setError(err instanceof ApiError && err.status === 409 ? `${err.message}. Cancel them first, then try again.` : messageOf(err));
    }
  };

  return (
    <div className="space-y-3">
      {error && <Alert kind="error">{error}</Alert>}
      <Field label={`Type your email (${email}) to confirm`} htmlFor="confirm-email">
        <Input id="confirm-email" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </Field>
      <Button variant="danger" disabled={typed.trim().toLowerCase() !== email.toLowerCase()} onClick={() => setOpen(true)}>
        Delete my account
      </Button>
      <ConfirmDialog
        open={open}
        danger
        title="Delete your account?"
        message="This cannot be undone. You will be logged out immediately."
        confirmLabel="Delete account"
        loading={busy}
        onConfirm={remove}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}
