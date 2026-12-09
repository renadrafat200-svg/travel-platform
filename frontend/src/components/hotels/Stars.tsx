import { cn } from '@/lib/cn';

/** Star class of a hotel: ★★★★☆ (read out as "4-star hotel") */
export function Stars({ count, className }: { count: number; className?: string }) {
  const n = Math.max(0, Math.min(5, Math.round(count)));
  return (
    <span className={cn('inline-flex text-amber-500', className)} role="img" aria-label={`${n}-star hotel`}>
      <span aria-hidden>{'★'.repeat(n)}</span>
      <span aria-hidden className="text-ink-200">{'★'.repeat(5 - n)}</span>
    </span>
  );
}

/** Guest rating pill: "4.5 · 12 reviews", or "New" when nobody reviewed it yet */
export function RatingBadge({
  rating,
  count,
  className,
}: {
  rating: number | null | undefined;
  count?: number;
  className?: string;
}) {
  if (rating === null || rating === undefined || count === 0) {
    return <span className={cn('text-xs text-ink-500', className)}>No reviews yet</span>;
  }
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm', className)}>
      <span className="rounded-md bg-ink-900 px-1.5 py-0.5 text-xs font-bold text-white tabular-nums">{rating.toFixed(1)}</span>
      {count !== undefined && (
        <span className="text-ink-500">
          {count} review{count === 1 ? '' : 's'}
        </span>
      )}
    </span>
  );
}
