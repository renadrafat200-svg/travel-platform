import type { ReactNode } from 'react';
import { Money } from '@/components/ui/Money';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { dayShift, formatDuration, timeOf, type Flight, type FlightPoint } from '@/lib/flights';

/** Departure or arrival: local time, airport and its UTC offset (never converted to the visitor's zone) */
function Point({ point, align, shift }: { point: FlightPoint; align: 'left' | 'right'; shift?: number }) {
  return (
    <div className={cn('min-w-0', align === 'right' && 'text-right')}>
      <p className="text-2xl font-semibold text-slate-900 tabular-nums">
        {timeOf(point.localTime)}
        {shift ? <sup className="ml-0.5 text-xs font-medium text-amber-700" title="Arrives on a later local day">+{shift}</sup> : null}
      </p>
      <p className="text-sm font-medium text-slate-800">{point.airport}</p>
      <p className="truncate text-xs text-slate-500" title={point.airportName}>
        {point.localTime ? formatDate(point.localTime.slice(0, 10)) : ''} · {point.utcOffset ?? point.timeZone}
      </p>
    </div>
  );
}

/** 09:30 CAI ——— 2h 15m ——— 13:45 DXB */
export function FlightTimeline({ flight }: { flight: Flight }) {
  const shift = dayShift(flight.departure.localTime, flight.arrival.localTime);
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
      <Point point={flight.departure} align="left" />
      <div className="flex w-28 flex-col items-center text-xs text-slate-500 sm:w-40">
        <span>{formatDuration(flight.durationMinutes)}</span>
        <span className="relative my-1 block h-px w-full bg-slate-300" aria-hidden>
          <span className="absolute top-1/2 right-0 -translate-y-1/2 text-slate-400">✈</span>
        </span>
        <span>Direct</span>
      </div>
      <Point point={flight.arrival} align="right" shift={shift} />
    </div>
  );
}

/** One flight in a list. `price` is the total for the whole group; `actions` are the buttons on the right. */
export function FlightCard({
  flight,
  price,
  note,
  actions,
  selected,
}: {
  flight: Flight;
  price?: { total: number; currency: string; perAdult?: number };
  note?: ReactNode;
  actions?: ReactNode;
  selected?: boolean;
}) {
  return (
    <article
      className={cn(
        'rounded-xl border bg-white p-4 shadow-sm sm:p-5',
        selected ? 'border-brand-500 ring-2 ring-brand-500/30' : 'border-slate-200',
      )}
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <div className="md:w-40 md:shrink-0">
          <p className="font-semibold text-slate-900">{flight.airline.name ?? 'Airline'}</p>
          <p className="text-sm text-slate-500">
            {flight.flightNumber}
            {flight.status !== 'scheduled' && <StatusBadge status={flight.status} className="ml-2" />}
          </p>
        </div>
        <div className="flex-1">
          <FlightTimeline flight={flight} />
        </div>
        {(price || actions) && (
          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3 md:w-48 md:flex-col md:items-end md:border-t-0 md:border-l md:pt-0 md:pl-5">
            {price && (
              <div className="md:text-right">
                <Money amount={price.total} currency={price.currency} className="text-xl font-bold text-slate-900" />
                <p className="text-xs text-slate-500">
                  total{price.perAdult !== undefined && <> · <Money amount={price.perAdult} currency={price.currency} /> per adult</>}
                </p>
              </div>
            )}
            {actions && <div className="flex gap-2 md:flex-col md:items-stretch">{actions}</div>}
          </div>
        )}
      </div>
      {note && <div className="mt-3 text-xs text-slate-600">{note}</div>}
    </article>
  );
}