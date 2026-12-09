'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Money } from '@/components/ui/Money';
import { Spinner } from '@/components/ui/Spinner';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { BookedFlight, PassengerCounts } from '@/lib/flight-bookings';
import { timeOf, type FlightDetails, type FlightResult, type FlightSearchResponse } from '@/lib/flights';
import { cn } from '@/lib/cn';

/**
 * FLT-27 (bonus): move one flight of a paid booking to another flight of the same airline,
 * same route and cabin. The new fare for the same passengers must not be higher than what was paid
 * (the backend checks it too); seats move automatically and the e-ticket is updated.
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

  const change = async () => {
    if (!chosen) return;
    setSaving(true);
    try {
      await apiClient(`/flight-bookings/${bookingId}/change-flight`, {
        method: 'PATCH',
        json: { currentFlightId: flight.flightId, newFlightId: chosen },
      });
      toast.success('Flight changed. Your e-ticket is updated.');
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
        onClose={() => !saving && setOpen(false)}
        title={`Change ${flight.flightNumber}`}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={change} loading={saving} disabled={!chosen}>Change to this flight</Button>
          </>
        }
      >
        <p className="text-sm text-ink-700">
          You can move to another flight of the same airline on {flight.route.replace('-', ' → ')} in {flight.cabinClass.replace('_', ' ')}, if it costs the
          same or less than the <Money amount={flight.fareAmount} /> you paid. A more expensive flight needs a cancellation and a new booking.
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
                const tooExpensive = r.pricing.totalPrice > flight.fareAmount + 0.001;
                return (
                  <li key={r.id}>
                    <label
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3',
                        chosen === r.id ? 'border-brand-600 bg-brand-50' : 'border-ink-100 bg-white hover:border-ink-200',
                        tooExpensive && 'cursor-not-allowed opacity-50',
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          suppressHydrationWarning
                          type="radio"
                          name={`cf-${flight.flightId}`}
                          disabled={tooExpensive}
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
                        {tooExpensive && <span className="block text-xs text-red-700">costs more</span>}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Modal>
    </>
  );
}
