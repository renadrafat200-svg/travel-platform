'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { ImageUpload } from '@/components/ui/ImageUpload';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { Airline, Country } from '@/lib/flights';

/** FLT-01: the airline's public profile. The IATA code is fixed (only an admin sets it). */
export function AirlineProfileForm({ airline, countries }: { airline: Airline; countries: Country[] }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState({
    name: airline.name,
    country: airline.country,
    description: airline.description ?? '',
    contactEmail: airline.contactEmail ?? '',
    contactPhone: airline.contactPhone ?? '',
    website: airline.website ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return setError('The name needs at least 2 characters');
    if (form.website && !/^https?:\/\/\S+\.\S+/.test(form.website)) return setError('The website must start with http:// or https://');
    // Only send what changed; an emptied optional field is not sent (the backend keeps optional fields as they are)
    const changes: Record<string, string> = {};
    for (const [k, v] of Object.entries(form)) {
      const before = (airline[k as keyof Airline] as string | undefined) ?? '';
      if (v.trim() !== before && v.trim() !== '') changes[k] = v.trim();
    }
    if (Object.keys(changes).length === 0) return toast.info('Nothing changed');
    setError(null);
    setBusy(true);
    try {
      await apiClient(`/airlines/${airline.id}`, { method: 'PATCH', json: changes });
      toast.success('Airline profile saved');
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <Card>
        <div className="space-y-4">
          {error && <Alert kind="error">{error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Airline name" htmlFor="ap-name" required>
              <Input id="ap-name" required minLength={2} maxLength={100} value={form.name} onChange={set('name')} />
            </Field>
            <Field label="IATA code" htmlFor="ap-iata" hint="Set by the administrator; it cannot change">
              <Input id="ap-iata" value={airline.iataCode} disabled />
            </Field>
            <Field label="Country" htmlFor="ap-country" required>
              <Select
                id="ap-country"
                value={form.country}
                onChange={set('country')}
                options={countries.map((c) => ({ value: c.code, label: `${c.name} (${c.code})` }))}
              />
            </Field>
            <Field label="Website" htmlFor="ap-web">
              <Input id="ap-web" type="url" placeholder="https://" value={form.website} onChange={set('website')} />
            </Field>
            <Field label="Contact email" htmlFor="ap-email">
              <Input id="ap-email" type="email" value={form.contactEmail} onChange={set('contactEmail')} />
            </Field>
            <Field label="Contact phone" htmlFor="ap-phone">
              <Input id="ap-phone" type="tel" maxLength={30} value={form.contactPhone} onChange={set('contactPhone')} />
            </Field>
          </div>
          <Field label="About the airline" htmlFor="ap-desc" hint={`${form.description.length}/2000`}>
            <Textarea id="ap-desc" rows={4} maxLength={2000} value={form.description} onChange={set('description')} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" loading={busy}>Save profile</Button>
          </div>
        </div>
      </Card>
    </form>
  );
}

/** FLT-01 / GEN-08: one logo per airline, JPG or PNG up to 5 MB. A new upload replaces the old one. */
export function AirlineLogo({ airline }: { airline: Airline }) {
  const router = useRouter();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [resetKey, setResetKey] = useState(0);

  const upload = async () => {
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      const form = new FormData();
      form.append('logo', file);
      await apiClient(`/airlines/${airline.id}/logo`, { method: 'POST', form });
      toast.success('Logo uploaded');
      setFile(null);
      setResetKey((k) => k + 1);
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await apiClient(`/airlines/${airline.id}/logo`, { method: 'DELETE' });
      toast.success('Logo removed');
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="mb-3 font-semibold text-slate-900">Logo</h2>
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
          {airline.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={airline.logoUrl} alt={`${airline.name} logo`} className="max-h-20 max-w-20 object-contain" />
          ) : (
            <span className="text-lg font-bold text-slate-400">{airline.iataCode}</span>
          )}
        </div>
        <div className="space-y-3">
          <ImageUpload
            key={resetKey}
            label={airline.logoUrl ? 'Replace the logo' : 'Upload a logo'}
            onChange={(files) => setFile(files[0] ?? null)}
            error={error}
          />
          <div className="flex gap-2">
            <Button size="sm" disabled={!file} loading={busy && !!file} onClick={upload}>Upload</Button>
            {airline.logoUrl && (
              <Button size="sm" variant="secondary" disabled={busy} onClick={remove}>Remove logo</Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
