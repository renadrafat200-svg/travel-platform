'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { notifyNotificationsChanged, type AppNotification } from '@/lib/payments';
import { NotificationItem } from './NotificationItem';

/** Client part of /account/notifications: mark one or all as read, then refresh the SSR page and the bell */
export function NotificationList({ items, unread }: { items: AppNotification[]; unread: number }) {
  const router = useRouter();
  const toast = useToast();
  const [list, setList] = useState(items);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [allBusy, setAllBusy] = useState(false);
  // New data from the server (page change, filter, refresh) replaces the local copy
  const [source, setSource] = useState(items);
  if (source !== items) {
    setSource(items);
    setList(items);
  }

  async function markOne(n: AppNotification) {
    setBusyId(n.id);
    try {
      await apiClient(`/notifications/${encodeURIComponent(n.id)}/read`, { method: 'PATCH' });
      setList((l) => l.map((x) => (x.id === n.id ? { ...x, read: true, readAt: new Date().toISOString() } : x)));
      notifyNotificationsChanged();
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusyId(null);
    }
  }

  async function markAll() {
    setAllBusy(true);
    try {
      const res = await apiClient<{ marked: number }>('/notifications/read-all', { method: 'PATCH' });
      setList((l) => l.map((x) => (x.read ? x : { ...x, read: true, readAt: new Date().toISOString() })));
      toast.success(res.marked === 1 ? '1 notification marked as read' : `${res.marked} notifications marked as read`);
      notifyNotificationsChanged();
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setAllBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-500">{unread === 0 ? 'You are all caught up.' : `${unread} unread`}</p>
        <Button variant="secondary" size="sm" onClick={() => void markAll()} loading={allBusy} disabled={unread === 0}>
          Mark all as read
        </Button>
      </div>
      <ul className="divide-y divide-ink-100 overflow-hidden rounded-xl border border-ink-100 bg-white">
        {list.map((n) => (
          <li key={n.id}>
            <NotificationItem n={n} onRead={(x) => void markOne(x)} marking={busyId === n.id} />
          </li>
        ))}
      </ul>
    </div>
  );
}
