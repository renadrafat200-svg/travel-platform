'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';

export function ChangePasswordForm({ forced }: { forced: boolean }) {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirm) return setError('The two new passwords are different');
    setBusy(true);
    setError(null);
    try {
      await apiClient('/auth/change-password', { method: 'PATCH', json: { currentPassword, newPassword } });
      setDone(true);
      if (forced) window.location.href = '/';
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      {error && <Alert kind="error">{error}</Alert>}
      {done && <Alert kind="success">Password changed. Your other devices were logged out.</Alert>}
      <Field label={forced ? 'Temporary password' : 'Current password'} htmlFor="cur" required>
        <Input id="cur" type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="New password" htmlFor="new" hint="At least 8 characters, with a letter and a digit" required>
        <Input id="new" type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={(e) => setNew(e.target.value)} />
      </Field>
      <Field label="Repeat the new password" htmlFor="rep" required>
        <Input id="rep" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <Button type="submit" loading={busy} className="w-full">Change password</Button>
    </form>
  );
}
