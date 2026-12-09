'use client';

import { useState, type FormEvent } from 'react';
import { CityPicker } from '@/components/pickers';
import { Button } from '@/components/ui/Button';
import { Field, Textarea } from '@/components/ui/Field';
import { formatDate } from '@/lib/format';
import { LIMITS, type ItineraryDay } from '@/lib/itineraries';
import { ActivityForm } from './ActivityForm';
import { ActivityItem } from './ActivityItem';
import { BudgetEntries } from './BudgetEntries';
import { useEditor } from './EditorContext';

/** City and notes of a day (ITN-05). Also used to add a new day. */
export function DayFields({
  idPrefix,
  initialCity = '',
  initialNotes = '',
  submitLabel,
  onSubmit,
  onCancel,
}: {
  idPrefix: string;
  initialCity?: string;
  initialNotes?: string;
  submitLabel: string;
  onSubmit: (city: string, notes: string) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [city, setCity] = useState(initialCity);
  const [notes, setNotes] = useState(initialNotes);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!city) return setError('Every day needs a city');
    setError(null);
    setBusy(true);
    const ok = await onSubmit(city, notes.trim());
    setBusy(false);
    if (ok && !onCancel) {
      // the "add a day" form stays open for the next day, in the same city
      setNotes('');
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <Field label="City" htmlFor={`${idPrefix}-city`} required>
        <CityPicker id={`${idPrefix}-city`} value={city} onChange={setCity} />
      </Field>
      <Field label="Notes" htmlFor={`${idPrefix}-notes`}>
        <Textarea
          id={`${idPrefix}-notes`}
          rows={2}
          maxLength={LIMITS.dayNotes}
          value={notes}
          placeholder="What is the plan for this day?"
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={busy}>{submitLabel}</Button>
        {onCancel && <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>}
      </div>
    </form>
  );
}

/** One day in the editor: move up/down (ITN-08), edit, delete (ITN-07), activities and budget */
export function DayEditor({ day, isFirst, isLast }: { day: ItineraryDay; isFirst: boolean; isLast: boolean }) {
  const { itinerary, save, confirm } = useEditor();
  const [editing, setEditing] = useState(false);
  const [addingActivity, setAddingActivity] = useState(false);
  const [moving, setMoving] = useState(false);

  const move = async (position: number) => {
    setMoving(true);
    await save(`/itineraries/${itinerary.id}/days/reorder`, { method: 'PATCH', json: { dayId: day.id, position } }, `Day moved to day ${position}`);
    setMoving(false);
  };

  return (
    <article className="overflow-hidden rounded-xl border border-ink-100 bg-white shadow-[0_1px_2px_rgb(16_24_56/0.04)]">
      <header className="flex flex-col gap-2 border-b border-ink-100 bg-ink-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <h3 className="font-semibold text-ink-900">
            Day {day.dayNumber} · {day.cityName}
          </h3>
          <p className="text-sm text-ink-500">{formatDate(day.date)}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="ghost" aria-label={`Move day ${day.dayNumber} up`} disabled={isFirst || moving} onClick={() => void move(day.dayNumber - 1)}>
            ↑ Up
          </Button>
          <Button size="sm" variant="ghost" aria-label={`Move day ${day.dayNumber} down`} disabled={isLast || moving} onClick={() => void move(day.dayNumber + 1)}>
            ↓ Down
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing((v) => !v)}>{editing ? 'Close' : 'Edit day'}</Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-red-700 hover:bg-red-50"
            onClick={() =>
              confirm({
                title: `Delete day ${day.dayNumber}?`,
                message: (
                  <>
                    Day {day.dayNumber} in {day.cityName} will be deleted with its {day.activities.length} activit
                    {day.activities.length === 1 ? 'y' : 'ies'}, its budget entries and the transport costs counted on it. The
                    next days move up one date. This cannot be undone.
                  </>
                ),
                confirmLabel: 'Delete day',
                action: () => save(`/itineraries/${itinerary.id}/days/${day.id}`, { method: 'DELETE' }, `Day ${day.dayNumber} deleted`),
              })
            }
          >
            Delete
          </Button>
        </div>
      </header>

      <div className="space-y-5 px-4 py-4 sm:px-5">
        {editing ? (
          <DayFields
            idPrefix={`day-${day.id}`}
            initialCity={day.city}
            initialNotes={day.notes}
            submitLabel="Save day"
            onCancel={() => setEditing(false)}
            onSubmit={async (city, notes) => {
              const ok = await save(`/itineraries/${itinerary.id}/days/${day.id}`, { method: 'PATCH', json: { city, notes } }, 'Day saved');
              if (ok) setEditing(false);
              return ok;
            }}
          />
        ) : (
          day.notes && <p className="text-sm whitespace-pre-line break-words text-ink-700">{day.notes}</p>
        )}

        <section className="space-y-2">
          <h4 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Activities</h4>
          {day.activities.length === 0 && !addingActivity && <p className="text-sm text-ink-500">No activities yet.</p>}
          {day.activities.map((a) => (
            <ActivityItem key={a.id} activity={a} dayId={day.id} city={day.city} cityName={day.cityName} />
          ))}
          {addingActivity ? (
            <ActivityForm dayId={day.id} city={day.city} cityName={day.cityName} onDone={() => setAddingActivity(false)} />
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setAddingActivity(true)}>+ Activity</Button>
          )}
        </section>

        <section className="space-y-2">
          <h4 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Budget</h4>
          <BudgetEntries dayId={day.id} entries={day.budgets} />
        </section>
      </div>
    </article>
  );
}
