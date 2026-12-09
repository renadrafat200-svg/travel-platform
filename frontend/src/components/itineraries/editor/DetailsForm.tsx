'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { DatePicker } from '@/components/ui/DatePicker';
import { Field, Input } from '@/components/ui/Field';
import { LIMITS } from '@/lib/itineraries';
import { CountriesField } from '../CountriesField';
import { useEditor } from './EditorContext';

/** ITN-01: title, countries and start date. Changing the start date moves every day. */
export function DetailsForm() {
  const { itinerary, save } = useEditor();
  const [title, setTitle] = useState(itinerary.title);
  const [countries, setCountries] = useState(itinerary.countries);
  const [startDate, setStartDate] = useState(itinerary.startDate);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const changed =
    title.trim() !== itinerary.title ||
    startDate !== itinerary.startDate ||
    countries.length !== itinerary.countries.length ||
    countries.some((c, i) => c !== itinerary.countries[i]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Give your trip a title');
    if (countries.length === 0) return setError('Pick at least one country');
    if (!startDate) return setError('Choose the date of day 1');
    setError(null);
    const json: Record<string, unknown> = {};
    if (title.trim() !== itinerary.title) json.title = title.trim();
    if (startDate !== itinerary.startDate) json.startDate = startDate;
    if (countries.join() !== itinerary.countries.join()) json.countries = countries;
    setBusy(true);
    await save(`/itineraries/${itinerary.id}`, { method: 'PATCH', json }, 'Trip details saved');
    setBusy(false);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Title" htmlFor="ed-title" required>
          <Input id="ed-title" value={title} maxLength={LIMITS.title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Start date" htmlFor="ed-start" required hint="Changing it moves the date of every day">
          <DatePicker id="ed-start" value={startDate} onChange={setStartDate} />
        </Field>
      </div>
      <Field label="Countries" htmlFor="ed-countries" required>
        <CountriesField id="ed-countries" value={countries} onChange={setCountries} />
      </Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Button type="submit" loading={busy} disabled={!changed}>Save details</Button>
    </form>
  );
}
