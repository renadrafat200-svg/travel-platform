'use client';

import { useEffect, useState } from 'react';
import { CountryPicker } from '@/components/pickers';
import { LIMITS } from '@/lib/itineraries';
import type { Country } from '@/lib/reference';

let countryNames: Promise<Map<string, string>> | null = null;

/** Country code -> name, loaded once per page (only to label the chips) */
function loadCountryNames(): Promise<Map<string, string>> {
  countryNames ??= fetch('/api/countries')
    .then((r) => (r.ok ? (r.json() as Promise<Country[]>) : []))
    .then((list) => new Map(list.map((c) => [c.code, c.name])))
    .catch(() => {
      countryNames = null;
      return new Map<string, string>();
    });
  return countryNames;
}

/**
 * Several countries with Malak's <CountryPicker> (one at a time): each pick is added to the
 * list and shown as a chip with a remove button.
 */
export function CountriesField({
  id,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  value: string[];
  onChange: (codes: string[]) => void;
  invalid?: boolean;
}) {
  // the picker is cleared after every pick, so the same field adds the next country
  const [pick, setPick] = useState('');
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const full = value.length >= LIMITS.countries;

  useEffect(() => {
    let live = true;
    void loadCountryNames().then((m) => live && setNames(m));
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="space-y-2">
      <CountryPicker
        id={id}
        value={pick}
        invalid={invalid}
        disabled={full}
        placeholder={full ? `At most ${LIMITS.countries} countries` : value.length ? 'Add another country' : 'Choose a country'}
        onChange={(code) => {
          setPick('');
          if (code && !value.includes(code)) onChange([...value, code]);
        }}
      />
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Chosen countries">
          {value.map((code) => (
            <li key={code} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pr-1 pl-3 text-sm font-medium text-brand-800">
              {names.get(code) ?? code}
              <button
                type="button"
                suppressHydrationWarning
                onClick={() => onChange(value.filter((c) => c !== code))}
                aria-label={`Remove ${names.get(code) ?? code}`}
                className="flex h-5 w-5 items-center justify-center rounded-full text-xs text-brand-700 hover:bg-brand-100"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
