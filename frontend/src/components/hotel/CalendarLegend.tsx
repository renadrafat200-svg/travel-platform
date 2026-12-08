import { cn } from '@/lib/cn';
import type { NightStatus } from '@/lib/hotels';

/** Colours of a night in the room calendars (HTL-08) */
export const NIGHT_STYLES: Record<NightStatus, string> = {
  available: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  booked: 'bg-brand-600 text-white border-brand-700',
  blocked: 'bg-[repeating-linear-gradient(135deg,var(--color-ink-100)_0_6px,white_6px_12px)] text-ink-700 border-ink-200',
  not_bookable: 'bg-ink-50 text-ink-300 border-ink-100',
};

export const NIGHT_LABELS: Record<NightStatus, string> = {
  available: 'Available',
  booked: 'Booked',
  blocked: 'Blocked',
  not_bookable: 'Not open for booking',
};

export function CalendarLegend({ className }: { className?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-700', className)} aria-label="Legend">
      {(Object.keys(NIGHT_LABELS) as NightStatus[]).map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <span aria-hidden className={cn('inline-block h-4 w-4 rounded border', NIGHT_STYLES[s])} />
          {NIGHT_LABELS[s]}
        </li>
      ))}
      <li className="text-ink-500">A booked night shows its reservation reference; pending payments are marked ⏳.</li>
    </ul>
  );
}
