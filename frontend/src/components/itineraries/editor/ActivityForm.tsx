'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AttractionPicker, CurrencyPicker } from '@/components/pickers';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { LIMITS, parseAmount, type Activity } from '@/lib/itineraries';
import type { Attraction } from '@/lib/reference';
import { useEditor } from './EditorContext';

/** The attractions of a city, loaded once per city (for the "ideas" picker) */
const attractionCache = new Map<string, Promise<Attraction[]>>();
function useAttractions(city: string): Attraction[] | undefined {
  const [state, setState] = useState<{ city: string; list: Attraction[] } | null>(null);
  useEffect(() => {
    let live = true;
    let p = attractionCache.get(city);
    if (!p) {
      p = fetch(`/api/attractions?city=${encodeURIComponent(city)}`)
        .then((r) => (r.ok ? (r.json() as Promise<Attraction[]>) : []))
        .catch(() => [] as Attraction[]);
      attractionCache.set(city, p);
    }
    void p.then((list) => live && setState({ city, list }));
    return () => {
      live = false;
    };
  }, [city]);
  return state?.city === city ? state.list : undefined;
}

/**
 * ITN-10: add an activity to a day, or edit one: name, time, cost + currency and description.
 * "Ideas" lists the attractions of the day's city (Malak's AttractionPicker); picking one fills the name.
 */
export function ActivityForm({
  dayId,
  city,
  cityName,
  activity,
  onDone,
}: {
  dayId: string;
  city: string;
  cityName: string;
  /** Edit this activity; without it the form adds a new one */
  activity?: Activity;
  onDone: () => void;
}) {
  const { itinerary, save, defaultCurrency } = useEditor();
  const attractions = useAttractions(city);
  const [idea, setIdea] = useState('');
  const [name, setName] = useState(activity?.name ?? '');
  const [time, setTime] = useState(activity?.time ?? '');
  const [cost, setCost] = useState(activity?.cost !== null && activity?.cost !== undefined ? String(activity.cost) : '');
  const [currency, setCurrency] = useState(activity?.currency ?? defaultCurrency);
  const [description, setDescription] = useState(activity?.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Give the activity a name');
    const parsed = parseAmount(cost);
    if (parsed.error) return setError(parsed.error);
    if (parsed.amount !== null && !currency) return setError('Choose the currency of the cost');
    setError(null);
    setBusy(true);
    const ok = activity
      ? await save(
          `/activities/${activity.id}`,
          {
            method: 'PATCH',
            json: {
              name: name.trim(),
              description: description.trim(),
              time: time || null,
              cost: parsed.amount,
              ...(parsed.amount !== null && { currency }),
            },
          },
          'Activity saved',
        )
      : await save(
          `/itineraries/${itinerary.id}/days/${dayId}/activities`,
          {
            method: 'POST',
            json: {
              name: name.trim(),
              ...(description.trim() && { description: description.trim() }),
              ...(time && { time }),
              ...(parsed.amount !== null && { cost: parsed.amount, currency }),
            },
          },
          'Activity added',
        );
    setBusy(false);
    if (ok) onDone();
  };

  const formId = activity ? `act-${activity.id}` : `act-new-${dayId}`;

  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-lg border border-ink-100 bg-ink-50/50 p-3 sm:p-4">
      {!activity && (
        <Field label={`Ideas in ${cityName}`} htmlFor={`${formId}-idea`} hint="Pick an attraction to use its name, or type your own below">
          <AttractionPicker
            id={`${formId}-idea`}
            city={city}
            options={attractions}
            value={idea}
            onChange={(id) => {
              setIdea(id);
              const found = attractions?.find((a) => a.id === id);
              if (found) setName(found.name.slice(0, LIMITS.activityName));
            }}
          />
        </Field>
      )}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
        <Field label="Activity" htmlFor={`${formId}-name`} required>
          <Input id={`${formId}-name`} value={name} maxLength={LIMITS.activityName} placeholder="Visit the Egyptian Museum" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Time" htmlFor={`${formId}-time`}>
          <Input id={`${formId}-time`} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Cost" htmlFor={`${formId}-cost`} hint="Optional. Counts under Activities">
          <Input id={`${formId}-cost`} inputMode="decimal" value={cost} placeholder="0.00" onChange={(e) => setCost(e.target.value)} />
        </Field>
        <Field label="Currency" htmlFor={`${formId}-currency`}>
          <CurrencyPicker id={`${formId}-currency`} value={currency} onChange={setCurrency} />
        </Field>
      </div>
      <Field label="Description" htmlFor={`${formId}-desc`}>
        <Textarea
          id={`${formId}-desc`}
          rows={2}
          maxLength={LIMITS.activityDescription}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={busy}>{activity ? 'Save activity' : 'Add activity'}</Button>
        <Button size="sm" variant="ghost" onClick={onDone} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}
