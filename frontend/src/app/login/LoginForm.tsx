'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { PasswordInput } from '@/components/account/PasswordInput';
import { Field, Input } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf, type Profile } from '@/lib/api/types';
import { ROLE_HOME } from '@/lib/auth/roles';

export function LoginForm() {
  const params = useSearchParams();
  const raw = params.get('next') ?? '';
  const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { user } = await apiClient<{ user: Profile }>('/auth/login', { method: 'POST', json: { email, password }, noRedirect: true });
      // Full page load so the header, middleware and server pages all see the new cookies
      window.location.href = user.mustChangePassword ? '/change-password' : next || ROLE_HOME[user.role];
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      {params.get('expired') && <Alert kind="info">Your session ended. Please log in again.</Alert>}
      {params.get('reset') && <Alert kind="success">Your password was changed. Log in with the new password.</Alert>}
      {params.get('deleted') && <Alert kind="info">Your account was deleted.</Alert>}
      {error && <Alert kind="error">{error}</Alert>}
      <Field label="Email" htmlFor="email" required>
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Password" htmlFor="password" required>
        <PasswordInput id="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Button type="submit" loading={busy} className="w-full">Log in</Button>
      <p className="text-center text-sm text-slate-600">
        No account yet? <Link href="/register" className="font-medium text-brand-700 hover:underline">Sign up</Link>
        {' · '}
        <Link href="/forgot-password" className="font-medium text-brand-700 hover:underline">Forgot password?</Link>
      </p>
    </form>
  );
}
