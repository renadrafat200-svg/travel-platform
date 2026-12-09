'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { Airline } from '@/lib/flights';

/** FLT-08: extra bag price and limit. The FREE allowance is set per cabin on each flight. */
export function BaggagePolicyForm({ airline }: { airline: Airline }) {
  const router = useRouter();
  const toast = useToast();
  const p = airline.baggagePolicy;
  const [extraBagPrice, setPrice] = useState(String(p.extraBagPrice));
  const [maxExtraBags, setMax] = useState(String(p.maxExtraBags));
  const [notes, setNotes] = useState(p.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const price = Number(extraBagPrice);
    const max = Number(maxExtraBags);
    if (!(price > 0) || !/^\d+(\.\d{1,2})?$/.test(extraBagPrice.trim())) return setError('The extra bag price must be more than 0, with at most 2 decimals');
    if (!Number.isInteger(max) || max < 0 || max > 10) return setError('Extra bags per passenger must be a whole number from 0 to 10');
    setError(null);
    setBusy(true);
    try {
      await apiClient(`/airlines/${airline.id}/baggage-policy`, {
        method: 'PUT',
        json: { extraBagPrice: price, maxExtraBags: max, ...(notes.trim() ? { notes: notes.trim() } : {}) },
      });
      toast.success('Baggage policy saved. It applies to new bookings.');
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="font-semibold text-slate-900">Baggage</h2>
      <p className="mb-4 text-sm text-slate-600">
        The free allowance (bags and kg) is set on each cabin of each flight. Here you set the price of extra bags.
      </p>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Price of one extra bag (USD)" htmlFor="bp-price" required>
            <Input id="bp-price" type="number" min={0.01} step={0.01} required value={extraBagPrice} onChange={(e) => setPrice(e.target.value)} />
          </Field>
          <Field label="Most extra bags per passenger" htmlFor="bp-max" required hint="0 means extra bags are not sold">
            <Input id="bp-max" type="number" min={0} max={10} step={1} required value={maxExtraBags} onChange={(e) => setMax(e.target.value)} />
          </Field>
        </div>
        <Field label="Notes for travellers" htmlFor="bp-notes">
          <Textarea id="bp-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={busy}>Save baggage policy</Button>
        </div>
      </form>
    </Card>
  );
}

interface RuleDraft {
  key: number;
  days: string;
  percent: string;
}

/**
 * Refund tiers: "cancel at least N days before departure → get P% back".
 * Same checks as the backend: unique days, and refunds never grow closer to departure.
 */
export function CancellationPolicyForm({ airline }: { airline: Airline }) {
  const router = useRouter();
  const toast = useToast();
  const start = [...airline.cancellationPolicy.rules].sort((a, b) => b.daysBeforeDeparture - a.daysBeforeDeparture);
  const [rules, setRules] = useState<RuleDraft[]>(
    start.map((r, i) => ({ key: i, days: String(r.daysBeforeDeparture), percent: String(r.refundPercent) })),
  );
  const [nextKey, setNextKey] = useState(start.length);
  const [notes, setNotes] = useState(airline.cancellationPolicy.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const update = (key: number, k: 'days' | 'percent', v: string) =>
    setRules((list) => list.map((r) => (r.key === key ? { ...r, [k]: v } : r)));

  const check = (): string | null => {
    const parsed = rules.map((r) => ({ days: Number(r.days), percent: Number(r.percent) }));
    for (const r of parsed) {
      if (!Number.isInteger(r.days) || r.days < 0 || r.days > 365) return 'Days must be whole numbers from 0 to 365';
      if (!(r.percent >= 0 && r.percent <= 100)) return 'Refund percentages must be between 0 and 100';
    }
    const sorted = [...parsed].sort((a, b) => b.days - a.days);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].days === sorted[i - 1].days) return `Two tiers use ${sorted[i].days} days; each number of days must be different`;
      if (sorted[i].percent > sorted[i - 1].percent) return 'Refunds cannot be higher closer to departure';
    }
    return null;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const bad = check();
    if (bad) return setError(bad);
    setError(null);
    setBusy(true);
    try {
      await apiClient(`/airlines/${airline.id}/cancellation-policy`, {
        method: 'PUT',
        json: {
          rules: rules.map((r) => ({ daysBeforeDeparture: Number(r.days), refundPercent: Number(r.percent) })),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      });
      toast.success('Refund rules saved. They apply to new bookings.');
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const preview = [...rules]
    .filter((r) => r.days !== '' && r.percent !== '')
    .sort((a, b) => Number(b.days) - Number(a.days));

  return (
    <Card>
      <h2 className="font-semibold text-slate-900">Cancellation and refunds</h2>
      <p className="mb-4 text-sm text-slate-600">
        Each tier says how much a traveller gets back when they cancel at least that many days before departure.
      </p>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <ul className="space-y-2">
          {rules.map((r) => (
            <li key={r.key} className="flex flex-wrap items-end gap-3">
              <Field label="At least (days before)" htmlFor={`cp-d-${r.key}`}>
                <Input id={`cp-d-${r.key}`} type="number" min={0} max={365} step={1} required className="w-36" value={r.days} onChange={(e) => update(r.key, 'days', e.target.value)} />
              </Field>
              <Field label="Refund (%)" htmlFor={`cp-p-${r.key}`}>
                <Input id={`cp-p-${r.key}`} type="number" min={0} max={100} step={1} required className="w-28" value={r.percent} onChange={(e) => update(r.key, 'percent', e.target.value)} />
              </Field>
              <button
                type="button"
                className="mb-2 text-sm text-red-700 hover:underline"
                onClick={() => setRules((list) => list.filter((x) => x.key !== r.key))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        {rules.length < 10 && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setRules((list) => [...list, { key: nextKey, days: '', percent: '' }]);
              setNextKey((k) => k + 1);
            }}
          >
            + Add tier
          </Button>
        )}

        {preview.length > 0 && (
          <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            <p className="mb-1 font-medium text-slate-900">Travellers will see:</p>
            <ul className="list-inside list-disc">
              {preview.map((r) => (
                <li key={r.key}>
                  {Number(r.days) === 0 ? 'Up to departure' : `${r.days}+ days before`}: {Number(r.percent) === 0 ? 'no refund' : `${r.percent}% back`}
                </li>
              ))}
            </ul>
            {Number(preview[preview.length - 1].days) > 0 && (
              <p className="mt-1 text-xs text-slate-500">Cancelling later than the last tier gives no refund.</p>
            )}
          </div>
        )}

        <Field label="Notes for travellers" htmlFor="cp-notes">
          <Textarea id="cp-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={busy}>Save refund rules</Button>
        </div>
      </form>
    </Card>
  );
}
