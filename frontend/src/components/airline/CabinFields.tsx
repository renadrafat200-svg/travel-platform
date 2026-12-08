'use client';

import { Field, Input, Select } from '@/components/ui/Field';
import { CABIN_CLASSES, CABIN_LABELS, type CabinClass } from '@/lib/flights';

/** One cabin while it is being typed (strings, like the inputs) */
export interface CabinDraft {
  cabinClass: CabinClass;
  totalSeats: string;
  price: string;
  freeBags: string;
  maxBagWeightKg: string;
}

export const emptyCabin = (cabinClass: CabinClass = 'economy'): CabinDraft => ({
  cabinClass,
  totalSeats: '',
  price: '',
  freeBags: '1',
  maxBagWeightKg: '23',
});

/** Same rules as the backend (FLT-04): seats 1–1000 whole, price > 0 (2 decimals), bags 0–10, weight 1–100 kg */
export function cabinError(c: CabinDraft, { requireAll = true } = {}): string | null {
  const label = CABIN_LABELS[c.cabinClass];
  const seats = Number(c.totalSeats);
  const price = Number(c.price);
  const bags = Number(c.freeBags);
  const kg = Number(c.maxBagWeightKg);
  if (requireAll || c.totalSeats !== '') {
    if (!Number.isInteger(seats) || seats < 1 || seats > 1000) return `${label}: seats must be a whole number from 1 to 1000`;
  }
  if (requireAll || c.price !== '') {
    if (!(price > 0) || price > 100000) return `${label}: the price must be more than 0`;
    if (!/^\d+(\.\d{1,2})?$/.test(c.price.trim())) return `${label}: the price can have at most 2 decimals`;
  }
  if (!Number.isInteger(bags) || bags < 0 || bags > 10) return `${label}: free bags must be a whole number from 0 to 10`;
  if (!(kg >= 1 && kg <= 100)) return `${label}: the bag weight must be between 1 and 100 kg`;
  return null;
}

export function cabinPayload(c: CabinDraft) {
  return {
    cabinClass: c.cabinClass,
    totalSeats: Number(c.totalSeats),
    price: Number(c.price),
    freeBags: Number(c.freeBags),
    maxBagWeightKg: Number(c.maxBagWeightKg),
  };
}

/**
 * The inputs of one cabin. `classes` limits which cabin classes can be picked
 * (a flight has at most one cabin of each class). `lockClass` hides the class picker when editing.
 */
export function CabinFields({
  value,
  onChange,
  idPrefix,
  classes = CABIN_CLASSES,
  lockClass,
  minSeats,
}: {
  value: CabinDraft;
  onChange: (next: CabinDraft) => void;
  idPrefix: string;
  classes?: CabinClass[];
  lockClass?: boolean;
  /** seats already sold or held: the total cannot go below it */
  minSeats?: number;
}) {
  const set = (k: keyof CabinDraft) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {!lockClass && (
        <Field label="Cabin class" htmlFor={`${idPrefix}-class`}>
          <Select
            id={`${idPrefix}-class`}
            value={value.cabinClass}
            onChange={set('cabinClass')}
            options={classes.map((c) => ({ value: c, label: CABIN_LABELS[c] }))}
          />
        </Field>
      )}
      <Field
        label="Seats"
        htmlFor={`${idPrefix}-seats`}
        required
        hint={minSeats ? `At least ${minSeats} (already taken)` : undefined}
      >
        <Input
          id={`${idPrefix}-seats`}
          type="number"
          min={Math.max(1, minSeats ?? 1)}
          max={1000}
          step={1}
          required
          value={value.totalSeats}
          onChange={set('totalSeats')}
        />
      </Field>
      <Field label="Fare (USD)" htmlFor={`${idPrefix}-price`} required hint="Adults and children; infants pay 10%">
        <Input id={`${idPrefix}-price`} type="number" min={0.01} step={0.01} required value={value.price} onChange={set('price')} />
      </Field>
      <Field label="Free bags per passenger" htmlFor={`${idPrefix}-bags`}>
        <Input id={`${idPrefix}-bags`} type="number" min={0} max={10} step={1} required value={value.freeBags} onChange={set('freeBags')} />
      </Field>
      <Field label="Max kg per bag" htmlFor={`${idPrefix}-kg`}>
        <Input id={`${idPrefix}-kg`} type="number" min={1} max={100} step={0.5} required value={value.maxBagWeightKg} onChange={set('maxBagWeightKg')} />
      </Field>
    </div>
  );
}
