'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PASSWORD_RULE, PasswordInput, passwordProblem } from '@/components/account/PasswordInput';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';

export function ResetPasswordForm() {
  const fromLink = useSearchParams().get('token') ?? '';
  const [token, setToken] = useState(fromLink);
  const [newPassword, setNew] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const weak = passwordProblem(newPassword);
    if (weak) return setError(weak);
    if (newPassword !== confirm) return setError('The two passwords are different');
    setBusy(true);
    setError(null);
    try {
      await apiClient('/auth/reset-password', { method: 'POST', json: { token: token.trim(), newPassword }, noRedirect: true });
      window.location.href = '/login?reset=1';
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      {error && <Alert kind="error">{error}</Alert>}
      {!fromLink && (
        <Field label="Reset code from the email" htmlFor="token" required>
          <Input id="token" required autoComplete="one-time-code" value={token} onChange={(e) => setToken(e.target.value)} />
        </Field>
      )}
      <Field label="New password" htmlFor="new" hint={PASSWORD_RULE} required>
        <PasswordInput id="new" autoComplete="new-password" required value={newPassword} onChange={(e) => setNew(e.target.value)} />
      </Field>
      <Field label="Repeat the new password" htmlFor="rep" required>
        <PasswordInput id="rep" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <Button type="submit" loading={busy} className="w-full">Save new password</Button>
      <p className="text-center text-sm text-slate-600">
        Link expired? <Link href="/forgot-password" className="font-medium text-brand-700 hover:underline">Ask for a new one</Link>
      </p>
    </form>
  );
}
