'use client';

import { useState, type FormEvent } from 'react';
import { CityPicker, CurrencyPicker } from '@/components/pickers';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Money } from '@/components/ui/Money';
import { formatDate } from '@/lib/format';
import { cityLabel } from '@/lib/hotels';
import { LIMITS, TRANSPORT_LABELS, TRANSPORT_MODES, parseAmount, type TransportCost, type TransportMode } from '@/lib/itineraries';
import { useEditor } from './EditorContext';

/** ITN-16: add or edit a transport cost between two cities, counted on one day */
function TransportForm({ cost, onDone }: { cost?: TransportCost; onDone: () => void }) {
  const { itinerary, save, defaultCurrency } = useEditor();
  const days = itinerary.days;

  // A new one is proposed on the first day where the city changes (e.g. Cairo -> Luxor)
  const firstChange = days.findIndex((d, i) => i > 0 && d.city !== days[i - 1].city);
  const suggested = firstChange > 0 ? { from: days[firstChange - 1].city, to: days[firstChange].city, day: days[firstChange].id } : null;

  const [mode, setMode] = useState<TransportMode>(cost?.mode ?? 'train');
  const [fromCity, setFromCity] = useState(cost?.fromCity ?? suggested?.from ?? '');
  const [toCity, setToCity] = useState(cost?.toCity ?? suggested?.to ?? '');
  const [dayId, setDayId] = useState(cost?.dayId ?? suggested?.day ?? days[0]?.id ?? '');
  const [amount, setAmount] = useState(cost ? String(cost.amount) : '');
  const [currency, setCurrency] = useState(cost?.currency ?? defaultCurrency);
  const [note, setNote] = useState(cost?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fromCity || !toCity) return setError('Choose both cities');
    if (fromCity === toCity) return setError('The two cities must be different');
    const parsed = parseAmount(amount);
    if (parsed.error) return setError(parsed.error);
    if (parsed.amount === null) return setError('Enter an amount');
    if (!currency) return setError('Choose a currency');
    if (!dayId) return setError('Choose the day it counts on');
    setError(null);
    setBusy(true);
    const json = { mode, fromCity, toCity, amount: parsed.amount, currency, dayId, note: note.trim() };
    const ok = cost
      ? await save(`/transport-costs/${cost.id}`, { method: 'PATCH', json }, 'Transport cost saved')
      : await save(
          `/itineraries/${itinerary.id}/transport-costs`,
          { method: 'POST', json: { ...json, note: note.trim() || undefined } },
          'Transport cost added',
        );
    setBusy(false);
    if (ok) onDone();
  };

  const id = cost ? `tr-${cost.id}` : 'tr-new';
  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-lg border border-ink-100 bg-ink-50/50 p-3 sm:p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="By" htmlFor={`${id}-mode`}>
          <Select
            id={`${id}-mode`}
            value={mode}
            onChange={(e) => setMode(e.target.value as TransportMode)}
            options={TRANSPORT_MODES.map((m) => ({ value: m, label: TRANSPORT_LABELS[m] }))}
          />
        </Field>
        <Field label="From" htmlFor={`${id}-from`} required>
          <CityPicker id={`${id}-from`} value={fromCity} onChange={setFromCity} />
        </Field>
        <Field label="To" htmlFor={`${id}-to`} required>
          <CityPicker id={`${id}-to`} value={toCity} onChange={setToCity} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Amount" htmlFor={`${id}-amount`} required>
          <Input id={`${id}-amount`} inputMode="decimal" value={amount} placeholder="0.00" onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Currency" htmlFor={`${id}-currency`} required>
          <CurrencyPicker id={`${id}-currency`} value={currency} onChange={setCurrency} />
        </Field>
        <Field label="Counted on" htmlFor={`${id}-day`} required>
          <Select
            id={`${id}-day`}
            value={dayId}
            onChange={(e) => setDayId(e.target.value)}
            options={days.map((d) => ({ value: d.id, label: `Day ${d.dayNumber} · ${d.cityName} (${formatDate(d.date)})` }))}
          />
        </Field>
      </div>
      <Field label="Note" htmlFor={`${id}-note`}>
        <Input id={`${id}-note`} value={note} maxLength={LIMITS.note} placeholder="Night train, 2nd class" onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={busy}>{cost ? 'Save' : 'Add transport cost'}</Button>
        <Button size="sm" variant="ghost" onClick={onDone} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}

/** ITN-16: the costs of getting from one city to the next */
export function TransportCosts() {
  const { itinerary, save, confirm } = useEditor();
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  if (itinerary.days.length === 0) {
    return <p className="text-sm text-ink-500">Add days first; each transport cost is counted on one day.</p>;
  }

  return (
    <div className="space-y-3">
      {itinerary.transportCosts.length === 0 && !adding && (
        <p className="text-sm text-ink-500">No transport between cities yet (flights, trains, buses…).</p>
      )}
      {itinerary.transportCosts.length > 0 && (
        <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100 bg-white">
          {itinerary.transportCosts.map((t) =>
            editing === t.id ? (
              <li key={t.id} className="p-2">
                <TransportForm cost={t} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li key={t.id} className="flex flex-col gap-2 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium text-ink-900">
                    {TRANSPORT_LABELS[t.mode]}: {cityLabel(t.fromCity)} → {cityLabel(t.toCity)}
                  </p>
                  <p className="break-words text-ink-500">
                    {t.dayNumber ? `Day ${t.dayNumber}` : 'No day'}
                    {t.note && <> · {t.note}</>}
                  </p>
                </div>
                <span className="flex items-center gap-1">
                  <Money amount={t.amount} currency={t.currency} className="mr-2 font-medium text-ink-900" />
                  <Button size="sm" variant="ghost" onClick={() => setEditing(t.id)}>Edit</Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-700 hover:bg-red-50"
                    onClick={() =>
                      confirm({
                        title: 'Delete this transport cost?',
                        message: `${TRANSPORT_LABELS[t.mode]} from ${cityLabel(t.fromCity)} to ${cityLabel(t.toCity)} will be removed from the budget.`,
                        confirmLabel: 'Delete',
                        action: () => save(`/transport-costs/${t.id}`, { method: 'DELETE' }, 'Transport cost deleted'),
                      })
                    }
                  >
                    Delete
                  </Button>
                </span>
              </li>
            ),
          )}
        </ul>
      )}
      {adding ? (
        <TransportForm onDone={() => setAdding(false)} />
      ) : (
        <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>+ Transport cost</Button>
      )}
    </div>
  );
}
