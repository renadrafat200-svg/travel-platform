'use client';

import Link from 'next/link';
import { cn } from '@/lib/cn';
import { notificationHref, timeAgo, type AppNotification } from '@/lib/payments';

const ICONS: Record<string, string> = {
  booking: '✈',
  refund: '↩',
  payment: '💳',
  flight: '🛫',
  account: '👤',
  provider: '🏢',
  report: '🚩',
  review: '★',
};

/** One notification row (notifications page and header bell). Opening it marks it read. */
export function NotificationItem({
  n,
  compact,
  onRead,
  onNavigate,
  marking,
}: {
  n: AppNotification;
  compact?: boolean;
  /** Mark this one as read */
  onRead: (n: AppNotification) => void;
  /** Called after a click on the link (e.g. to close the bell dropdown) */
  onNavigate?: () => void;
  marking?: boolean;
}) {
  const href = notificationHref(n);
  const icon = ICONS[n.type.split('.')[0]] ?? '•';
  const body = (
    <>
      <span
        aria-hidden
        className={cn(
          'flex shrink-0 items-center justify-center rounded-full text-sm',
          compact ? 'h-8 w-8' : 'h-10 w-10',
          n.read ? 'bg-ink-50 text-ink-500' : 'bg-brand-100 text-brand-700',
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block text-sm break-words', n.read ? 'text-ink-700' : 'font-semibold text-ink-900')}>{n.title}</span>
        <span className={cn('block text-sm break-words text-ink-500', compact && 'line-clamp-2')}>{n.message}</span>
        <span className="mt-0.5 block text-xs text-ink-500">
          <time dateTime={n.createdAt} suppressHydrationWarning>
            {timeAgo(n.createdAt)}
          </time>
          {!n.read && <span className="sr-only"> · unread</span>}
        </span>
      </span>
    </>
  );

  return (
    <div className={cn('flex items-start gap-2', compact ? 'px-3 py-2.5' : 'p-4', !n.read && 'bg-brand-50/40')}>
      {href ? (
        <Link
          href={href}
          className="flex min-w-0 flex-1 items-start gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-brand-600"
          onClick={() => {
            if (!n.read) onRead(n);
            onNavigate?.();
          }}
        >
          {body}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-start gap-3">{body}</div>
      )}
      {!n.read && (
        <button
          type="button"
          suppressHydrationWarning
          onClick={() => onRead(n)}
          disabled={marking}
          title="Mark as read"
          aria-label={`Mark "${n.title}" as read`}
          className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-brand-600 hover:bg-brand-100 disabled:opacity-50"
        >
          <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-brand-600" />
        </button>
      )}
    </div>
  );
}
