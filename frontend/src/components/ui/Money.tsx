import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/cn';

/** <Money amount={300} /> → $300.00. Bookings are always USD; itinerary budgets pass `currency`. */
export function Money({ amount, currency = 'USD', className }: { amount: number; currency?: string; className?: string }) {
  return <span className={cn('tabular-nums', className)}>{formatMoney(amount, currency)}</span>;
}
