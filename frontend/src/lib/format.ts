/** All booking prices are USD (PAY-04). Itinerary budgets pass their own currency. */
export function formatMoney(amount: number, currency = 'USD'): string {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** "20 Nov 2026" from an ISO date or date-time */
export function formatDate(value: string | Date): string {
  const d = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : new Date(value);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** "20 Nov 2026, 14:05" in the visitor's time zone (for timestamps such as "booked at") */
export function formatDateTime(value: string | Date): string {
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Flight times are local to each airport: show the backend's local time string as is ("2026-12-10T09:00") */
export function formatLocalTime(local: string): string {
  const [date, time] = local.split('T');
  return `${formatDate(date)}, ${time?.slice(0, 5) ?? ''}`;
}
