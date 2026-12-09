'use client';

import { useState, type FormEvent } from 'react';
import { CurrencyPicker } from '@/components/pickers';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Money } from '@/components/ui/Money';
import { BUDGET_CATEGORIES, CATEGORY_LABELS, LIMITS, parseAmount, type BudgetCategory, type BudgetEntry } from '@/lib/itineraries';
import { useEditor } from './EditorContext';

/** ITN-14: add or edit a budget entry of a day (food, accommodation, in-city transport, activities) */
function BudgetForm({ dayId, entry, onDone }: { dayId: string; entry?: BudgetEntry; onDone: () => void }) {
  const { itinerary, save, defaultCurrency } = useEditor();
  const [category, setCategory] = useState<BudgetCategory>(entry?.category ?? 'food');
  const [amount, setAmount] = useState(entry ? String(entry.amount) : '');
  const [currency, setCurrency] = useState(entry?.currency ?? defaultCurrency);
  const [note, setNote] = useState(entry?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseAmount(amount);
    if (parsed.error) return setError(parsed.error);
    if (parsed.amount === null) return setError('Enter an amount');
    if (!currency) return setError('Choose a currency');
    setError(null);
    setBusy(true);
    const json = { category, amount: parsed.amount, currency, note: note.trim() };
    const ok = entry
      ? await save(`/budgets/${entry.id}`, { method: 'PATCH', json }, 'Budget entry saved')
      : await save(
          `/itineraries/${itinerary.id}/days/${dayId}/budgets`,
          { method: 'POST', json: { ...json, note: note.trim() || undefined } },
          'Budget entry added',
        );
    setBusy(false);
    if (ok) onDone();
  };

  const id = entry ? `bud-${entry.id}` : `bud-new-${dayId}`;
  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-lg border border-ink-100 bg-ink-50/50 p-3 sm:p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Category" htmlFor={`${id}-cat`}>
          <Select
            id={`${id}-cat`}
            value={category}
            onChange={(e) => setCategory(e.target.value as BudgetCategory)}
            options={BUDGET_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
          />
        </Field>
        <Field label="Amount" htmlFor={`${id}-amount`} required>
          <Input id={`${id}-amount`} inputMode="decimal" value={amount} placeholder="0.00" onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Currency" htmlFor={`${id}-currency`} required>
          <CurrencyPicker id={`${id}-currency`} value={currency} onChange={setCurrency} />
        </Field>
      </div>
      <Field label="Note" htmlFor={`${id}-note`}>
        <Input id={`${id}-note`} value={note} maxLength={LIMITS.note} placeholder="Lunch and dinner" onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={busy}>{entry ? 'Save entry' : 'Add to budget'}</Button>
        <Button size="sm" variant="ghost" onClick={onDone} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}

/** The budget entries of one day, each editable and deletable, plus an "add" form */
export function BudgetEntries({ dayId, entries }: { dayId: string; entries: BudgetEntry[] }) {
  const { save, confirm } = useEditor();
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  return (
    <div className="space-y-2">
      {entries.length > 0 && (
        <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100">
          {entries.map((b) =>
            editing === b.id ? (
              <li key={b.id} className="p-2">
                <BudgetForm dayId={dayId} entry={b} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 text-ink-700">
                  {CATEGORY_LABELS[b.category]}
                  {b.note && <span className="break-words text-ink-500"> · {b.note}</span>}
                </span>
                <span className="flex items-center gap-1">
                  <Money amount={b.amount} currency={b.currency} className="mr-2 font-medium text-ink-900" />
                  <Button size="sm" variant="ghost" onClick={() => setEditing(b.id)}>Edit</Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-700 hover:bg-red-50"
                    onClick={() =>
                      confirm({
                        title: 'Delete this budget entry?',
                        message: `${CATEGORY_LABELS[b.category]} (${b.amount} ${b.currency}) will be removed from the budget.`,
                        confirmLabel: 'Delete entry',
                        action: () => save(`/budgets/${b.id}`, { method: 'DELETE' }, 'Budget entry deleted'),
                      })
                    }
                  >
                    Delete
                  </Button>
                </span>
              </li>
            ),
          )}
        </ul>
      )}
      {adding ? (
        <BudgetForm dayId={dayId} onDone={() => setAdding(false)} />
      ) : (
        <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>+ Budget entry</Button>
      )}
    </div>
  );
}
