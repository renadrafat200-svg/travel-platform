'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Money } from '@/components/ui/Money';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { CABIN_CLASSES, CABIN_LABELS, type Cabin, type Flight } from '@/lib/flights';
import { CabinFields, cabinError, cabinPayload, emptyCabin, type CabinDraft } from './CabinFields';

const FLIGHT_NO = /^[A-Z0-9]{2}\d{1,4}[A-Z]?$/;

/** FLT-05: change the flight number or the local times. Travellers with bookings get a notification. */
export function ScheduleEditor({ flight, editable }: { flight: Flight; editable: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [flightNumber, setFlightNumber] = useState(flight.flightNumber);
  const [departureLocal, setDeparture] = useState(flight.departure.localTime ?? '');
  const [arrivalLocal, setArrival] = useState(flight.arrival.localTime ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const changes: Record<string, string> = {};
  if (flightNumber.trim().toUpperCase() !== flight.flightNumber) changes.flightNumber = flightNumber.trim().toUpperCase();
  if (departureLocal !== flight.departure.localTime) changes.departureLocal = departureLocal;
  if (arrivalLocal !== flight.arrival.localTime) changes.arrivalLocal = arrivalLocal;
  const dirty = Object.keys(changes).length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (changes.flightNumber && !FLIGHT_NO.test(changes.flightNumber)) return setError('The flight number must look like MS777');
    setError(null);
    setBusy(true);
    try {
      await apiClient(`/flights/${flight.id}`, { method: 'PATCH', json: changes });
      toast.success('Schedule updated. Booked travellers were notified.');
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="mb-1 font-semibold text-slate-900">Schedule</h2>
      <p className="mb-4 text-sm text-slate-600">
        {editable
          ? 'Times are local to each airport. Travellers who booked this flight are told about any change.'
          : 'This flight can no longer be changed.'}
      </p>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Flight number" htmlFor="se-no">
            <Input id="se-no" disabled={!editable} required maxLength={7} value={flightNumber} onChange={(e) => setFlightNumber(e.target.value.toUpperCase())} />
          </Field>
          <Field label={`Departure (${flight.departure.airport} local)`} htmlFor="se-dep" hint={flight.departure.timeZone}>
            <Input id="se-dep" type="datetime-local" disabled={!editable} required value={departureLocal} onChange={(e) => setDeparture(e.target.value)} />
          </Field>
          <Field label={`Arrival (${flight.arrival.airport} local)`} htmlFor="se-arr" hint={flight.arrival.timeZone}>
            <Input id="se-arr" type="datetime-local" disabled={!editable} required value={arrivalLocal} onChange={(e) => setArrival(e.target.value)} />
          </Field>
        </div>
        {editable && (
          <div className="flex justify-end gap-2">
            {dirty && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setFlightNumber(flight.flightNumber);
                  setDeparture(flight.departure.localTime ?? '');
                  setArrival(flight.arrival.localTime ?? '');
                  setError(null);
                }}
              >
                Undo
              </Button>
            )}
            <Button type="submit" disabled={!dirty} loading={busy}>Save schedule</Button>
          </div>
        )}
      </form>
    </Card>
  );
}

const toDraft = (c: Cabin): CabinDraft => ({
  cabinClass: c.cabinClass,
  totalSeats: String(c.totalSeats),
  price: String(c.price),
  freeBags: String(c.baggageAllowance.freeBags),
  maxBagWeightKg: String(c.baggageAllowance.maxBagWeightKg),
});

/** One existing cabin: numbers, and an inline editor (FLT-04, FLT-05) */
function CabinRow({ flightId, cabin, editable }: { flightId: string; cabin: Cabin; editable: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<CabinDraft>(toDraft(cabin));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const taken = cabin.totalSeats - cabin.availableSeats;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const bad = cabinError(draft);
    if (bad) return setError(bad);
    if (Number(draft.totalSeats) < taken) return setError(`There are already ${taken} seats sold or on hold, so the cabin needs at least ${taken} seats`);
    const next = cabinPayload(draft);
    const before = cabinPayload(toDraft(cabin));
    const changes = Object.fromEntries(
      (['totalSeats', 'price', 'freeBags', 'maxBagWeightKg'] as const).filter((k) => next[k] !== before[k]).map((k) => [k, next[k]]),
    );
    if (Object.keys(changes).length === 0) return setEditing(false);
    setError(null);
    setBusy(true);
    try {
      await apiClient(`/flights/${flightId}/cabins/${cabin.id}`, { method: 'PATCH', json: changes });
      toast.success(`${CABIN_LABELS[cabin.cabinClass]} updated`);
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium text-slate-900">{CABIN_LABELS[cabin.cabinClass]}</p>
          <p className="text-sm text-slate-600">
            {taken} of {cabin.totalSeats} seats taken · {cabin.availableSeats} free · <Money amount={cabin.price} /> fare (infant{' '}
            <Money amount={cabin.prices.infant} />) · {cabin.baggageAllowance.freeBags} × {cabin.baggageAllowance.maxBagWeightKg} kg free
          </p>
          <div className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-slate-100" aria-hidden>
            <div className="h-full bg-brand-500" style={{ width: `${cabin.totalSeats ? (taken / cabin.totalSeats) * 100 : 0}%` }} />
          </div>
        </div>
        {editable && !editing && (
          <Button size="sm" variant="secondary" onClick={() => { setDraft(toDraft(cabin)); setEditing(true); }}>
            Edit
          </Button>
        )}
      </div>
      {editing && (
        <form onSubmit={save} className="mt-4 space-y-3 rounded-lg bg-slate-50 p-4">
          {error && <Alert kind="error">{error}</Alert>}
          <CabinFields idPrefix={`cab-${cabin.id}`} value={draft} onChange={setDraft} lockClass minSeats={taken} />
          <p className="text-xs text-slate-500">A new fare only applies to new bookings; travellers who already booked keep their price.</p>
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => { setEditing(false); setError(null); }}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save cabin</Button>
          </div>
        </form>
      )}
    </li>
  );
}

/** Existing cabins + "add a cabin" for the classes the flight does not have yet */
export function CabinsEditor({ flight, editable }: { flight: Flight; editable: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const missing = CABIN_CLASSES.filter((c) => !flight.cabins.some((x) => x.cabinClass === c));
  const [adding, setAdding] = useState<CabinDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!adding) return;
    const bad = cabinError(adding);
    if (bad) return setError(bad);
    setError(null);
    setBusy(true);
    try {
      await apiClient(`/flights/${flight.id}/cabins`, { method: 'POST', json: cabinPayload(adding) });
      toast.success(`${CABIN_LABELS[adding.cabinClass]} cabin added`);
      setAdding(null);
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">Cabins</h2>
        {editable && missing.length > 0 && !adding && (
          <Button size="sm" variant="secondary" onClick={() => setAdding(emptyCabin(missing[0]))}>+ Add cabin</Button>
        )}
      </div>
      {flight.cabins.length === 0 && !adding && (
        <p className="mt-3 text-sm text-amber-700">This flight has no cabins yet, so it cannot be found or booked. Add one.</p>
      )}
      <ul className="divide-y divide-slate-100">
        {flight.cabins.map((c) => (
          <CabinRow key={c.id} flightId={flight.id} cabin={c} editable={editable} />
        ))}
      </ul>
      {adding && (
        <form onSubmit={add} className="mt-4 space-y-3 rounded-lg border border-dashed border-brand-300 p-4">
          <p className="text-sm font-medium text-slate-900">New cabin</p>
          {error && <Alert kind="error">{error}</Alert>}
          <CabinFields idPrefix="cab-new" value={adding} onChange={setAdding} classes={missing} />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => { setAdding(null); setError(null); }}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Add cabin</Button>
          </div>
        </form>
      )}
    </Card>
  );
}

/** FLT-06: cancel the flight. It leaves search; travellers are notified and refunded by the backend. */
export function CancelFlightButton({ flight }: { flight: Flight }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await apiClient(`/flights/${flight.id}/cancel`, { method: 'POST', json: reason.trim() ? { reason: reason.trim() } : {} });
      toast.success(`Flight ${flight.flightNumber} cancelled`);
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>Cancel flight</Button>
      <ConfirmDialog
        open={open}
        danger
        loading={busy}
        title={`Cancel flight ${flight.flightNumber}?`}
        confirmLabel="Cancel the flight"
        onCancel={() => setOpen(false)}
        onConfirm={confirm}
        message={
          <div className="space-y-3">
            <p>
              The flight disappears from search and cannot be booked. Every booking on it is cancelled and paid bookings get a
              full refund. This cannot be undone.
            </p>
            <Field label="Reason (shown to travellers)" htmlFor="cf-reason">
              <Textarea id="cf-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Aircraft maintenance" />
            </Field>
          </div>
        }
      />
    </>
  );
}
