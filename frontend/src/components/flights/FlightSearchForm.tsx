'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { todayIso } from '@/components/ui/DatePicker';
import { Field, Input, Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { CABIN_CLASSES, CABIN_LABELS, type Airport, type FlightSearchParams } from '@/lib/flights';

/**
 * Flight search form (FLT-11). Only builds the URL; /flights/search does the search on the server,
 * so a search can be bookmarked and shared. Checks the same rules as the backend first.
 */
export function FlightSearchForm({
  airports,
  initial,
  compact,
}: {
  airports: Airport[];
  initial?: Partial<FlightSearchParams>;
  compact?: boolean;
}) {
  const router = useRouter();
  const today = todayIso();
  const [roundTrip, setRoundTrip] = useState(Boolean(initial?.returnDate));
  const [from, setFrom] = useState(initial?.from ?? '');
  const [to, setTo] = useState(initial?.to ?? '');
  const [departureDate, setDepartureDate] = useState(initial?.departureDate ?? '');
  const [returnDate, setReturnDate] = useState(initial?.returnDate ?? '');
  const [adults, setAdults] = useState(String(initial?.adults ?? 1));
  const [children, setChildren] = useState(String(initial?.children ?? 0));
  const [infants, setInfants] = useState(String(initial?.infants ?? 0));
  const [cabinClass, setCabinClass] = useState<string>(initial?.cabinClass ?? 'economy');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const options = airports.map((a) => ({ value: a.iataCode, label: `${a.iataCode} – ${a.name}` }));

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = Number(adults);
    const c = Number(children);
    const i = Number(infants);
    if (from === to) return setError('Departure and arrival airports must be different');
    if (roundTrip && !returnDate) return setError('Choose a return date, or switch to one-way');
    if (roundTrip && returnDate < departureDate) return setError('The return date cannot be before the departure date');
    if (i > a) return setError('Each infant must travel on an adult’s lap, so infants cannot be more than adults');
    if (a + c > 9) return setError('At most 9 passengers with a seat (adults + children) per booking');
    setError(null);
    setBusy(true);
    const qs = new URLSearchParams({ from, to, departureDate, adults, children, infants, cabinClass });
    if (roundTrip) qs.set('returnDate', returnDate);
    router.push(`/flights/search?${qs.toString()}`);
    setTimeout(() => setBusy(false), 1500);
  };

  const tripTab = (on: boolean) =>
    cn('rounded-lg px-3 py-1.5 text-sm font-medium', on ? 'bg-brand-600 text-white' : 'text-slate-700 hover:bg-slate-100');

  return (
    <form onSubmit={submit} className={cn('rounded-2xl border border-slate-200 bg-white shadow-sm', compact ? 'p-4' : 'p-5')} aria-label="Search flights">
      <div className="mb-4 flex gap-1" role="radiogroup" aria-label="Trip type">
        <button type="button" role="radio" aria-checked={!roundTrip} className={tripTab(!roundTrip)} onClick={() => setRoundTrip(false)}>
          One-way
        </button>
        <button type="button" role="radio" aria-checked={roundTrip} className={tripTab(roundTrip)} onClick={() => setRoundTrip(true)}>
          Round trip
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
        <Field label="From" htmlFor="fs-from" className="lg:col-span-3">
          <Select id="fs-from" required value={from} onChange={(e) => setFrom(e.target.value)} options={options} placeholder="Departure airport" />
        </Field>
        <div className="hidden lg:col-span-1 lg:flex lg:justify-center">
          <button type="button" onClick={swap} aria-label="Swap airports" className="mb-1 h-9 w-9 rounded-full border border-slate-300 text-slate-600 hover:bg-slate-50">
            ⇄
          </button>
        </div>
        <Field label="To" htmlFor="fs-to" className="lg:col-span-3">
          <Select id="fs-to" required value={to} onChange={(e) => setTo(e.target.value)} options={options} placeholder="Arrival airport" />
        </Field>
                <Field label="Departure (local date)" htmlFor="fs-dep" className="lg:col-span-2">
          <Input
            id="fs-dep"
            type="date"
            required
            min={today}
            value={departureDate}
            onChange={(e) => {
              setDepartureDate(e.target.value);
              if (returnDate && e.target.value > returnDate) setReturnDate(e.target.value);
            }}
          />
        </Field>
        <Field label="Return" htmlFor="fs-ret" className="lg:col-span-3">
          <Input
            id="fs-ret"
            type="date"
            disabled={!roundTrip}
            required={roundTrip}
            min={departureDate || today}
            value={roundTrip ? returnDate : ''}
            onChange={(e) => setReturnDate(e.target.value)}
          />
        </Field>

        <Field label="Adults (12+)" htmlFor="fs-adults" className="lg:col-span-2">
          <Input id="fs-adults" type="number" min={1} max={9} required value={adults} onChange={(e) => setAdults(e.target.value)} />
        </Field>
        <Field label="Children (2–11)" htmlFor="fs-children" className="lg:col-span-2">
          <Input id="fs-children" type="number" min={0} max={8} required value={children} onChange={(e) => setChildren(e.target.value)} />
        </Field>
               <Field label="Infants (on lap)" htmlFor="fs-infants" className="lg:col-span-2">
          <Input id="fs-infants" type="number" min={0} max={9} required value={infants} onChange={(e) => setInfants(e.target.value)} />
        </Field>
        <Field label="Cabin" htmlFor="fs-cabin" className="lg:col-span-3">
          <Select
            id="fs-cabin"
            value={cabinClass}
            onChange={(e) => setCabinClass(e.target.value)}
            options={CABIN_CLASSES.map((c) => ({ value: c, label: CABIN_LABELS[c] }))}
          />
        </Field>
        <Button type="submit" size="lg" loading={busy} className="sm:col-span-2 lg:col-span-3">
          Search flights
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}
