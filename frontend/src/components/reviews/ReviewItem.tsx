import type { ReactNode } from 'react';
import { ReportButton } from '@/components/reports/ReportButton';
import { formatDate } from '@/lib/format';
import type { Review } from '@/lib/reviews';
import { RatingStars } from './RatingStars';

/** One review with the hotel's reply under it. `actions` = extra buttons (edit/delete, reply). */
export function ReviewItem({ review, actions, showReport = true }: { review: Review; actions?: ReactNode; showReport?: boolean }) {
  return (
    <article className="border-b border-ink-100 py-5 last:border-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink-100 text-sm font-semibold text-ink-700 uppercase">
            {review.author.name.slice(0, 1)}
          </span>
          <div>
            <p className="font-semibold text-ink-900">{review.author.name}</p>
            <p className="text-xs text-ink-500">
              {formatDate(review.createdAt)}
              {review.editedAt && ', edited'}
            </p>
          </div>
        </div>
        <RatingStars rating={review.rating} />
      </div>
      {review.comment && <p className="mt-3 leading-relaxed whitespace-pre-line text-ink-800">{review.comment}</p>}
      {review.reply && (
        <div className="mt-3 rounded-lg border-l-4 border-brand-200 bg-brand-50/60 px-4 py-3">
          <p className="text-sm font-semibold text-ink-900">Reply from {review.reply.from}</p>
          <p className="mt-1 text-sm whitespace-pre-line text-ink-700">{review.reply.text}</p>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {actions}
        {showReport && <ReportButton type="review" id={review.id} />}
      </div>
    </article>
  );
}
