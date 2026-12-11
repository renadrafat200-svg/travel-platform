import type { Metadata } from 'next';
import { NotificationList } from '@/components/notifications/NotificationList';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { LinkTabs } from '@/components/ui/Tabs';
import { apiServer } from '@/lib/api/server';
import { messageOf, type Paginated } from '@/lib/api/types';
import type { AppNotification } from '@/lib/payments';

export const metadata: Metadata = { title: 'Notifications', robots: { index: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;

/** GEN-01: all my notifications, newest first, with an "unread only" filter (Dynamic SSR + client parts) */
export default async function NotificationsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const unreadOnly = sp.filter === 'unread';
  const page = Math.max(1, Number(sp.page) || 1);

  let data: Paginated<AppNotification>;
  let unread: number;
  try {
    const [list, count] = await Promise.all([
      apiServer<Paginated<AppNotification>>('/notifications', { query: { page, limit: 10, unreadOnly: unreadOnly || undefined } }),
      apiServer<{ unread: number }>('/notifications/unread-count'),
    ]);
    data = list;
    unread = count.unread;
  } catch (err) {
    return (
      <>
        <PageHeader title="Notifications" />
        <ErrorState title="We could not load your notifications" message={messageOf(err)} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Notifications" description="Updates about your bookings, payments, refunds, posts and reports." />
      <LinkTabs
        current={unreadOnly ? 'unread' : 'all'}
        tabs={[
          { id: 'all', href: '/account/notifications', label: 'All' },
          { id: 'unread', href: '/account/notifications?filter=unread', label: `Unread${unread ? ` (${unread})` : ''}` },
        ]}
      />
      {data.items.length === 0 ? (
        <EmptyState
          title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
          message={unreadOnly ? 'You have read everything.' : 'We will let you know here when something happens with your bookings.'}
          action={unreadOnly ? <ButtonLink href="/account/notifications" variant="secondary">Show all</ButtonLink> : undefined}
        />
      ) : (
        <NotificationList items={data.items} unread={unread} />
      )}
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/account/notifications" searchParams={sp} />
    </>
  );
}
