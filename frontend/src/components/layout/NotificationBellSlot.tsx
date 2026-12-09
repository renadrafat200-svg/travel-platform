'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { NotificationItem } from '@/components/notifications/NotificationItem';
import { Spinner } from '@/components/ui/Spinner';
import { apiClient } from '@/lib/api/client';
import { messageOf, type Paginated } from '@/lib/api/types';
import { cn } from '@/lib/cn';
import { NOTIFICATIONS_CHANGED_EVENT, notifyNotificationsChanged, type AppNotification } from '@/lib/payments';

const REFRESH_MS = 30_000;

/**
 * GEN-01 notification bell (Member 6, Youssef Samy). Rendered by UserMenu for logged-in users only.
 * Unread badge from GET /api/notifications/unread-count (every 30 s, on page change, on focus and
 * after actions), a dropdown with the latest 5, "Mark all as read" and "See all".
 */
export function NotificationBellSlot() {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const loadCount = useCallback(async () => {
    try {
      const res = await apiClient<{ unread: number }>('/notifications/unread-count', { noRedirect: true });
      setUnread(res.unread);
    } catch {
      // Keep the last number; the header must never break a page
    }
  }, []);

  const loadLatest = useCallback(async () => {
    setError(null);
    try {
      const res = await apiClient<Paginated<AppNotification>>('/notifications', { query: { limit: 5 }, noRedirect: true });
      setItems(res.items);
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);

  // Count: now, on every page change, every 30 s while the tab is visible, on focus, and after actions
  useEffect(() => {
    void loadCount();
  }, [loadCount, pathname]);

  useEffect(() => {
    const tick = () => document.visibilityState === 'visible' && void loadCount();
    const t = setInterval(tick, REFRESH_MS);
    const onChanged = () => {
      void loadCount();
      if (open) void loadLatest();
    };
    window.addEventListener('focus', tick);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => {
      clearInterval(t);
      window.removeEventListener('focus', tick);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    };
  }, [loadCount, loadLatest, open]);

  // Close on a click outside, on Escape, and when the page changes
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      void loadLatest();
      void loadCount();
    }
  }

  async function markOne(n: AppNotification) {
    setItems((list) => list?.map((x) => (x.id === n.id ? { ...x, read: true } : x)) ?? null);
    setUnread((u) => Math.max(0, u - 1));
    try {
      await apiClient(`/notifications/${encodeURIComponent(n.id)}/read`, { method: 'PATCH', noRedirect: true });
    } catch (err) {
      setError(messageOf(err));
    }
    notifyNotificationsChanged();
  }

  async function markAll() {
    setMarkingAll(true);
    setError(null);
    try {
      await apiClient('/notifications/read-all', { method: 'PATCH', noRedirect: true });
      setItems((list) => list?.map((x) => ({ ...x, read: true })) ?? null);
      setUnread(0);
      notifyNotificationsChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setMarkingAll(false);
    }
  }

  const badge = unread > 99 ? '99+' : String(unread);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        suppressHydrationWarning
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink-700 hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-brand-600"
      >
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5">
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
        </svg>
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold text-white ring-2 ring-white tabular-nums"
          >
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className={cn(
            'z-40 overflow-hidden rounded-xl border border-ink-100 bg-white shadow-lg',
            // Phone: full width under the header; larger screens: a dropdown under the bell
            'fixed inset-x-3 top-[4.5rem] sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96',
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-ink-100 px-4 py-3">
            <p className="font-semibold text-ink-900">Notifications</p>
            <button
              type="button"
              suppressHydrationWarning
              onClick={() => void markAll()}
              disabled={markingAll || unread === 0}
              className="flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline disabled:cursor-not-allowed disabled:text-ink-300 disabled:no-underline"
            >
              {markingAll && <Spinner size="sm" />}
              Mark all as read
            </button>
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {error && <p className="px-4 py-3 text-sm text-red-700" role="alert">{error}</p>}
            {items === null ? (
              !error && (
                <div className="flex justify-center py-8 text-brand-600">
                  <Spinner />
                </div>
              )
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-500">No notifications yet.</p>
            ) : (
              <ul className="divide-y divide-ink-100">
                {items.map((n) => (
                  <li key={n.id}>
                    <NotificationItem n={n} compact onRead={(x) => void markOne(x)} onNavigate={() => setOpen(false)} />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Link
            href="/account/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-ink-100 px-4 py-3 text-center text-sm font-medium text-brand-700 hover:bg-ink-50"
          >
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
