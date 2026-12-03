import Link from 'next/link';
import { cn } from '@/lib/cn';

/**
 * Page links that keep the other search params (filters, sort).
 * <Pagination page={data.page} totalPages={data.totalPages} pathname="/blog" searchParams={sp} />
 */
export function Pagination({
  page,
  totalPages,
  pathname,
  searchParams = {},
  param = 'page',
}: {
  page: number;
  totalPages: number;
  pathname: string;
  searchParams?: Record<string, string | string[] | undefined>;
  param?: string;
}) {
  if (totalPages <= 1) return null;
  const href = (p: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) {
      if (k === param || v === undefined) continue;
      for (const one of Array.isArray(v) ? v : [v]) if (one !== '') qs.append(k, one);
    }
    if (p > 1) qs.set(param, String(p));
    const s = qs.toString();
    return s ? `${pathname}?${s}` : pathname;
  };
  const pages = new Set([1, totalPages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= totalPages));
  const list = [...pages].sort((a, b) => a - b);
  const item = 'inline-flex h-9 min-w-9 items-center justify-center rounded-md px-3 text-sm';
  return (
    <nav aria-label="Pagination" className="mt-6 flex flex-wrap items-center justify-center gap-1">
      {page > 1 ? (
        <Link href={href(page - 1)} className={cn(item, 'text-slate-700 hover:bg-slate-100')}>← Previous</Link>
      ) : (
        <span className={cn(item, 'text-slate-300')}>← Previous</span>
      )}
      {list.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && p - list[i - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
          <Link
            href={href(p)}
            aria-current={p === page ? 'page' : undefined}
            className={cn(item, p === page ? 'bg-brand-600 font-semibold text-white' : 'text-slate-700 hover:bg-slate-100')}
          >
            {p}
          </Link>
        </span>
      ))}
      {page < totalPages ? (
        <Link href={href(page + 1)} className={cn(item, 'text-slate-700 hover:bg-slate-100')}>Next →</Link>
      ) : (
        <span className={cn(item, 'text-slate-300')}>Next →</span>
      )}
    </nav>
  );
}
