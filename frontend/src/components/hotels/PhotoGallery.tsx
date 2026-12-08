'use client';

import { useState } from 'react';
import { cn } from '@/lib/cn';

/** Hotel photos: a large image and thumbnails to switch it (up to 5 photos per hotel, GEN-08) */
export function PhotoGallery({ photos, name }: { photos: { id: string; url: string }[]; name: string }) {
  const [active, setActive] = useState(0);
  if (photos.length === 0) {
    return (
      <div aria-hidden className="flex aspect-[16/9] w-full items-center justify-center rounded-2xl bg-gradient-to-br from-brand-100 to-ink-100">
        <span className="font-display text-6xl font-bold text-ink-300">{name.slice(0, 1)}</span>
      </div>
    );
  }
  const current = photos[Math.min(active, photos.length - 1)];
  return (
    <div className="space-y-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={current.url} alt={`${name}, photo ${active + 1} of ${photos.length}`} className="aspect-[16/9] w-full rounded-2xl bg-ink-50 object-cover" />
      {photos.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="More photos">
          {photos.map((p, i) => (
            <li key={p.id} className="shrink-0">
              <button
                type="button"
                suppressHydrationWarning
                onClick={() => setActive(i)}
                aria-label={`Show photo ${i + 1}`}
                aria-pressed={i === active}
                className={cn(
                  'block h-16 w-24 overflow-hidden rounded-lg border-2 sm:h-20 sm:w-28',
                  i === active ? 'border-brand-600' : 'border-transparent opacity-80 hover:opacity-100',
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className="h-full w-full object-cover" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
