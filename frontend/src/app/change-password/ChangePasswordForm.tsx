'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import Link from 'next/link';
import { PASSWORD_RULE, PasswordInput, passwordProblem } from '@/components/account/PasswordInput';
import { Field } from '@/components/ui/Field';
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
    const weak = passwordProblem(newPassword);
    if (weak) return setError(weak);
    if (newPassword === currentPassword) return setError('Choose a password different from the current one');
    if (newPassword !== confirm) return setError('The two new passwords are different');
    setBusy(true);
    setError(null);
    try {
      await apiClient('/auth/change-password', { method: 'PATCH', json: { currentPassword, newPassword } });
      setDone(true);
      setCurrent('');
      setNew('');
      setConfirm('');
      // Other devices are logged out; this one stays logged in. After a forced change, continue to the app.
      if (forced) window.location.href = '/account';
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
        <PasswordInput id="cur" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="New password" htmlFor="new" hint={PASSWORD_RULE} required>
        <PasswordInput id="new" autoComplete="new-password" minLength={8} required value={newPassword} onChange={(e) => setNew(e.target.value)} />
      </Field>
      <Field label="Repeat the new password" htmlFor="rep" required>
        <PasswordInput id="rep" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <Button type="submit" loading={busy} className="w-full">Change password</Button>
      {!forced && (
        <p className="text-center text-sm">
          <Link href="/account/profile" className="text-brand-700 hover:underline">Back to my profile</Link>
        </p>
      )}
    </form>
  );
}
