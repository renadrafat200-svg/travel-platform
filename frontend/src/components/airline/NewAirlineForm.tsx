'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { CountryPicker } from '@/components/pickers';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { ImageUpload } from '@/components/ui/ImageUpload';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { Airline } from '@/lib/flights';
import type { Country } from '@/lib/reference';

const IATA = /^[A-Z0-9]{2}$/;

/**
 * Admin: create an airline (POST /api/airlines). The IATA code cannot change later.
 * Baggage and refund rules start with the platform defaults; the airline's moderator edits them.
 * Next step for the admin: create its moderator (/admin/moderators/new).
 */
export function NewAirlineForm({ countries }: { countries: Country[] }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', iataCode: '', country: '', description: '', contactEmail: '', contactPhone: '', website: '' });
  const [logo, setLogo] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: k === 'iataCode' ? e.target.value.toUpperCase() : e.target.value }));

  /** show the message at the top of the form, where the user can see it */
  const fail = (message: string) => {
    setError(message);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (name.length < 2) return fail('The name needs at least 2 characters');
    if (!IATA.test(form.iataCode)) return fail('The IATA code is 2 letters or digits, e.g. MS');
    if (!form.country) return fail('Choose the country of the airline');
    if (form.website && !/^https?:\/\/\S+\.\S+/.test(form.website.trim())) return fail('The website must start with http:// or https://');

    // optional fields are only sent when filled in
    const body: Record<string, string> = { name, iataCode: form.iataCode, country: form.country };
    for (const k of ['description', 'contactEmail', 'contactPhone', 'website'] as const) {
      if (form[k].trim()) body[k] = form[k].trim();
    }

    setError(null);
    setBusy(true);
    let airline: Airline;
    try {
      airline = await apiClient<Airline>('/airlines', { method: 'POST', json: body });
    } catch (err) {
      fail(messageOf(err));
      setBusy(false);
      return;
    }
    if (logo) {
      try {
        const fd = new FormData();
        fd.append('logo', logo);
        await apiClient(`/airlines/${airline.id}/logo`, { method: 'POST', form: fd });
      } catch (err) {
        // the airline exists already; the logo can be added later from the airline's profile
        toast.error(`Airline created, but the logo was not uploaded: ${messageOf(err)}`);
      }
    }
    toast.success(`${airline.name} (${airline.iataCode}) created. Next, create its moderator.`);
    router.push(`/admin/providers?type=airline&search=${encodeURIComponent(airline.iataCode)}`);
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-6">
      {error && <Alert kind="error">{error}</Alert>}
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Airline name" htmlFor="na-name" required>
            <Input id="na-name" required minLength={2} maxLength={100} value={form.name} onChange={set('name')} placeholder="e.g. EgyptAir" />
          </Field>
          <Field label="IATA code" htmlFor="na-iata" required hint="2 letters or digits. It cannot be changed later.">
            <Input id="na-iata" required maxLength={2} value={form.iataCode} onChange={set('iataCode')} placeholder="MS" autoComplete="off" />
          </Field>
          <Field label="Country" htmlFor="na-country" required>
            <CountryPicker id="na-country" required value={form.country} onChange={(v) => setForm((f) => ({ ...f, country: v }))} options={countries} />
          </Field>
          <Field label="Website" htmlFor="na-web">
            <Input id="na-web" type="url" placeholder="https://" value={form.website} onChange={set('website')} />
          </Field>
          <Field label="Contact email" htmlFor="na-email">
            <Input id="na-email" type="email" value={form.contactEmail} onChange={set('contactEmail')} />
          </Field>
          <Field label="Contact phone" htmlFor="na-phone">
            <Input id="na-phone" type="tel" maxLength={30} value={form.contactPhone} onChange={set('contactPhone')} />
          </Field>
        </div>
        <Field label="About the airline" htmlFor="na-desc" className="mt-4" hint={`${form.description.length}/2000`}>
          <Textarea id="na-desc" rows={3} maxLength={2000} value={form.description} onChange={set('description')} />
        </Field>
        <div className="mt-4">
          <ImageUpload label="Logo (optional)" onChange={(files) => setLogo(files[0] ?? null)} />
        </div>
        <p className="mt-4 text-sm text-ink-500">
          The airline starts with the default rules: extra bags 50 EGP (up to 3 per passenger), and refunds of 100% from 7 days before departure, 50% from 2 days, then none.
          Its moderator can change them under Policies.
        </p>
      </Card>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => router.push('/admin/providers?type=airline')}>Cancel</Button>
        <Button type="submit" loading={busy}>Create airline</Button>
      </div>
    </form>
  );
}
