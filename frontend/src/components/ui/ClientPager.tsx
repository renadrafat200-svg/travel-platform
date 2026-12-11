'use client';

import { Children, useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** GEN-05: every list longer than 10 rows is shown 10 at a time */
export const PAGE_SIZE = 10;

/** Pages a list that is already loaded (no new request). Keeps the page valid when the list shrinks. */
export function usePaged<T>(items: T[], size = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  const current = Math.min(page, totalPages);
  return { page: current, setPage, totalPages, pageItems: items.slice((current - 1) * size, current * size) };
}

/** Previous / numbers / Next buttons, same look as the URL-based <Pagination> */
export function ClientPager({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null;
  const pages = [...new Set([1, totalPages, page - 1, page, page + 1])].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const item = 'inline-flex h-9 min-w-9 items-center justify-center rounded-md px-3 text-sm';
  return (
    <nav aria-label="Pagination" className="mt-6 flex flex-wrap items-center justify-center gap-1">
      <button type="button" suppressHydrationWarning disabled={page <= 1} onClick={() => onChange(page - 1)} className={cn(item, page <= 1 ? 'text-slate-300' : 'text-slate-700 hover:bg-slate-100')}>
        ← Previous
      </button>
      {pages.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && p - pages[i - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
          <button
            type="button"
            suppressHydrationWarning
            aria-current={p === page ? 'page' : undefined}
            onClick={() => onChange(p)}
            className={cn(item, p === page ? 'bg-brand-600 font-semibold text-white' : 'text-slate-700 hover:bg-slate-100')}
          >
            {p}
          </button>
        </span>
      ))}
      <button type="button" suppressHydrationWarning disabled={page >= totalPages} onClick={() => onChange(page + 1)} className={cn(item, page >= totalPages ? 'text-slate-300' : 'text-slate-700 hover:bg-slate-100')}>
        Next →
      </button>
    </nav>
  );
}

/** Wraps already-rendered items (e.g. from a server component) and shows them 10 at a time */
export function PagedList({ children, className, as = 'div', size = PAGE_SIZE }: { children: ReactNode; className?: string; as?: 'div' | 'ul'; size?: number }) {
  const { page, setPage, totalPages, pageItems } = usePaged(Children.toArray(children), size);
  const Tag = as;
  return (
    <>
      <Tag className={className}>{pageItems}</Tag>
      <ClientPager page={page} totalPages={totalPages} onChange={setPage} />
    </>
  );
}
