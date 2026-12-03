'use client';

import { Input } from './Field';

/** Today as YYYY-MM-DD in the visitor's time zone (use as `min` for future dates) */
export function todayIso(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Adds days to a YYYY-MM-DD date */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** A date field that works with YYYY-MM-DD strings, the format every backend date uses */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  id,
  name,
  required,
  invalid,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  id?: string;
  name?: string;
  required?: boolean;
  invalid?: boolean;
}) {
  return (
    <Input
      type="date"
      id={id}
      name={name}
      value={value}
      min={min}
      max={max}
      required={required}
      invalid={invalid}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/**
 * Check-in / check-out style pair: `to` is always after `from`.
 * For hotels: from = first night, to = the day you leave (the backend's convention).
 */
export function DateRangePicker({
  from,
  to,
  onChange,
  min = todayIso(),
  fromLabel = 'From',
  toLabel = 'To',
}: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  min?: string;
  fromLabel?: string;
  toLabel?: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="space-y-1 text-sm font-medium text-slate-700">
        <span>{fromLabel}</span>
        <DatePicker
          value={from}
          min={min}
          onChange={(v) => onChange({ from: v, to: to && v && to <= v ? addDays(v, 1) : to })}
        />
      </label>
      <label className="space-y-1 text-sm font-medium text-slate-700">
        <span>{toLabel}</span>
        <DatePicker value={to} min={from ? addDays(from, 1) : min} onChange={(v) => onChange({ from, to: v })} />
      </label>
    </div>
  );
}
