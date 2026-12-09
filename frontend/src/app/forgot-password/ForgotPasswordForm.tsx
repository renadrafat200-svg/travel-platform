'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await apiClient<{ message: string }>('/auth/forgot-password', { method: 'POST', json: { email }, noRedirect: true });
      setSent(r.message);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      {/* The backend answers the same whether the email exists or not, so nobody can test which emails are registered */}
      {sent ? (
        <>
          <Alert kind="success">{sent}</Alert>
          <p className="text-sm text-slate-600">The link works for 30 minutes. Check your spam folder too.</p>
          <Link href="/reset-password" className="block text-center text-sm font-medium text-brand-700 hover:underline">
            I have a reset code
          </Link>
        </>
      ) : (
        <>
          {error && <Alert kind="error">{error}</Alert>}
          <Field label="Email" htmlFor="email" required>
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Button type="submit" loading={busy} className="w-full">Send reset link</Button>
        </>
      )}
      <p className="text-center text-sm">
        <Link href="/login" className="text-brand-700 hover:underline">Back to log in</Link>
      </p>
    </form>
  );
}
