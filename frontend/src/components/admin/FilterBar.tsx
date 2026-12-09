import type { ReactNode } from 'react';
import { buttonClasses } from '@/components/ui/Button';

/**
 * A GET form for list filters: the filters live in the URL, so the page (Dynamic SSR) reads them,
 * links can be shared and Back works. Changing a filter starts again at page 1.
 */
export function FilterBar({ action, children, resetHref }: { action: string; children: ReactNode; resetHref?: string }) {
  return (
    <form action={action} method="get" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      {children}
      <div className="flex gap-2">
        <button suppressHydrationWarning type="submit" className={buttonClasses('primary', 'md')}>Apply</button>
        {resetHref && (
          <a href={resetHref} className={buttonClasses('ghost', 'md')}>Clear</a>
        )}
      </div>
    </form>
  );
}

const control =
  'block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none';

export function FilterInput({ label, name, defaultValue, type = 'text', placeholder, className }: {
  label: string; name: string; defaultValue?: string; type?: string; placeholder?: string; className?: string;
}) {
  return (
    <label className={className}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <input name={name} type={type} defaultValue={defaultValue} placeholder={placeholder} className={`${control} w-full`} suppressHydrationWarning />
    </label>
  );
}

export function FilterSelect({ label, name, defaultValue, options, allLabel = 'All' }: {
  label: string; name: string; defaultValue?: string; options: { value: string; label: string }[]; allLabel?: string | null;
}) {
  return (
    <label>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <select name={name} defaultValue={defaultValue ?? ''} className={control} suppressHydrationWarning>
        {allLabel !== null && <option value="">{allLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}
