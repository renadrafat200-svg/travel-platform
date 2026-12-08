import { cn } from '@/lib/cn';
import type { CalendarNight } from '@/lib/hotels';
import { NIGHT_LABELS, NIGHT_STYLES } from './CalendarLegend';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** One month of a room's nights in a week grid (HTL-08). `nights` = GET …/calendar for that month. */
export function MonthCalendar({ nights, today }: { nights: CalendarNight[]; today: string }) {
  if (nights.length === 0) return null;
  // Monday-first offset of the 1st of the month
  const first = new Date(`${nights[0].date}T00:00:00Z`).getUTCDay();
  const offset = (first + 6) % 7;
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-ink-500" aria-hidden>
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-1">
        {Array.from({ length: offset }, (_, i) => (
          <li key={`pad-${i}`} aria-hidden />
        ))}
        {nights.map((n) => {
          const day = Number(n.date.slice(8));
          const label =
            n.status === 'booked'
              ? `${n.date}: booked, reservation ${n.reference ?? ''}${n.reservationStatus === 'pending' ? ' (waiting for payment)' : ''}`
              : `${n.date}: ${NIGHT_LABELS[n.status].toLowerCase()}`;
          return (
            <li
              key={n.date}
              title={label}
              aria-label={label}
              className={cn(
                'flex min-h-14 flex-col rounded-md border p-1 text-left sm:min-h-16',
                NIGHT_STYLES[n.status],
                n.date === today && 'ring-2 ring-airmail ring-offset-1',
                n.date < today && 'opacity-60',
              )}
            >
              <span className="text-xs font-semibold tabular-nums">{day}</span>
              {n.status === 'booked' && (
                <span className="mt-auto truncate font-mono text-[10px] leading-tight sm:text-xs">
                  {n.reservationStatus === 'pending' && '⏳'}
                  {n.reference}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
