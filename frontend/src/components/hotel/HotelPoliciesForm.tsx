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
import { describeTier, sortTiers, type HotelPolicies } from '@/lib/hotels';

interface TierDraft {
  key: number;
  days: string;
  percent: string;
}

/**
 * HTL-09 / HTL-10: check-in and check-out times and the cancellation tiers
 * (PUT /api/hotels/:id/policies). Each tier: a unique whole number of days before check-in (≥ 0)
 * and a refund % (0–100). The refund uses the tier with the highest threshold not above the days left;
 * no tier = no refund. New tiers apply to new reservations only.
 */
export function HotelPoliciesForm({ hotelId, policies }: { hotelId: string; policies: HotelPolicies }) {
  const router = useRouter();
  const toast = useToast();
  const [checkInTime, setCheckIn] = useState(policies.checkInTime);
  const [checkOutTime, setCheckOut] = useState(policies.checkOutTime);
  const [notes, setNotes] = useState(policies.notes ?? '');
  const [tiers, setTiers] = useState<TierDraft[]>(() =>
    sortTiers(policies.cancellationTiers).map((t, i) => ({ key: i, days: String(t.daysBeforeCheckIn), percent: String(t.refundPercent) })),
  );
  const [nextKey, setNextKey] = useState(policies.cancellationTiers.length);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const update = (key: number, patch: Partial<TierDraft>) => setTiers((list) => list.map((t) => (t.key === key ? { ...t, ...patch } : t)));
  const add = () => {
    setTiers((list) => [...list, { key: nextKey, days: '', percent: '' }]);
    setNextKey((k) => k + 1);
  };
  const remove = (key: number) => setTiers((list) => list.filter((t) => t.key !== key));

  const parsed = tiers.map((t) => ({ daysBeforeCheckIn: Number(t.days), refundPercent: Number(t.percent) }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(checkInTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(checkOutTime)) {
      return setError('Enter both times as HH:mm, for example 15:00');
    }
    for (const [i, t] of tiers.entries()) {
      const d = Number(t.days);
      const p = Number(t.percent);
      if (t.days.trim() === '' || !Number.isInteger(d) || d < 0 || d > 365) return setError(`Tier ${i + 1}: days must be a whole number from 0 to 365`);
      if (t.percent.trim() === '' || Number.isNaN(p) || p < 0 || p > 100) return setError(`Tier ${i + 1}: the refund must be from 0 to 100%`);
    }
    const days = parsed.map((t) => t.daysBeforeCheckIn);
    if (new Set(days).size !== days.length) return setError('Each tier needs a different number of days');
    setError(null);
    setBusy(true);
    try {
      await apiClient(`/hotels/${hotelId}/policies`, {
        method: 'PUT',
        json: { checkInTime, checkOutTime, cancellationTiers: parsed, ...(notes.trim() ? { notes: notes.trim() } : {}) },
      });
      toast.success('Policies saved. They apply to new reservations.');
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const preview = sortTiers(parsed.filter((t) => Number.isInteger(t.daysBeforeCheckIn) && t.daysBeforeCheckIn >= 0 && t.refundPercent >= 0 && t.refundPercent <= 100));

  return (
    <form onSubmit={submit} className="space-y-6">
      {error && <Alert kind="error">{error}</Alert>}
      <Card>
        <h2 className="font-semibold text-ink-900">Check-in and check-out</h2>
        <p className="mb-4 text-sm text-ink-500">Shown on your hotel page and on every booking summary. Local time at the hotel.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Check-in from" htmlFor="pol-in" required>
            <Input id="pol-in" type="time" required value={checkInTime} onChange={(e) => setCheckIn(e.target.value)} />
          </Field>
          <Field label="Check-out until" htmlFor="pol-out" required>
            <Input id="pol-out" type="time" required value={checkOutTime} onChange={(e) => setCheckOut(e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold text-ink-900">Cancellation tiers</h2>
        <p className="mb-4 text-sm text-ink-500">
          A guest who cancels gets the refund of the tier with the highest number of days that is not more than the days left before
          check-in. With no matching tier there is no refund.
        </p>
        <ul className="space-y-3">
          {tiers.map((t, i) => (
            <li key={t.key} className="flex flex-wrap items-end gap-3 rounded-lg border border-ink-100 p-3">
              <Field label="Days before check-in" htmlFor={`tier-d-${t.key}`} className="w-40">
                <Input id={`tier-d-${t.key}`} type="number" inputMode="numeric" min={0} max={365} step={1} required value={t.days} onChange={(e) => update(t.key, { days: e.target.value })} />
              </Field>
              <Field label="Refund %" htmlFor={`tier-p-${t.key}`} className="w-32">
                <Input id={`tier-p-${t.key}`} type="number" inputMode="decimal" min={0} max={100} step="any" required value={t.percent} onChange={(e) => update(t.key, { percent: e.target.value })} />
              </Field>
              <Button variant="ghost" size="sm" onClick={() => remove(t.key)} aria-label={`Remove tier ${i + 1}`} className="mb-1">
                Remove
              </Button>
            </li>
          ))}
        </ul>
        {tiers.length < 10 && (
          <Button variant="secondary" size="sm" className="mt-3" onClick={add}>
            + Add tier
          </Button>
        )}

        <div className="mt-5 rounded-lg bg-ink-50 p-4 text-sm">
          <p className="mb-1 font-medium text-ink-900">What guests will see</p>
          {preview.length === 0 ? (
            <p className="text-ink-500">No refund for any cancellation.</p>
          ) : (
            <ul className="space-y-0.5 text-ink-700">
              {preview.map((t) => (
                <li key={t.daysBeforeCheckIn}>{describeTier(t)}</li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card>
        <Field label="Other rules for guests (optional)" htmlFor="pol-notes" hint="For example: a valid ID is required at check-in">
          <Textarea id="pol-notes" rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" loading={busy}>
          Save policies
        </Button>
      </div>
    </form>
  );
}
