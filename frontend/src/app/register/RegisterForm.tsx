'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { PASSWORD_RULE, PasswordInput, passwordProblem } from '@/components/account/PasswordInput';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox, Field, Input } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';

export function RegisterForm() {
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', confirm: '' });
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problems: Record<string, string> = {};
    if (!form.firstName.trim()) problems.firstName = 'Enter your first name';
    if (!form.lastName.trim()) problems.lastName = 'Enter your last name';
    const pw = passwordProblem(form.password);
    if (pw) problems.password = pw;
    if (form.confirm !== form.password) problems.confirm = 'The two passwords are different';
    if (!acceptTerms) problems.terms = 'You must accept the terms and privacy policy';
    setErrors(problems);
    if (Object.keys(problems).length) return;

    setBusy(true);
    setError(null);
    try {
      await apiClient('/auth/register', {
        method: 'POST',
        noRedirect: true,
        json: {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          password: form.password,
          acceptTerms,
        },
      });
      setDone(form.email.trim());
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <Alert kind="success">Your account was created.</Alert>
        <p className="text-sm text-slate-700">
          We sent a confirmation link to <strong>{done}</strong>. Open it to confirm your email address. You can already log in now.
        </p>
        <ButtonLink href="/login" className="w-full">Log in</ButtonLink>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      {error && <Alert kind="error">{error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" htmlFor="firstName" required error={errors.firstName}>
          <Input id="firstName" autoComplete="given-name" maxLength={50} value={form.firstName} onChange={set('firstName')} invalid={!!errors.firstName} />
        </Field>
        <Field label="Last name" htmlFor="lastName" required error={errors.lastName}>
          <Input id="lastName" autoComplete="family-name" maxLength={50} value={form.lastName} onChange={set('lastName')} invalid={!!errors.lastName} />
        </Field>
      </div>
      <Field label="Email" htmlFor="email" required>
        <Input id="email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
      </Field>
      <Field label="Password" htmlFor="password" required hint={PASSWORD_RULE} error={errors.password}>
        <PasswordInput id="password" autoComplete="new-password" value={form.password} onChange={set('password')} invalid={!!errors.password} />
      </Field>
      <Field label="Repeat the password" htmlFor="confirm" required error={errors.confirm}>
        <PasswordInput id="confirm" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} invalid={!!errors.confirm} />
      </Field>
      <div>
        <Checkbox
          checked={acceptTerms}
          onChange={(e) => setAcceptTerms(e.target.checked)}
          label={
            <>
              I accept the{' '}
              <Link href="/terms" target="_blank" className="font-medium text-brand-700 underline">terms of use</Link> and the{' '}
              <Link href="/privacy" target="_blank" className="font-medium text-brand-700 underline">privacy policy</Link>
            </>
          }
        />
        {errors.terms && <p className="mt-1 text-sm text-red-600">{errors.terms}</p>}
      </div>
      <Button type="submit" loading={busy} className="w-full">Create account</Button>
      <p className="text-center text-sm text-slate-600">
        Already have an account? <Link href="/login" className="font-medium text-brand-700 hover:underline">Log in</Link>
      </p>
    </form>
  );
}
