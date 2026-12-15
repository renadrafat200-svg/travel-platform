'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';

const SORTS = [
  { value: 'price:asc', label: 'Price: lowest first' },
  { value: 'price:desc', label: 'Price: highest first' },
  { value: 'rating:desc', label: 'Rating: best first' },
];

const RATINGS = [
  { value: '4.5', label: '4.5 and up' },
  { value: '4', label: '4 and up' },
  { value: '3', label: '3 and up' },
  { value: '2', label: '2 and up' },
  { value: '1', label: '1 and up' },
];

/**
 * Filters and sorting of hotel results (HTL-12): price per night of the cheapest qualifying
 * room (inclusive), minimum rating, sort by price or rating. Changes the URL, so the server
 * page searches again; city, dates and guests stay as they are.
 */
export function HotelResultFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [minPrice, setMinPrice] = useState(sp.get('minPrice') ?? '');
  const [maxPrice, setMaxPrice] = useState(sp.get('maxPrice') ?? '');
  const [minRating, setMinRating] = useState(sp.get('minRating') ?? '');
  const [error, setError] = useState<string | null>(null);
  const sort = `${sp.get('sortBy') ?? 'price'}:${sp.get('order') ?? (sp.get('sortBy') === 'rating' ? 'desc' : 'asc')}`;

  const push = (changes: Record<string, string>) => {
    const qs = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) qs.set(k, v);
      else qs.delete(k);
    }
    qs.delete('page');
    router.push(`${pathname}?${qs.toString()}`, { scroll: false });
  };

  const apply = (e: FormEvent) => {
    e.preventDefault();
    if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
      return setError('The minimum price cannot be higher than the maximum');
    }
    setError(null);
    push({ minPrice, maxPrice, minRating });
  };

  const clear = () => {
    setMinPrice('');
    setMaxPrice('');
    setMinRating('');
    setError(null);
    push({ minPrice: '', maxPrice: '', minRating: '' });
  };

  return (
    <div className="space-y-5 rounded-xl border border-ink-100 bg-white p-4 shadow-sm">
      <Field label="Sort by" htmlFor="hrf-sort">
        <Select
          id="hrf-sort"
          value={sort}
          options={SORTS}
          onChange={(e) => {
            const [sortBy, order] = e.target.value.split(':');
            push({ sortBy, order });
          }}
        />
      </Field>

      <form onSubmit={apply} className="space-y-4 border-t border-ink-100 pt-4">
        <p className="text-sm font-semibold text-ink-900">Filters</p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Min EGP / night" htmlFor="hrf-min">
            <Input id="hrf-min" type="number" min={0} step="1" inputMode="numeric" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
          </Field>
          <Field label="Max EGP / night" htmlFor="hrf-max">
            <Input id="hrf-max" type="number" min={0} step="1" inputMode="numeric" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
          </Field>
        </div>
        <Field label="Guest rating" htmlFor="hrf-rating" hint="Hotels without reviews are hidden when you pick a rating">
          <Select id="hrf-rating" value={minRating} onChange={(e) => setMinRating(e.target.value)} options={RATINGS} placeholder="Any rating" />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" size="sm" className="flex-1">
            Apply
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={clear}>
            Clear
          </Button>
        </div>
      </form>
    </div>
  );
}
