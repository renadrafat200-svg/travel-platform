import { cn } from '@/lib/cn';

const COLORS: Record<string, string> = {
  // bookings
  pending: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-emerald-100 text-emerald-800',
  completed: 'bg-slate-200 text-slate-700',
  cancelled: 'bg-red-100 text-red-800',
  expired: 'bg-slate-100 text-slate-500',
  // payments and refunds
  succeeded: 'bg-emerald-100 text-emerald-800',
  processing: 'bg-sky-100 text-sky-800',
  failed: 'bg-red-100 text-red-800',
  refunded: 'bg-violet-100 text-violet-800',
  // accounts, providers, flights
  active: 'bg-emerald-100 text-emerald-800',
  suspended: 'bg-red-100 text-red-800',
  inactive: 'bg-slate-100 text-slate-500',
  scheduled: 'bg-sky-100 text-sky-800',
  departed: 'bg-slate-200 text-slate-700',
  // posts, itineraries, reports
  draft: 'bg-slate-100 text-slate-700',
  published: 'bg-emerald-100 text-emerald-800',
  public: 'bg-emerald-100 text-emerald-800',
  private: 'bg-slate-100 text-slate-700',
  hidden: 'bg-red-100 text-red-800',
  open: 'bg-amber-100 text-amber-800',
  resolved: 'bg-emerald-100 text-emerald-800',
  dismissed: 'bg-slate-100 text-slate-500',
};

/** Coloured status pill: <StatusBadge status={booking.status} /> (unknown statuses are grey) */
export function StatusBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  const key = status.toLowerCase();
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize',
        COLORS[key] ?? 'bg-slate-100 text-slate-700',
        className,
      )}
    >
      {label ?? key.replace(/_/g, ' ')}
    </span>
  );
}
