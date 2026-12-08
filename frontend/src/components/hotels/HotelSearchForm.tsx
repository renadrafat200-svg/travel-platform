'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { addDays, todayIso } from '@/components/ui/DatePicker';
import { Field, Input, Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import type { City, HotelSearchParams } from '@/lib/hotels';

/**
 * Hotel search form (Member 4, shared; HTL-11): city, check-in, check-out, guests, rooms.
 * It only builds the link /hotels/search?city=&checkIn=&checkOut=&guests=&rooms= (the same names
 * the home page uses), so a search can be bookmarked and shared; the search runs on the server.
 *
 *   <HotelSearchForm cities={cities} />                       // empty form
 *   <HotelSearchForm cities={cities} initial={{ city: 'cairo', checkIn, checkOut }} compact />
 *
 * `cities` comes from GET /api/cities. Pass `action` to send the form somewhere else
 * (the query names stay the same).
 */
export function HotelSearchForm({
  cities,
  initial,
  compact,
  action = '/hotels/search',
  submitLabel = 'Search hotels',
}: {
  cities: City[];
  initial?: Partial<HotelSearchParams>;
  compact?: boolean;
  action?: string;
  submitLabel?: string;
}) {
  const router = useRouter();
  const today = todayIso();
  const [city, setCity] = useState(initial?.city ?? '');
  const [checkIn, setCheckIn] = useState(initial?.checkIn ?? '');
  const [checkOut, setCheckOut] = useState(initial?.checkOut ?? '');
  const [guests, setGuests] = useState(String(initial?.guests ?? 2));
  const [rooms, setRooms] = useState(String(initial?.rooms ?? 1));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const g = Number(guests);
    const r = Number(rooms);
    if (!city) return setError('Choose a city');
    if (!checkIn || !checkOut) return setError('Choose your check-in and check-out dates');
    if (checkIn < today) return setError('Check-in cannot be in the past');
    if (checkOut <= checkIn) return setError('Check-out must be after check-in');
    if (!Number.isInteger(g) || g < 1) return setError('At least 1 guest');
    if (!Number.isInteger(r) || r < 1) return setError('At least 1 room');
    if (r > g) return setError('Every room needs at least one guest, so rooms cannot be more than guests');
    setError(null);
    setBusy(true);
    const qs = new URLSearchParams({ city, checkIn, checkOut, guests: String(g) });
    if (r > 1) qs.set('rooms', String(r));
    router.push(`${action}?${qs.toString()}`);
    setTimeout(() => setBusy(false), 1500);
  };

  const options = [...cities]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => ({ value: c.id, label: `${c.name}, ${c.countryCode}` }));

  return (
    <form
      onSubmit={submit}
      // Works before the JavaScript has loaded too: a plain GET with the same names
      action={action}
      method="get"
      aria-label="Search hotels"
      className={cn('rounded-2xl border border-ink-100 bg-white shadow-sm', compact ? 'p-4' : 'p-5')}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
        <Field label="City" htmlFor="hsf-city" className="sm:col-span-2 lg:col-span-3">
          <Select id="hsf-city" name="city" required value={city} onChange={(e) => setCity(e.target.value)} options={options} placeholder="Where are you staying?" />
        </Field>
        <Field label="Check-in" htmlFor="hsf-in" className="lg:col-span-2">
          <Input
            id="hsf-in"
            name="checkIn"
            type="date"
            required
            min={today}
            value={checkIn}
            onChange={(e) => {
              const v = e.target.value;
              setCheckIn(v);
              if (v && (!checkOut || checkOut <= v)) setCheckOut(addDays(v, 1));
            }}
          />
        </Field>
        <Field label="Check-out" htmlFor="hsf-out" className="lg:col-span-2">
          <Input
            id="hsf-out"
            name="checkOut"
            type="date"
            required
            min={checkIn ? addDays(checkIn, 1) : addDays(today, 1)}
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
          />
        </Field>
        <Field label="Guests" htmlFor="hsf-guests" className="lg:col-span-1">
          <Input id="hsf-guests" name="guests" type="number" inputMode="numeric" min={1} max={100} required value={guests} onChange={(e) => setGuests(e.target.value)} />
        </Field>
        <Field label="Rooms" htmlFor="hsf-rooms" className="lg:col-span-1">
          <Input id="hsf-rooms" name="rooms" type="number" inputMode="numeric" min={1} max={10} required value={rooms} onChange={(e) => setRooms(e.target.value)} />
        </Field>
        <Button type="submit" size="lg" loading={busy} className="sm:col-span-2 lg:col-span-3">
          {submitLabel}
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
