'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Money } from '@/components/ui/Money';
import { Spinner } from '@/components/ui/Spinner';
import { Alert } from '@/components/ui/States';
import { ChangeFlightPayment } from '@/components/flight-bookings/ChangeFlightPayment';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { BookedFlight, PassengerCounts } from '@/lib/flight-bookings';
import { timeOf, type FlightDetails, type FlightResult, type FlightSearchResponse } from '@/lib/flights';
import { cn } from '@/lib/cn';

/**
 * FLT-27 (bonus): move one flight of a paid booking to another flight of the same airline,
 * same route and cabin. Same fare: just change. Cheaper: change and get the difference back on the card.
 * Pricier: pay the difference with Stripe first (ChangeFlightPayment); the change is applied when Stripe
 * confirms it. Seats move automatically and the e-ticket is updated.
 */
export function ChangeFlight({ bookingId, flight, counts }: { bookingId: string; flight: BookedFlight; counts: PassengerCounts }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<FlightDetails | null>(null);
  const [date, setDate] = useState('');
  const [results, setResults] = useState<FlightResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** Pricier flight chosen: show the card form */
  const [paying, setPaying] = useState(false);

  const search = async (d: string, base: FlightDetails) => {
    setLoading(true);
    setError(null);
    setChosen(null);
    try {
      const r = await apiClient<FlightSearchResponse>('/flights/search', {
        query: {
          from: base.departure.airport,
          to: base.arrival.airport,
          departureDate: d,
          adults: counts.adults,
          children: counts.children,
          infants: counts.infants,
          cabinClass: flight.cabinClass,
          airlineId: base.airline.id,
          limit: 50,
        },
        noRedirect: true,
      });
      setResults(r.outbound.items.filter((f) => f.id !== flight.flightId && f.airline.id === base.airline.id));
    } catch (err) {
      setResults([]);
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  };

  const start = async () => {
    setOpen(true);
    setPaying(false);
    setResults(null);
    setError(null);
    try {
      const base = current ?? (await apiClient<FlightDetails>(`/flights/${flight.flightId}`, { noRedirect: true }));
      setCurrent(base);
      const d = (base.departure.localTime ?? flight.departureUtc).slice(0, 10);
      setDate(d);
      await search(d, base);
    } catch (err) {
      setError(messageOf(err));
    }
  };

  const chosenFlight = results?.find((r) => r.id === chosen) ?? null;
  const difference = chosenFlight ? Math.round((chosenFlight.pricing.totalPrice - flight.fareAmount) * 100) / 100 : 0;

  const change = async () => {
    if (!chosen) return;
    if (difference > 0) {
      setPaying(true);
      return;
    }
    setSaving(true);
    try {
      await apiClient(`/flight-bookings/${bookingId}/change-flight`, {
        method: 'PATCH',
        json: { currentFlightId: flight.flightId, newFlightId: chosen },
      });
      toast.success(
        difference < 0
          ? `Flight changed. The cheaper fare's difference (${difference * -1} USD) is refunded to your card.`
          : 'Flight changed. Your e-ticket is updated.',
      );
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button size="sm" variant="secondary" onClick={start}>Change flight</Button>
      <Modal
        open={open}
        onClose={() => !saving && !paying && setOpen(false)}
        title={paying && chosenFlight ? `Pay the difference for ${chosenFlight.flightNumber}` : `Change ${flight.flightNumber}`}
        size="lg"
        footer={
          paying ? undefined : (
            <>
              <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
              <Button onClick={change} loading={saving} disabled={!chosen}>
                {!chosen ? 'Change to this flight' : difference > 0 ? 'Continue to payment' : difference < 0 ? 'Change and get the difference back' : 'Change to this flight'}
              </Button>
            </>
          )
        }
      >
        {paying && chosenFlight ? (
          <ChangeFlightPayment
            bookingId={bookingId}
            currentFlightId={flight.flightId}
            newFlightId={chosenFlight.id}
            newFlightNumber={chosenFlight.flightNumber}
            difference={difference}
            onBack={() => setPaying(false)}
            onDone={() => {
              toast.success(`Flight changed to ${chosenFlight.flightNumber}. Your e-ticket is updated.`);
              setPaying(false);
              setOpen(false);
              router.refresh();
            }}
          />
        ) : (
        <>
        <p className="text-sm text-ink-700">
          You can move to another flight of the same airline on {flight.route.replace('-', ' → ')} in {flight.cabinClass.replace('_', ' ')}. You paid{' '}
          <Money amount={flight.fareAmount} /> for this flight: a cheaper flight refunds the difference to your card, a more expensive one asks you to
          pay the difference.
        </p>
        <div className="mt-4 flex items-end gap-2">
          <Field label="Date (local)" htmlFor={`cf-date-${flight.flightId}`}>
            <Input id={`cf-date-${flight.flightId}`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Button variant="secondary" onClick={() => current && date && search(date, current)} disabled={!current || !date || loading}>
            Search
          </Button>
        </div>
        <div className="mt-4">
          {error && <Alert kind="error">{error}</Alert>}
          {loading || results === null ? (
            !error && (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            )
          ) : results.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-500">No other flights of this airline on that day. Try another date.</p>
          ) : (
            <ul className="space-y-2" role="radiogroup" aria-label="Other flights">
              {results.map((r) => {
                const diff = Math.round((r.pricing.totalPrice - flight.fareAmount) * 100) / 100;
                return (
                  <li key={r.id}>
                    <label
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3',
                        chosen === r.id ? 'border-brand-600 bg-brand-50' : 'border-ink-100 bg-white hover:border-ink-200',
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          suppressHydrationWarning
                          type="radio"
                          name={`cf-${flight.flightId}`}
                          checked={chosen === r.id}
                          onChange={() => setChosen(r.id)}
                          className="accent-brand-600"
                        />
                        <span>
                          <span className="block font-semibold text-ink-900">
                            {r.flightNumber} {timeOf(r.departure.localTime)} → {timeOf(r.arrival.localTime)}
                          </span>
                          <span className="text-xs text-ink-500">{r.pricing.seatsLeft} seats left</span>
                        </span>
                      </span>
                      <span className="text-right text-sm">
                        <Money amount={r.pricing.totalPrice} className="font-semibold" />
                        <span className={cn('block text-xs', diff > 0 ? 'text-amber-700' : diff < 0 ? 'text-emerald-700' : 'text-ink-500')}>
                          {diff > 0 ? <>pay <Money amount={diff} /> more</> : diff < 0 ? <><Money amount={-diff} /> back</> : 'same fare'}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        </>
        )}
      </Modal>
    </>
  );
}
