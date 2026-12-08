'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Checkbox, Field, Input, Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf, type Profile } from '@/lib/api/types';
import { useUser } from '@/lib/auth/AuthProvider';

export function ProfileForm({ profile, currencies }: { profile: Profile; currencies: string[] }) {
  const router = useRouter();
  const toast = useToast();
  const { refresh } = useUser();
  const [form, setForm] = useState({
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: profile.phone ?? '',
    nationality: profile.nationality ?? '',
    dateOfBirth: profile.dateOfBirth ? String(profile.dateOfBirth).slice(0, 10) : '',
    currency: profile.preferences.currency,
    emailNotifications: profile.preferences.emailNotifications,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problems: Record<string, string> = {};
    if (!form.firstName.trim()) problems.firstName = 'Enter your first name';
    if (!form.lastName.trim()) problems.lastName = 'Enter your last name';
    if (form.phone && !/^\+?[0-9 ]{7,20}$/.test(form.phone)) problems.phone = 'Use only digits, spaces and an optional + (7 to 20 characters)';
    if (form.dateOfBirth && form.dateOfBirth > new Date().toISOString().slice(0, 10)) problems.dateOfBirth = 'The date of birth cannot be in the future';
    setErrors(problems);
    if (Object.keys(problems).length) return;

    setBusy(true);
    try {
      await apiClient('/users/me', {
        method: 'PATCH',
        json: {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          // Empty optional fields are left out (the backend keeps the old value)
          ...(form.phone.trim() && { phone: form.phone.trim() }),
          ...(form.nationality.trim() && { nationality: form.nationality.trim() }),
          ...(form.dateOfBirth && { dateOfBirth: form.dateOfBirth }),
          preferences: { currency: form.currency, emailNotifications: form.emailNotifications },
        },
      });
      toast.success('Profile saved');
      await refresh(); // the name in the header
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="font-semibold text-slate-900">Personal details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="First name" htmlFor="firstName" required error={errors.firstName}>
            <Input id="firstName" maxLength={50} value={form.firstName} onChange={set('firstName')} invalid={!!errors.firstName} />
          </Field>
          <Field label="Last name" htmlFor="lastName" required error={errors.lastName}>
            <Input id="lastName" maxLength={50} value={form.lastName} onChange={set('lastName')} invalid={!!errors.lastName} />
          </Field>
          <Field label="Phone" htmlFor="phone" hint="e.g. +20 100 123 4567" error={errors.phone}>
            <Input id="phone" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} invalid={!!errors.phone} />
          </Field>
          <Field label="Nationality" htmlFor="nationality">
            <Input id="nationality" maxLength={60} value={form.nationality} onChange={set('nationality')} />
          </Field>
          <Field label="Date of birth" htmlFor="dob" error={errors.dateOfBirth}>
            <Input id="dob" type="date" max={new Date().toISOString().slice(0, 10)} value={form.dateOfBirth} onChange={set('dateOfBirth')} />
          </Field>
        </div>
      </div>
      <div className="border-t border-slate-100 pt-5">
        <h2 className="font-semibold text-slate-900">Preferences</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Currency" htmlFor="currency" hint="Used to show itinerary budgets. Bookings are always paid in USD.">
            <Select id="currency" value={form.currency} onChange={set('currency')} options={currencies.map((c) => ({ value: c, label: c }))} />
          </Field>
          <div className="sm:pt-7">
            <Checkbox
              checked={form.emailNotifications}
              onChange={(e) => setForm((f) => ({ ...f, emailNotifications: e.target.checked }))}
              label="Email me about my bookings, refunds and account (notifications in the app always stay on)"
            />
          </div>
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit" loading={busy}>Save changes</Button>
      </div>
    </form>
  );
}
