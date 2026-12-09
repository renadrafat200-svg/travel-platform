'use client';

import { useState } from 'react';
import { CurrencyPicker } from '@/components/pickers';
import { Field } from '@/components/ui/Field';
import { Money } from '@/components/ui/Money';
import { Spinner } from '@/components/ui/Spinner';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { cityLabel } from '@/lib/hotels';
import { CATEGORY_LABELS, SUMMARY_CATEGORIES, type BudgetSummary } from '@/lib/itineraries';

/**
 * ITN-14, ITN-16, ITN-18: the budget by category and by day, converted to a currency I pick,
 * with the date of the exchange rates used. The first summary comes from the server page.
 */
export function BudgetSummaryPanel({
  itineraryId,
  initial,
  initialError,
  defaultCurrency,
}: {
  itineraryId: string;
  initial: BudgetSummary | null;
  /** The backend's message when the first summary could not be loaded (e.g. no exchange rates) */
  initialError?: string | null;
  defaultCurrency: string;
}) {
  const [currency, setCurrency] = useState(initial?.currency ?? defaultCurrency);
  const [summary, setSummary] = useState<BudgetSummary | null>(initial);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [busy, setBusy] = useState(false);

  const load = async (code: string) => {
    if (!code) return;
    setCurrency(code);
    setBusy(true);
    setError(null);
    try {
      setSummary(await apiClient<BudgetSummary>(`/itineraries/${itineraryId}/budget-summary`, { query: { currency: code } }));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const shown = summary && summary.currency === currency ? summary : null;

  return (
    <section aria-labelledby="budget-summary" className="rounded-xl border border-ink-100 bg-white p-4 shadow-[0_1px_2px_rgb(16_24_56/0.04)] sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="budget-summary" className="text-xl font-bold text-ink-900">Budget</h2>
          <p className="text-sm text-ink-500">Every amount converted to one currency.</p>
        </div>
        <Field label="Show in" htmlFor="budget-currency" className="sm:w-56">
          <CurrencyPicker id="budget-currency" value={currency} onChange={load} disabled={busy} />
        </Field>
      </div>

      {error && (
        <div className="mt-4">
          <Alert kind="error">{error}</Alert>
        </div>
      )}

      {busy && (
        <p className="mt-4 flex items-center gap-2 text-sm text-ink-500">
          <Spinner size="sm" /> Converting…
        </p>
      )}

      {shown && !busy && (
        <div className="mt-4 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-ink-900 px-4 py-3 text-white">
            <span className="text-sm text-ink-300">Total</span>
            <Money amount={shown.total} currency={shown.currency} className="font-display text-2xl font-bold" />
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">By category</h3>
              <ul className="mt-2 divide-y divide-ink-100 text-sm">
                {SUMMARY_CATEGORIES.map((c) => (
                  <li key={c} className="flex justify-between gap-3 py-1.5">
                    <span className="text-ink-700">{CATEGORY_LABELS[c]}</span>
                    <Money amount={shown.byCategory[c] ?? 0} currency={shown.currency} className="text-ink-900" />
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">By day</h3>
              {shown.byDay.length === 0 ? (
                <p className="mt-2 text-sm text-ink-500">No days yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-ink-100 text-sm">
                  {shown.byDay.map((d) => (
                    <li key={d.dayId} className="flex justify-between gap-3 py-1.5">
                      <span className="min-w-0 truncate text-ink-700">
                        Day {d.dayNumber} · {cityLabel(d.city)} <span className="text-ink-500">({formatDate(d.date)})</span>
                      </span>
                      <Money amount={d.total} currency={shown.currency} className="shrink-0 text-ink-900" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <p className="text-xs text-ink-500">
            {shown.rateDate
              ? <>Converted with the exchange rates of {formatDate(shown.rateDate)}.</>
              : <>No conversion needed: every amount is already in {shown.currency}.</>}
            {shown.originalAmounts.length > 0 && (
              <>
                {' '}As entered:{' '}
                {shown.originalAmounts.map((o, i) => (
                  <span key={o.currency}>
                    {i > 0 && ', '}
                    <Money amount={o.amount} currency={o.currency} />
                  </span>
                ))}
                .
              </>
            )}
          </p>
        </div>
      )}
    </section>
  );
}
