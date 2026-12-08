'use client';

import Link from 'next/link';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Field';
import { HoldCountdown } from '@/components/ui/HoldCountdown';
import { Money } from '@/components/ui/Money';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import {
  PASSENGER_LABELS,
  checkoutHref,
  routeLabel,
  type FlightBooking,
  type PassengerInput,
  type PassengerType,
  formatUtc,
} from '@/lib/flight-bookings';
import { CABIN_LABELS } from '@/lib/flights';
import { formatDate, formatMoney } from '@/lib/format';

interface Baggage {
  flightNumber: string;
  extraBagPrice: number;
  maxExtraBags: number;
}

const PASSPORT = /^[A-Za-z0-9]{5,20}$/;
const AGE_HINT: Record<PassengerType, string> = {
  adult: '12 years or older on the day of the outbound flight',
  child: '2 to 11 years on the day of the outbound flight',
  infant: 'Under 2 years on the day of the outbound flight (travels on an adult’s lap)',
};

type Draft = PassengerInput & { type: PassengerType; extraBags: number };

/** One empty row per held passenger: adults, then children, then infants */
function emptyRows(b: FlightBooking): Draft[] {
  const rows: Draft[] = [];
  const add = (n: number, type: PassengerType) => {
    for (let i = 0; i < n; i++)
      rows.push({
        type,
        firstName: '',
        lastName: '',
        dateOfBirth: '',
        passportNumber: '',
        extraBags: 0,
      });
  };
  add(b.passengerCounts.adults, 'adult');
  add(b.passengerCounts.children, 'child');
  add(b.passengerCounts.infants, 'infant');
  return rows;
}

function rowsFrom(b: FlightBooking): Draft[] {
  if (!b.detailsComplete) return emptyRows(b);
  return b.passengers.map((p) => ({
    type: p.type,
    firstName: p.firstName,
    lastName: p.lastName,
    dateOfBirth: p.dateOfBirth.slice(0, 10),
    passportNumber: p.passportNumber ?? '',
    extraBags: p.extraBags,
  }));
}

/** Age in whole years on a given day */
function ageOn(dob: string, day: string): number {
  const [y1, m1, d1] = dob.split('-').map(Number);
  const [y2, m2, d2] = day.split('-').map(Number);
  return y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0);
}

function typeFromAge(age: number): PassengerType {
  return age < 2 ? 'infant' : age < 12 ? 'child' : 'adult';
}

/**
 * FLT-22 step 2 (client: form + live hold timer).
 * Fills in the passengers with POST /api/flight-bookings, then shows the review and "Continue to payment".
 */
export function PassengerStep({ initial, baggage, outboundDate }: { initial: FlightBooking; baggage: Baggage[]; outboundDate: string }) {
  const [booking, setBooking] = useState(initial);
  const [rows, setRows] = useState<Draft[]>(() => rowsFrom(initial));
  const [editing, setEditing] = useState(!initial.detailsComplete);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(() => !initial.holdExpiresAt || new Date(initial.holdExpiresAt).getTime() <= Date.now());
  const onExpire = useCallback(() => setExpired(true), []);

  // A passenger may add at most the smallest limit of all flights; each bag is charged on every flight
  const maxBags = Math.min(...baggage.map((b) => b.maxExtraBags));
  const bagPrice = baggage.reduce((sum, b) => sum + b.extraBagPrice, 0);
  const fare = booking.flights.reduce((sum, f) => sum + f.fareAmount, 0);
  const bags = rows.reduce((sum, r) => sum + (r.type === 'infant' ? 0 : r.extraBags), 0);
  const estimate = useMemo(() => Math.round((fare + bags * bagPrice) * 100) / 100, [fare, bags, bagPrice]);

  const set = (i: number, patch: Partial<Draft>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const validate = (): Record<string, string> => {
    const e: Record<string, string> = {};
    const seen = new Map<string, number>();
    const today = new Date().toISOString().slice(0, 10);
    rows.forEach((r, i) => {
      if (!r.firstName.trim()) e[`${i}.firstName`] = 'Enter the first name';
      if (!r.lastName.trim()) e[`${i}.lastName`] = 'Enter the last name';
      if (!r.dateOfBirth) e[`${i}.dateOfBirth`] = 'Enter the date of birth';
      else if (r.dateOfBirth > today) e[`${i}.dateOfBirth`] = 'The date of birth cannot be in the future';
      else if (outboundDate && typeFromAge(ageOn(r.dateOfBirth, outboundDate)) !== r.type)
        e[`${i}.dateOfBirth`] =
          `This date makes the passenger ${PASSENGER_LABELS[typeFromAge(ageOn(r.dateOfBirth, outboundDate))].toLowerCase()}, but the seat was held for ${PASSENGER_LABELS[r.type].toLowerCase()}`;
      const passport = r.passportNumber.trim().toUpperCase();
      if (!PASSPORT.test(passport)) e[`${i}.passportNumber`] = '5 to 20 letters and digits';
      else if (seen.has(passport)) e[`${i}.passportNumber`] = `Same number as passenger ${(seen.get(passport) ?? 0) + 1}`;
      else seen.set(passport, i);
    });
    return e;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      setError('Please fix the highlighted fields.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const passengers: PassengerInput[] = rows.map((r) => ({
        firstName: r.firstName.trim(),
        lastName: r.lastName.trim(),
        dateOfBirth: r.dateOfBirth,
        passportNumber: r.passportNumber.trim().toUpperCase(),
        ...(r.type === 'infant' ? {} : { extraBags: r.extraBags }),
      }));
      const updated = await apiClient<FlightBooking>('/flight-bookings', {
        method: 'POST',
        json: { holdId: booking.id, passengers },
      });
      setBooking(updated);
      setRows(rowsFrom(updated));
      setEditing(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (expired) {
    return (
      <Alert kind="error">
        <p className="font-medium">Your {booking.reference} hold has expired and the seats were released.</p>
        <p className="mt-1">Search again to start a new booking. Prices and seats may have changed.</p>
        <Link href="/flights/search" className="mt-2 inline-block font-medium underline">
          Search flights
        </Link>
      </Alert>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="space-y-4">
        {editing ? (
          <form onSubmit={submit} noValidate className="space-y-4">
            {rows.map((r, i) => (
              <Card key={i}>
                <p className="mb-3 text-sm font-semibold text-ink-900">
                  Passenger {i + 1} · {PASSENGER_LABELS[r.type]}
                  <span className="ml-2 font-normal text-ink-500">{AGE_HINT[r.type]}</span>
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="First name (as on passport)" htmlFor={`fn-${i}`} error={errors[`${i}.firstName`]} required>
                    <Input
                      id={`fn-${i}`}
                      value={r.firstName}
                      autoComplete="given-name"
                      maxLength={50}
                      invalid={!!errors[`${i}.firstName`]}
                      onChange={(e) => set(i, { firstName: e.target.value })}
                    />
                  </Field>
                  <Field label="Last name (as on passport)" htmlFor={`ln-${i}`} error={errors[`${i}.lastName`]} required>
                    <Input
                      id={`ln-${i}`}
                      value={r.lastName}
                      autoComplete="family-name"
                      maxLength={50}
                      invalid={!!errors[`${i}.lastName`]}
                      onChange={(e) => set(i, { lastName: e.target.value })}
                    />
                  </Field>
                  <Field label="Date of birth" htmlFor={`dob-${i}`} error={errors[`${i}.dateOfBirth`]} required>
                    <Input
                      id={`dob-${i}`}
                      type="date"
                      value={r.dateOfBirth}
                      max={new Date().toISOString().slice(0, 10)}
                      invalid={!!errors[`${i}.dateOfBirth`]}
                      onChange={(e) => set(i, { dateOfBirth: e.target.value })}
                    />
                  </Field>
                  <Field label="Passport or national ID number" htmlFor={`pp-${i}`} error={errors[`${i}.passportNumber`]} required>
                    <Input
                      id={`pp-${i}`}
                      value={r.passportNumber}
                      maxLength={20}
                      autoCapitalize="characters"
                      invalid={!!errors[`${i}.passportNumber`]}
                      onChange={(e) => set(i, { passportNumber: e.target.value })}
                    />
                  </Field>
                  {r.type !== 'infant' && (
                    <Field
                      label="Extra checked bags"
                      htmlFor={`bags-${i}`}
                      hint={maxBags > 0 ? `${formatMoney(bagPrice)} per bag for the whole trip` : 'This airline does not sell extra bags'}
                    >
                      <Select
                        id={`bags-${i}`}
                        value={String(r.extraBags)}
                        disabled={maxBags <= 0}
                        options={Array.from({ length: Math.max(0, maxBags) + 1 }, (_, n) => ({ value: String(n), label: String(n) }))}
                        onChange={(e) => set(i, { extraBags: Number(e.target.value) })}
                      />
                    </Field>
                  )}
                </div>
              </Card>
            ))}
            {error && <Alert kind="error">{error}</Alert>}
            <div className="flex flex-wrap justify-end gap-2">
              {booking.detailsComplete && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setRows(rowsFrom(booking));
                    setErrors({});
                    setError(null);
                    setEditing(false);
                  }}
                >
                  Cancel changes
                </Button>
              )}
              <Button type="submit" size="lg" loading={busy}>
                Save passengers & review
              </Button>
            </div>
          </form>
        ) : (
          <>
            <Alert kind="success">Passenger details saved. Check everything below, then continue to payment.</Alert>
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold text-ink-900">Passengers</h2>
                <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
                  Edit
                </Button>
              </div>
              <ul className="divide-y divide-ink-100 text-sm">
                {booking.passengers.map((p, i) => (
                  <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
                    <span className="font-medium text-ink-900">
                      {p.firstName} {p.lastName} <span className="font-normal text-ink-500">· {PASSENGER_LABELS[p.type]}</span>
                    </span>
                    <span className="text-ink-600">
                      Born {formatDate(p.dateOfBirth)} · ID {p.passportNumber} · {p.extraBags} extra bag{p.extraBags === 1 ? '' : 's'}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Card>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink-900">Your trip</h2>
            {booking.holdExpiresAt && <HoldCountdown expiresAt={booking.holdExpiresAt} onExpire={onExpire} />}
          </div>
          <ul className="space-y-2 text-sm">
            {booking.flights.map((f) => (
              <li key={f.flightId}>
                <p className="font-medium text-ink-900">
                  {f.flightNumber} · {routeLabel(f.route)}
                </p>
                <p className="text-ink-500">
                  {formatUtc(f.departureUtc)} · {CABIN_LABELS[f.cabinClass]}
                </p>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1 border-t border-ink-100 pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-500">Fares</dt>
              <dd>
                <Money amount={fare} />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-500">Extra bags</dt>
              <dd>
                <Money amount={editing ? bags * bagPrice : booking.flights.reduce((s, f) => s + f.baggageAmount, 0)} />
              </dd>
            </div>
            <div className="flex justify-between border-t border-ink-100 pt-2 text-base font-semibold text-ink-900">
              <dt>Total</dt>
              <dd>
                <Money amount={editing ? estimate : booking.totalAmount} />
              </dd>
            </div>
          </dl>
          {!editing && (
            <ButtonLink href={checkoutHref(booking.id)} size="lg" className="mt-4 w-full justify-center">
              Continue to payment
            </ButtonLink>
          )}
        </Card>
        <p className="text-xs text-ink-500">
          Your seats are held until the timer runs out. You can also finish this booking later from{' '}
          <Link href={`/account/flights/${booking.id}`} className="underline">
            My flights
          </Link>{' '}
          while the hold lasts.
        </p>
      </aside>
    </div>
  );
}
