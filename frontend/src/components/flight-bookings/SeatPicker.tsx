'use client';

import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { cn } from '@/lib/cn';
import { routeLabel, type SeatsView } from '@/lib/flight-bookings';
import { CABIN_LABELS } from '@/lib/flights';

/** FLT-28: pick a passenger, then click a free seat. Saved at once with PATCH /flight-bookings/:id/seat. */
export function SeatPicker({ bookingId, initial }: { bookingId: string; initial: SeatsView }) {
  const toast = useToast();
  const [view, setView] = useState(initial);
  const [flightIdx, setFlightIdx] = useState(0);
  const flight = view.flights[flightIdx];
  const seated = flight?.myPassengers.filter((p) => p.needsSeat) ?? [];
  const [passenger, setPassenger] = useState<number>(seated[0]?.passenger ?? 1);
  const [busySeat, setBusySeat] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // "12A" → rows of seats grouped by row number, letters in order
  const rows = useMemo(() => {
    const map = new Map<number, { seat: string; free: boolean }[]>();
    for (const s of flight?.seats ?? []) {
      const n = Number.parseInt(s.seat, 10);
      map.set(n, [...(map.get(n) ?? []), s]);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [flight]);

  if (!flight) return <Alert kind="info">This booking has no flights to choose seats on.</Alert>;
  const ownerOf = (seat: string) => flight.myPassengers.find((p) => p.seat === seat);

  const pick = async (seat: string) => {
    setBusySeat(seat);
    setError(null);
    try {
      const next = await apiClient<SeatsView>(`/flight-bookings/${bookingId}/seat`, {
        method: 'PATCH',
        json: { flightId: flight.flightId, passenger, seat },
      });
      setView(next);
      toast.success(`Seat ${seat} saved`);
      // Move on to the next passenger without a seat
      const nextFlight = next.flights[flightIdx];
      const waiting = nextFlight.myPassengers.find((p) => p.needsSeat && !p.seat);
      if (waiting) setPassenger(waiting.passenger);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusySeat(null);
    }
  };

  return (
    <div className="space-y-4">
      {view.flights.length > 1 && (
        <div className="flex gap-2" role="tablist" aria-label="Flights">
          {view.flights.map((f, i) => (
            <button
              key={f.flightId}
              role="tab"
              aria-selected={i === flightIdx}
              onClick={() => {
                setFlightIdx(i);
                setPassenger(f.myPassengers.find((p) => p.needsSeat)?.passenger ?? 1);
              }}
              className={cn(
                'rounded-full px-4 py-1.5 text-sm font-medium',
                i === flightIdx ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-700 hover:bg-ink-200',
              )}
            >
              {f.flightNumber} · {routeLabel(f.route)}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <Card>
          <h2 className="mb-1 text-base font-semibold text-ink-900">Passengers</h2>
          <p className="mb-3 text-xs text-ink-500">
            {CABIN_LABELS[flight.cabinClass]} · {flight.freeSeats} free seats
          </p>
          <ul className="space-y-2">
            {flight.myPassengers.map((p) => (
              <li key={p.passenger}>
                <button
                  disabled={!p.needsSeat}
                  onClick={() => setPassenger(p.passenger)}
                  aria-pressed={p.passenger === passenger}
                  className={cn(
                    'flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm',
                    p.passenger === passenger && p.needsSeat ? 'border-brand-600 bg-brand-50' : 'border-ink-100',
                    !p.needsSeat && 'cursor-default opacity-60',
                  )}
                >
                  <span>{p.name}</span>
                  <span className="font-semibold tabular-nums">{p.needsSeat ? (p.seat ?? '—') : 'Lap'}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="overflow-x-auto">
          <div className="mb-3 flex flex-wrap gap-4 text-xs text-ink-500">
            <Legend className="border-ink-200 bg-white" label="Free" />
            <Legend className="border-ink-200 bg-ink-200" label="Taken" />
            <Legend className="border-brand-600 bg-brand-600" label="Your passengers" />
          </div>
          {error && (
            <div className="mb-3">
              <Alert kind="error">{error}</Alert>
            </div>
          )}
          <div className="space-y-1.5">
            {rows.map(([row, seats]) => (
              <div key={row} className="flex items-center gap-1.5">
                <span className="w-7 text-right text-xs text-ink-400 tabular-nums">{row}</span>
                {seats.map((s, i) => {
                  const owner = ownerOf(s.seat);
                  const aisle = seats.length >= 4 && i === Math.floor(seats.length / 2);
                  return (
                    <button
                      key={s.seat}
                      type="button"
                      title={owner ? `${s.seat}: ${owner.name}` : s.free ? `${s.seat}: free` : `${s.seat}: taken`}
                      aria-label={`Seat ${s.seat}${owner ? `, ${owner.name}` : s.free ? ', free' : ', taken'}`}
                      disabled={(!s.free && !owner) || busySeat !== null || !!owner}
                      onClick={() => pick(s.seat)}
                      className={cn(
                        'h-8 w-8 rounded-md border text-[10px] font-medium',
                        aisle && 'ml-4',
                        owner
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : s.free
                            ? 'border-ink-200 bg-white text-ink-600 hover:border-brand-600 hover:bg-brand-50'
                            : 'cursor-not-allowed border-ink-200 bg-ink-200 text-ink-400',
                        busySeat === s.seat && 'animate-pulse',
                      )}
                    >
                      {s.seat.replace(/^\d+/, '')}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('inline-block h-3.5 w-3.5 rounded border', className)} /> {label}
    </span>
  );
}
