'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Airport, Attraction, City, Country } from '@/lib/reference';
import { SearchSelect, type PickerOption, type SearchSelectProps } from './SearchSelect';

/**
 * Shared pickers for the official reference data (Member 2). Use them in any form:
 *
 *   <Field label="From" htmlFor="from"><AirportPicker id="from" value={from} onChange={setFrom} required /></Field>
 *   <CityPicker value={city} onChange={setCity} country="EG" />      // country is optional
 *   <CountryPicker value={country} onChange={setCountry} />
 *   <CurrencyPicker value={currency} onChange={setCurrency} />
 *   <AttractionPicker city={cityId} value={attractionId} onChange={setAttractionId} />
 *
 * Each picker loads its list from the backend once per page (shared by every picker on it).
 * A server page that already has the list can pass it as `options` to skip that request.
 * The value is always the backend's id: IATA code, city id ("cairo"), country code ("EG"),
 * currency code ("EGP") or attraction id.
 */

type CommonProps = Omit<SearchSelectProps, 'options' | 'loading'>;

// ---------- loading, with one request per list per page ----------

const cache = new Map<string, Promise<unknown>>();

function loadList<T>(path: string): Promise<T> {
  let p = cache.get(path) as Promise<T> | undefined;
  if (!p) {
    p = fetch(`/api${path}`, { credentials: 'include' }).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${path}`);
      return r.json() as Promise<T>;
    });
    // a failed request can be tried again on the next render
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p;
}

/** The list at `path`, or `given` when the page already passed it. `path` null = nothing to load yet. */
function useList<T>(path: string | null, given?: T[]): { items: T[]; loading: boolean; failed: boolean } {
  const [state, setState] = useState<{ path: string | null; items: T[]; failed: boolean }>({ path: null, items: [], failed: false });
  useEffect(() => {
    if (given || !path) return;
    let live = true;
    loadList<T[]>(path)
      .then((items) => live && setState({ path, items, failed: false }))
      .catch(() => live && setState({ path, items: [], failed: true }));
    return () => {
      live = false;
    };
  }, [path, given]);
  if (given) return { items: given, loading: false, failed: false };
  const ready = state.path === path;
  return { items: ready ? state.items : [], loading: Boolean(path) && !ready, failed: ready && state.failed };
}

function Failed() {
  return (
    <p role="alert" className="mt-1 text-xs text-red-600">
      The list could not be loaded. Is the backend running?
    </p>
  );
}

// ---------- pickers ----------

/** Airports with their IATA code; search by code, name or city. Value: IATA code ("CAI"). */
export function AirportPicker({
  options,
  exclude,
  placeholder = 'Airport',
  ...rest
}: CommonProps & { options?: Airport[]; /** hide this airport, e.g. the one chosen in "From" */ exclude?: string }) {
  const { items, loading, failed } = useList<Airport>('/airports', options);
  const opts = useMemo<PickerOption[]>(
    () =>
      items
        .filter((a) => a.iataCode !== exclude)
        .map((a) => ({ value: a.iataCode, label: `${a.iataCode} – ${a.name}`, hint: a.countryCode, keywords: `${a.cityId ?? ''} ${a.timeZone}` })),
    [items, exclude],
  );
  return (
    <>
      <SearchSelect {...rest} options={opts} loading={loading} placeholder={placeholder} />
      {failed && <Failed />}
    </>
  );
}

/** Cities, optionally only those of one country. Value: city id ("cairo"). */
export function CityPicker({
  options,
  country,
  placeholder = 'City',
  ...rest
}: CommonProps & { options?: City[]; /** country code, e.g. "EG" */ country?: string }) {
  const { items, loading, failed } = useList<City>(country ? `/cities?country=${encodeURIComponent(country)}` : '/cities', options);
  const opts = useMemo<PickerOption[]>(
    () =>
      items
        .filter((c) => !country || c.countryCode === country.toUpperCase())
        .map((c) => ({ value: c.id, label: c.name, hint: c.countryCode })),
    [items, country],
  );
  return (
    <>
      <SearchSelect {...rest} options={opts} loading={loading} placeholder={placeholder} />
      {failed && <Failed />}
    </>
  );
}

/** Countries. Value: country code ("EG"). */
export function CountryPicker({ options, placeholder = 'Country', ...rest }: CommonProps & { options?: Country[] }) {
  const { items, loading, failed } = useList<Country>('/countries', options);
  const opts = useMemo<PickerOption[]>(() => items.map((c) => ({ value: c.code, label: c.name, hint: c.code, keywords: c.currency })), [items]);
  return (
    <>
      <SearchSelect {...rest} options={opts} loading={loading} placeholder={placeholder} />
      {failed && <Failed />}
    </>
  );
}

/**
 * The currencies of Countries.csv (the only ones the backend accepts), with the countries that
 * use them, e.g. "EGP · Egypt". Value: currency code ("EGP").
 */
export function CurrencyPicker({ options, placeholder = 'Currency', ...rest }: CommonProps & { options?: Country[] }) {
  const { items, loading, failed } = useList<Country>('/countries', options);
  const opts = useMemo<PickerOption[]>(() => {
    const byCode = new Map<string, string[]>();
    for (const c of items) byCode.set(c.currency, [...(byCode.get(c.currency) ?? []), c.name]);
    // EGP is the platform currency (PAY-04), so it is always offered
    if (!byCode.has('EGP')) byCode.set('EGP', ['Egyptian pound']);
    if (!byCode.has('USD')) byCode.set('USD', ['US dollar']);
    return [...byCode.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([code, names]) => ({ value: code, label: code, hint: names.join(', '), keywords: names.join(' ') }));
  }, [items]);
  return (
    <>
      <SearchSelect {...rest} options={opts} loading={loading} placeholder={placeholder} />
      {failed && <Failed />}
    </>
  );
}

/** Attractions of one city (or all, without `city`). Value: attraction id. */
export function AttractionPicker({
  options,
  city,
  placeholder,
  ...rest
}: CommonProps & { options?: Attraction[]; /** city id, e.g. "cairo" */ city?: string }) {
  const { items, loading, failed } = useList<Attraction>(city ? `/attractions?city=${encodeURIComponent(city)}` : '/attractions', options);
  const opts = useMemo<PickerOption[]>(
    () => items.filter((a) => !city || a.cityId === city.toLowerCase()).map((a) => ({ value: a.id, label: a.name, keywords: a.cityId })),
    [items, city],
  );
  return (
    <>
      <SearchSelect
        {...rest}
        options={opts}
        loading={loading}
        placeholder={placeholder ?? (city && !loading && opts.length === 0 ? 'No attractions in this city' : 'Attraction')}
      />
      {failed && <Failed />}
    </>
  );
}
