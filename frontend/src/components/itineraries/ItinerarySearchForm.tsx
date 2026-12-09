'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { CityPicker, CountryPicker } from '@/components/pickers';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { LIMITS } from '@/lib/itineraries';

export interface ItinerarySearchParams {
  keyword: string;
  country: string;
  city: string;
  minDays: string;
  maxDays: string;
}

/**
 * ITN-21: search public itineraries by keyword, country, city and length. It only builds the
 * link /itineraries?keyword=&country=&city=&minDays=&maxDays= (bookmarkable); the search runs on the server.
 */
export function ItinerarySearchForm({ initial }: { initial: ItinerarySearchParams }) {
  const router = useRouter();
  const [keyword, setKeyword] = useState(initial.keyword);
  const [country, setCountry] = useState(initial.country);
  const [city, setCity] = useState(initial.city);
  const [minDays, setMinDays] = useState(initial.minDays);
  const [maxDays, setMaxDays] = useState(initial.maxDays);
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const min = minDays ? Number(minDays) : undefined;
    const max = maxDays ? Number(maxDays) : undefined;
    for (const n of [min, max]) {
      if (n !== undefined && (!Number.isInteger(n) || n < 1 || n > LIMITS.days)) {
        return setError(`Days must be whole numbers from 1 to ${LIMITS.days}`);
      }
    }
    if (min !== undefined && max !== undefined && min > max) return setError('The minimum cannot be more than the maximum');
    setError(null);
    const qs = new URLSearchParams();
    if (keyword.trim()) qs.set('keyword', keyword.trim());
    if (country) qs.set('country', country);
    if (city) qs.set('city', city);
    if (min !== undefined) qs.set('minDays', String(min));
    if (max !== undefined) qs.set('maxDays', String(max));
    const s = qs.toString();
    router.push(s ? `/itineraries?${s}` : '/itineraries');
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Field label="Keyword" htmlFor="its-keyword">
          <Input id="its-keyword" value={keyword} maxLength={100} placeholder="Title, country or city" onChange={(e) => setKeyword(e.target.value)} />
        </Field>
        <Field label="Country" htmlFor="its-country">
          <CountryPicker
            id="its-country"
            value={country}
            clearable
            placeholder="Any country"
            onChange={(c) => {
              setCountry(c);
              // the chosen city must be in the chosen country
              setCity('');
            }}
          />
        </Field>
        <Field label="City" htmlFor="its-city">
          <CityPicker id="its-city" value={city} clearable placeholder="Any city" country={country || undefined} onChange={setCity} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[8rem_8rem_auto] sm:items-end">
        <Field label="Min days" htmlFor="its-min">
          <Input id="its-min" type="number" min={1} max={LIMITS.days} value={minDays} onChange={(e) => setMinDays(e.target.value)} />
        </Field>
        <Field label="Max days" htmlFor="its-max">
          <Input id="its-max" type="number" min={1} max={LIMITS.days} value={maxDays} onChange={(e) => setMaxDays(e.target.value)} />
        </Field>
        <Button type="submit" className="col-span-2 sm:col-span-1 sm:w-fit">Search</Button>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </form>
  );
}
