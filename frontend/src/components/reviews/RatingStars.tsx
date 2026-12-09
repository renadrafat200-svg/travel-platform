import { cn } from '@/lib/cn';

/** Read-only 1–5 stars for a guest rating */
export function RatingStars({ rating, className }: { rating: number; className?: string }) {
  const n = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className={cn('inline-flex text-amber-500', className)} role="img" aria-label={`Rated ${n} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} aria-hidden className={i <= n ? undefined : 'text-ink-200'}>★</span>
      ))}
    </span>
  );
}
