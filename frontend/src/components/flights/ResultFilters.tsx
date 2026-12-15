'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { SORT_OPTIONS } from '@/lib/flights';

/**
 * Filters and sorting of the results (FLT-12, FLT-15). Changes the URL, so the server page
 * searches again; from, to, dates and passengers stay as they are.
 */
export function ResultFilters({ airlines }: { airlines: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [minPrice, setMinPrice] = useState(sp.get('minPrice') ?? '');
  const [maxPrice, setMaxPrice] = useState(sp.get('maxPrice') ?? '');
  const [airlineId, setAirlineId] = useState(sp.get('airlineId') ?? '');
  const [error, setError] = useState<string | null>(null);
  const sort = `${sp.get('sortBy') ?? 'price'}:${sp.get('order') ?? 'asc'}`;

  const push = (changes: Record<string, string>) => {
    const qs = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) qs.set(k, v);
      else qs.delete(k);
    }
    // new results: back to page 1 and forget flights picked from the old list
    qs.delete('page');
    qs.delete('out');
    qs.delete('ret');
    router.push(`${pathname}?${qs.toString()}`, { scroll: false });
  };

  const apply = (e: FormEvent) => {
    e.preventDefault();
    if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
      return setError('The minimum price cannot be higher than the maximum');
    }
    setError(null);
    push({ minPrice, maxPrice, airlineId });
  };

  const clear = () => {
    setMinPrice('');
    setMaxPrice('');
    setAirlineId('');
    setError(null);
    push({ minPrice: '', maxPrice: '', airlineId: '' });
  };

  return (
    <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <Field label="Sort by" htmlFor="rf-sort">
        <Select
          id="rf-sort"
          value={sort}
          options={SORT_OPTIONS}
          onChange={(e) => {
            const [sortBy, order] = e.target.value.split(':');
            push({ sortBy, order });
          }}
        />
      </Field>

      <form onSubmit={apply} className="space-y-4 border-t border-slate-100 pt-4">
        <p className="text-sm font-semibold text-slate-900">Filters</p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Min total (EGP)" htmlFor="rf-min">
            <Input id="rf-min" type="number" min={0} step="1" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
          </Field>
          <Field label="Max total (EGP)" htmlFor="rf-max">
            <Input id="rf-max" type="number" min={0} step="1" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
          </Field>
        </div>
        <Field label="Airline" htmlFor="rf-airline">
          <Select
            id="rf-airline"
            value={airlineId}
            onChange={(e) => setAirlineId(e.target.value)}
            options={airlines.map((a) => ({ value: a.id, label: a.name }))}
            placeholder="All airlines"
          />
        </Field>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" size="sm" className="flex-1">Apply</Button>
          <Button type="button" size="sm" variant="secondary" onClick={clear}>Clear</Button>
        </div>
      </form>
    </div>
  );
}
