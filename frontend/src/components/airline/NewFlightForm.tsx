'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { CABIN_CLASSES, CABIN_LABELS, type Airport, type CabinClass, type Flight } from '@/lib/flights';
import { CabinFields, cabinError, cabinPayload, emptyCabin, type CabinDraft } from './CabinFields';

const FLIGHT_NO = /^[A-Z0-9]{2}\d{1,4}[A-Z]?$/;

/**
 * FLT-03 / FLT-04: create a flight with its cabins. Times are typed in each airport's LOCAL time;
 * the backend converts them with the airport's time zone and works out the duration.
 */
export function NewFlightForm({ airports, iataCode }: { airports: Airport[]; iataCode: string }) {
  const router = useRouter();
  const toast = useToast();
  const [flightNumber, setFlightNumber] = useState(iataCode);
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [departureLocal, setDeparture] = useState('');
  const [arrivalLocal, setArrival] = useState('');
  const [cabins, setCabins] = useState<CabinDraft[]>([emptyCabin('economy')]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const options = airports.map((a) => ({ value: a.iataCode, label: `${a.iataCode} – ${a.name}` }));
  const zone = (code: string) => airports.find((a) => a.iataCode === code)?.timeZone;
  const used = new Set(cabins.map((c) => c.cabinClass));
  const free = CABIN_CLASSES.filter((c) => !used.has(c));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fn = flightNumber.trim().toUpperCase();
    if (!FLIGHT_NO.test(fn)) return setError('The flight number must look like MS777 (2 letters/digits, then 1–4 digits)');
    if (origin === destination) return setError('Origin and destination must be different airports');
    if (cabins.length === 0) return setError('Add at least one cabin so travellers can book this flight');
    if (new Set(cabins.map((c) => c.cabinClass)).size !== cabins.length) return setError('Each cabin class can only be added once');
    const bad = cabins.map((c) => cabinError(c)).find(Boolean);
    if (bad) return setError(bad);

    setError(null);
    setBusy(true);
    try {
      const flight = await apiClient<Flight>('/flights', {
        method: 'POST',
        json: { flightNumber: fn, origin, destination, departureLocal, arrivalLocal, cabins: cabins.map(cabinPayload) },
      });
      toast.success(`Flight ${flight.flightNumber} created`);
      router.push(`/airline/flights/${flight.id}`);
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  const update = (i: number, next: CabinDraft) => setCabins((list) => list.map((c, j) => (j === i ? next : c)));

  return (
    <form onSubmit={submit} className="space-y-6">
      {error && <Alert kind="error">{error}</Alert>}

      <Card>
        <h2 className="mb-4 font-semibold text-slate-900">Route and schedule</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Flight number" htmlFor="nf-no" required hint={`Your airline code is ${iataCode}, e.g. ${iataCode}777`}>
            <Input
              id="nf-no"
              required
              maxLength={7}
              value={flightNumber}
              onChange={(e) => setFlightNumber(e.target.value.toUpperCase())}
              autoComplete="off"
            />
          </Field>
          <div className="hidden sm:block" />
          <Field label="From" htmlFor="nf-from" required>
            <Select id="nf-from" required value={origin} onChange={(e) => setOrigin(e.target.value)} options={options} placeholder="Departure airport" />
          </Field>
          <Field label="To" htmlFor="nf-to" required>
            <Select id="nf-to" required value={destination} onChange={(e) => setDestination(e.target.value)} options={options} placeholder="Arrival airport" />
          </Field>
          <Field
            label="Departure (local time)"
            htmlFor="nf-dep"
            required
            hint={origin ? `Local time at ${origin} (${zone(origin)})` : 'Local time at the departure airport'}
          >
            <Input id="nf-dep" type="datetime-local" required value={departureLocal} onChange={(e) => setDeparture(e.target.value)} />
          </Field>
          <Field
            label="Arrival (local time)"
            htmlFor="nf-arr"
            required
            hint={destination ? `Local time at ${destination} (${zone(destination)})` : 'Local time at the arrival airport'}
          >
            <Input id="nf-arr" type="datetime-local" required value={arrivalLocal} onChange={(e) => setArrival(e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Cabins</h2>
            <p className="text-sm text-slate-600">Seats, fare and free baggage for each class. You can add more later.</p>
          </div>
          {free.length > 0 && (
            <Button type="button" size="sm" variant="secondary" onClick={() => setCabins((l) => [...l, emptyCabin(free[0])])}>
              + Add cabin
            </Button>
          )}
        </div>
        <div className="space-y-4">
          {cabins.map((c, i) => (
            <div key={i} className="rounded-lg border border-slate-200 p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-medium text-slate-800">{CABIN_LABELS[c.cabinClass]}</p>
                {cabins.length > 1 && (
                  <button
                    type="button"
                    className="text-sm text-red-700 hover:underline"
                    onClick={() => setCabins((l) => l.filter((_, j) => j !== i))}
                  >
                    Remove
                  </button>
                )}
              </div>
              <CabinFields
                idPrefix={`nf-cabin-${i}`}
                value={c}
                onChange={(next) => update(i, next)}
                classes={[c.cabinClass, ...free] as CabinClass[]}
              />
            </div>
          ))}
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => router.push('/airline')}>Cancel</Button>
        <Button type="submit" loading={busy}>Create flight</Button>
      </div>
    </form>
  );
}
