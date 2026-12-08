'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { addDays, todayIso } from '@/components/ui/DatePicker';
import { Field, Input, Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';

export interface AirportOption {
  iataCode: string;
  name: string;
}
export interface CityOption {
  id: string;
  name: string;
  countryCode: string;
}

/**
 * The two search boxes of the home page. They only build the link; the search itself is
 * Member 2's /flights page and Member 4's /hotels page (same query names as the backend).
 */
export function HomeSearch({ airports, cities }: { airports: AirportOption[]; cities: CityOption[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<'flights' | 'hotels'>('flights');
  const today = todayIso();

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [adults, setAdults] = useState('1');

  const [city, setCity] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guests, setGuests] = useState('2');
  const [error, setError] = useState<string | null>(null);

  const go = (path: string, params: Record<string, string>) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== ''));
    router.push(`${path}?${qs.toString()}`);
  };

  const searchFlights = (e: FormEvent) => {
    e.preventDefault();
    if (from && from === to) return setError('Origin and destination must be different');
    if (returnDate && returnDate < departureDate) return setError('The return date must be on or after the departure date');
    setError(null);
    go('/flights/search', { from, to, departureDate, returnDate, adults });
  };
  const searchHotels = (e: FormEvent) => {
    e.preventDefault();
    if (checkOut <= checkIn) return setError('Check-out must be after check-in');
    setError(null);
    go('/hotels/search', { city, checkIn, checkOut, guests });
  };

  const airportOptions = airports.map((a) => ({ value: a.iataCode, label: `${a.iataCode} – ${a.name}` }));
  const tabClass = (on: boolean) =>
    cn('flex-1 rounded-lg px-4 py-2 text-sm font-semibold', on ? 'bg-white text-brand-700 shadow' : 'text-white/90 hover:bg-white/10');

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div role="tablist" className="mb-3 flex max-w-xs gap-1 rounded-xl bg-white/15 p-1">
        <button suppressHydrationWarning role="tab" aria-selected={tab === 'flights'} className={tabClass(tab === 'flights')} onClick={() => { setTab('flights'); setError(null); }}>
          Flights
        </button>
        <button suppressHydrationWarning role="tab" aria-selected={tab === 'hotels'} className={tabClass(tab === 'hotels')} onClick={() => { setTab('hotels'); setError(null); }}>
          Hotels
        </button>
      </div>
      <div className="rounded-2xl bg-white p-5 text-left shadow-xl">
        {tab === 'flights' ? (
          <form onSubmit={searchFlights} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
            <Field label="From" htmlFor="hs-from" className="lg:col-span-2">
              <Select id="hs-from" required value={from} onChange={(e) => setFrom(e.target.value)} options={airportOptions} placeholder="Airport" />
            </Field>
            <Field label="To" htmlFor="hs-to" className="lg:col-span-2">
              <Select id="hs-to" required value={to} onChange={(e) => setTo(e.target.value)} options={airportOptions} placeholder="Airport" />
            </Field>
            <Field label="Departure" htmlFor="hs-dep">
              <Input id="hs-dep" type="date" required min={today} value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} />
            </Field>
            <Field label="Return (optional)" htmlFor="hs-ret">
              <Input id="hs-ret" type="date" min={departureDate || today} value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
            </Field>
            <Field label="Adults" htmlFor="hs-adults">
              <Input id="hs-adults" type="number" min={1} max={9} required value={adults} onChange={(e) => setAdults(e.target.value)} />
            </Field>
            <Button type="submit" size="lg" className="sm:col-span-2 lg:col-span-5">Search flights</Button>
          </form>
        ) : (
          <form onSubmit={searchHotels} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <Field label="City" htmlFor="hs-city" className="sm:col-span-2 lg:col-span-1">
              <Select
                id="hs-city"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                options={cities.map((c) => ({ value: c.id, label: `${c.name}, ${c.countryCode}` }))}
                placeholder="Where to?"
              />
            </Field>
            <Field label="Check-in" htmlFor="hs-in">
              <Input
                id="hs-in"
                type="date"
                required
                min={today}
                value={checkIn}
                onChange={(e) => {
                  setCheckIn(e.target.value);
                  if (e.target.value && (!checkOut || checkOut <= e.target.value)) setCheckOut(addDays(e.target.value, 1));
                }}
              />
            </Field>
            <Field label="Check-out" htmlFor="hs-out">
              <Input id="hs-out" type="date" required min={checkIn ? addDays(checkIn, 1) : today} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
            </Field>
            <Field label="Guests" htmlFor="hs-guests">
              <Input id="hs-guests" type="number" min={1} max={20} required value={guests} onChange={(e) => setGuests(e.target.value)} />
            </Field>
            <Button type="submit" size="lg">Search hotels</Button>
          </form>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}
