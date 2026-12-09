'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { DatePicker, todayIso } from '@/components/ui/DatePicker';
import { Field, Input } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { LIMITS, type Itinerary } from '@/lib/itineraries';
import { CountriesField } from './CountriesField';

/** ITN-01: title, one or more countries and a start date; then straight to the editor */
export function NewItineraryForm() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [countries, setCountries] = useState<string[]>([]);
  const [startDate, setStartDate] = useState('');
  const [errors, setErrors] = useState<{ title?: string; countries?: string; startDate?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: typeof errors = {};
    if (!title.trim()) found.title = 'Give your trip a title';
    if (countries.length === 0) found.countries = 'Pick at least one country';
    if (!startDate) found.startDate = 'Choose the date of day 1';
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    setError(null);
    try {
      const created = await apiClient<Itinerary>('/itineraries', {
        method: 'POST',
        json: { title: title.trim(), countries, startDate },
      });
      router.push(`/account/itineraries/${created.id}/edit`);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="max-w-xl space-y-5 rounded-xl border border-ink-100 bg-white p-5 shadow-[0_1px_2px_rgb(16_24_56/0.04)]">
      {error && <Alert kind="error">{error}</Alert>}
      <Field label="Title" htmlFor="itn-title" required error={errors.title} hint={`Up to ${LIMITS.title} characters`}>
        <Input
          id="itn-title"
          value={title}
          maxLength={LIMITS.title}
          placeholder="Two weeks in Egypt"
          invalid={!!errors.title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>
      <Field label="Countries" htmlFor="itn-countries" required error={errors.countries} hint="Add every country you will visit">
        <CountriesField id="itn-countries" value={countries} onChange={setCountries} invalid={!!errors.countries} />
      </Field>
      <Field label="Start date" htmlFor="itn-start" required error={errors.startDate} hint="The date of day 1. The other days follow it.">
        <DatePicker id="itn-start" value={startDate} min={todayIso()} onChange={setStartDate} invalid={!!errors.startDate} />
      </Field>
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" loading={busy}>Create and add days</Button>
        <ButtonLink href="/account/itineraries" variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}
