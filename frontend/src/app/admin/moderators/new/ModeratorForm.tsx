'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PASSWORD_RULE, PasswordInput, passwordProblem } from '@/components/account/PasswordInput';
import type { Provider } from '@/components/admin/types';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';

export function ModeratorForm({ airlines, hotels }: { airlines: Provider[]; hotels: Provider[] }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', providerType: 'airline', providerId: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value, ...(k === 'providerType' && { providerId: '' }) }));

  const providers = form.providerType === 'airline' ? airlines : hotels;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const weak = passwordProblem(form.password);
    if (weak) return setError(weak);
    if (!form.providerId) return setError(`Choose the ${form.providerType} this moderator manages`);
    setBusy(true);
    setError(null);
    try {
      await apiClient('/admin/moderators', {
        method: 'POST',
        json: { ...form, firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim() },
      });
      toast.success(`Moderator ${form.email.trim()} created`);
      router.push(`/admin/accounts?role=${form.providerType}_moderator`);
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      {error && <Alert kind="error">{error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Manages" htmlFor="ptype" required>
          <Select
            id="ptype"
            value={form.providerType}
            onChange={set('providerType')}
            options={[
              { value: 'airline', label: 'An airline' },
              { value: 'hotel', label: 'A hotel' },
            ]}
          />
        </Field>
        <Field
          label={form.providerType === 'airline' ? 'Airline' : 'Hotel'}
          htmlFor="pid"
          required
          hint={
            <Link href={form.providerType === 'airline' ? '/admin/airlines/new' : '/admin/hotels/new'} className="text-brand-700 hover:underline">
              Not in the list? Create the {form.providerType} first
            </Link>
          }
        >
          <Select
            id="pid"
            required
            value={form.providerId}
            onChange={set('providerId')}
            placeholder={providers.length ? `Choose a ${form.providerType}` : `No ${form.providerType}s yet`}
            options={providers.map((p) => ({
              value: p.id,
              label: `${p.name}${p.iataCode ? ` (${p.iataCode})` : ''}${p.city ? `, ${p.city}` : ''}${p.isActive ? '' : ' – deactivated'}`,
            }))}
          />
        </Field>
        <Field label="First name" htmlFor="fn" required>
          <Input id="fn" required maxLength={50} value={form.firstName} onChange={set('firstName')} />
        </Field>
        <Field label="Last name" htmlFor="ln" required>
          <Input id="ln" required maxLength={50} value={form.lastName} onChange={set('lastName')} />
        </Field>
        <Field label="Email" htmlFor="em" required>
          <Input id="em" type="email" required autoComplete="off" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="First password" htmlFor="pw" required hint={PASSWORD_RULE}>
          <PasswordInput id="pw" required autoComplete="new-password" value={form.password} onChange={set('password')} />
        </Field>
      </div>
      <div className="flex justify-end">
        <Button type="submit" loading={busy}>Create moderator</Button>
      </div>
    </form>
  );
}
