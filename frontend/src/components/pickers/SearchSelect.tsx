'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';

export interface PickerOption {
  value: string;
  label: string;
  /** small grey text on the right, e.g. a country code or time zone */
  hint?: string;
  /** extra words that match the search but are not shown (e.g. the city of an airport) */
  keywords?: string;
}

export interface SearchSelectProps {
  id?: string;
  /** For plain HTML forms: a hidden input with this name carries the value */
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: PickerOption[];
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  /** Show a "clear" button when something is chosen (for optional fields and filters) */
  clearable?: boolean;
  loading?: boolean;
  className?: string;
  'aria-label'?: string;
}

const control =
  'block w-full rounded-lg border border-ink-200 bg-white py-2.5 pr-8 pl-3 text-sm text-ink-900 placeholder:text-ink-300 ' +
  'focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-600/15 disabled:bg-ink-50 aria-[invalid=true]:border-red-500';

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/**
 * A select you can type into to filter (combobox). Works with the keyboard: ↑ ↓ to move,
 * Enter to choose, Esc to close. Used by every picker in this folder.
 */
export function SearchSelect({
  id,
  name,
  value,
  onChange,
  options,
  placeholder = 'Choose…',
  required,
  disabled,
  invalid,
  clearable,
  loading,
  className,
  'aria-label': ariaLabel,
}: SearchSelectProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const listId = `${inputId}-list`;
  const selected = options.find((o) => o.value === value);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const filtered = useMemo(() => {
    const q = norm(query.trim());
    if (!q) return options;
    return options.filter((o) => norm(`${o.value} ${o.label} ${o.hint ?? ''} ${o.keywords ?? ''}`).includes(q));
  }, [options, query]);

  // close when clicking outside
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // keep the highlighted option in view
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const choose = (o: PickerOption) => {
    onChange(o.value);
    setOpen(false);
    setQuery('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      if (open && filtered[active]) {
        e.preventDefault();
        choose(filtered[active]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
    } else if (e.key === 'Tab') {
      setOpen(false);
      setQuery('');
    }
  };

  const shown = open ? query : selected ? selected.label : '';

  return (
    <div ref={wrap} className={cn('relative', className)}>
      <input
        id={inputId}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-activedescendant={open && filtered[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        suppressHydrationWarning
        disabled={disabled}
        placeholder={open && selected ? selected.label : loading ? 'Loading…' : placeholder}
        value={shown}
        // a required picker blocks the form like a normal <select> until something is chosen
        required={required && !value}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => {
          setActive(Math.max(0, options.findIndex((o) => o.value === value)));
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={control}
      />
      {name && <input type="hidden" name={name} value={value} />}
      {clearable && value && !disabled ? (
        <button
          type="button"
          aria-label="Clear"
          onClick={() => {
            onChange('');
            setQuery('');
          }}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded px-1 text-ink-300 hover:text-ink-700"
        >
          ✕
        </button>
      ) : (
        <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-ink-300">
          ▾
        </span>
      )}
      {open && !disabled && (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-64 w-full min-w-56 overflow-auto rounded-lg border border-ink-100 bg-white py-1 text-sm shadow-lg"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-ink-500">{loading ? 'Loading…' : 'No matches'}</li>
          ) : (
            filtered.map((o, i) => (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={o.value === value}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(o)}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-3 px-3 py-2',
                  i === active && 'bg-brand-50',
                  o.value === value && 'font-semibold text-brand-700',
                )}
              >
                <span className="truncate">{o.label}</span>
                {o.hint && <span className="shrink-0 text-xs text-ink-500">{o.hint}</span>}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
