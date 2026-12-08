'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { addDays, todayIso } from '@/components/ui/DatePicker';
import { Field, Input, Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';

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
  const airportName = (code: string) => airports.find((a) => a.iataCode === code)?.name;
  const cityOf = cities.find((c) => c.id === city);
  const nights =
    checkIn && checkOut && checkOut > checkIn ? Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000) : null;
  const switchTab = (t: 'flights' | 'hotels') => {
    setTab(t);
    setError(null);
  };
  const tabClass = (on: boolean) =>
    cn(
      'rounded-full px-5 py-2 text-sm font-semibold transition-colors',
      on ? 'bg-white text-ink-900' : 'text-white/80 hover:bg-white/10 hover:text-white',
    );

  return (
    <div className="w-full">
      <div role="tablist" aria-label="What are you looking for?" className="mb-4 inline-flex gap-1 rounded-full bg-white/10 p-1">
        <button suppressHydrationWarning role="tab" aria-selected={tab === 'flights'} className={tabClass(tab === 'flights')} onClick={() => switchTab('flights')}>
          Flights
        </button>
        <button suppressHydrationWarning role="tab" aria-selected={tab === 'hotels'} className={tabClass(tab === 'hotels')} onClick={() => switchTab('hotels')}>
          Hotels
        </button>
      </div>

      {/* A boarding pass: the form on the left, a stub on the right that fills in as you choose */}
      <div className="relative flex flex-col overflow-hidden rounded-2xl bg-white text-left text-ink-900 shadow-2xl shadow-ink-900/40 lg:flex-row">
        <div className="flex-1 p-5 sm:p-7">
          {tab === 'flights' ? (
            <form onSubmit={searchFlights} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
              <Field label="From" htmlFor="hs-from" className="lg:col-span-2">
                <Select id="hs-from" required value={from} onChange={(e) => setFrom(e.target.value)} options={airportOptions} placeholder="Choose an airport" />
              </Field>
              <Field label="To" htmlFor="hs-to" className="lg:col-span-2">
                <Select id="hs-to" required value={to} onChange={(e) => setTo(e.target.value)} options={airportOptions} placeholder="Choose an airport" />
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
              <Button type="submit" size="lg">Search flights</Button>
            </form>
          ) : (
            <form onSubmit={searchHotels} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
              <Field label="City" htmlFor="hs-city" className="sm:col-span-2 lg:col-span-4">
                <Select
                  id="hs-city"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  options={cities.map((c) => ({ value: c.id, label: `${c.name}, ${c.countryCode}` }))}
                  placeholder="Where are you staying?"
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

        {/* Perforation with the two punched notches */}
        <div aria-hidden className="relative h-0 border-t-2 border-dashed border-ink-100 lg:h-auto lg:w-0 lg:border-t-0 lg:border-l-2">
          <span className="absolute -top-3 -left-3 h-6 w-6 rounded-full bg-ink-900 lg:-top-3 lg:-left-3" />
          <span className="absolute -top-3 -right-3 h-6 w-6 rounded-full bg-ink-900 lg:top-auto lg:right-auto lg:-bottom-3 lg:-left-3" />
        </div>

        <div className="bg-ink-50/60 p-5 sm:p-7 lg:w-72" aria-live="polite">
          {tab === 'flights' ? (
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <Stub code={from || '···'} place={airportName(from) ?? 'From'} />
                <svg viewBox="0 0 40 12" className="h-3 w-10 shrink-0 text-ink-300" aria-hidden>
                  <path d="M0 6h34" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 3" />
                  <path d="M33 1l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
                <Stub code={to || '···'} place={airportName(to) ?? 'To'} align="right" />
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <StubLine label="Departs" value={departureDate ? formatDate(departureDate) : 'Any day'} />
                <StubLine label="Returns" value={returnDate ? formatDate(returnDate) : 'One way'} />
                <StubLine label="Passengers" value={`${adults || 1} adult${adults === '1' ? '' : 's'}`} />
                <StubLine label="Paid in" value="USD" />
              </dl>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <p className="font-display text-3xl leading-none font-bold text-ink-900">{cityOf?.name ?? 'Your city'}</p>
                <p className="mt-1 text-sm text-ink-500">{cityOf ? cityOf.countryCode : 'Pick where you want to stay'}</p>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <StubLine label="Check-in" value={checkIn ? formatDate(checkIn) : 'Not set'} />
                <StubLine label="Check-out" value={checkOut ? formatDate(checkOut) : 'Not set'} />
                <StubLine label="Nights" value={nights ? String(nights) : '–'} />
                <StubLine label="Guests" value={guests || '1'} />
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Stub({ code, place, align }: { code: string; place: string; align?: 'right' }) {
  return (
    <div className={cn('min-w-0', align === 'right' && 'text-right')}>
      <p className="font-display text-4xl leading-none font-bold tracking-tight text-ink-900">{code}</p>
      <p className="mt-1 truncate text-xs text-ink-500">{place}</p>
    </div>
  );
}

function StubLine({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="font-semibold text-ink-900">{value}</dd>
    </div>
  );
}
