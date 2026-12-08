'use client';

import { useState } from 'react';
import { cn } from '@/lib/cn';
import { RATING_WORDS } from '@/lib/reviews';

/** Pick 1–5 stars (radio buttons, so it works with the keyboard) */
export function StarInput({ value, onChange, name = 'rating' }: { value: number; onChange: (n: number) => void; name?: string }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex items-center gap-3">
      <div role="radiogroup" aria-label="Rating" className="flex" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <label key={i} className="cursor-pointer p-0.5" onMouseEnter={() => setHover(i)}>
            <input
              suppressHydrationWarning
              type="radio"
              name={name}
              value={i}
              checked={value === i}
              onChange={() => onChange(i)}
              className="peer sr-only"
            />
            <span
              aria-hidden
              className={cn(
                'block text-3xl leading-none transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-brand-600',
                i <= shown ? 'text-amber-500' : 'text-ink-200',
              )}
            >
              ★
            </span>
            <span className="sr-only">{i} star{i === 1 ? '' : 's'}</span>
          </label>
        ))}
      </div>
      <span className="text-sm font-medium text-ink-700">{shown ? RATING_WORDS[shown] : 'Choose a rating'}</span>
    </div>
  );
}
