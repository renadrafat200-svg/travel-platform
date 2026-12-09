import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LinkTabs } from '@/components/ui/Tabs';
import { apiServer } from '@/lib/api/server';
import { messageOf, type Paginated } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { BOOKING_STATUS_LABELS, ROOM_TYPE_LABELS, cityLabel, type HotelBookingSummary, type MyHotelBookings } from '@/lib/hotels';

export const metadata: Metadata = { title: 'My hotel stays', robots: { index: false } };

const GROUPS = [
  { id: 'upcoming', label: 'Upcoming', empty: 'No upcoming stays. Find a hotel for your next trip.' },
  { id: 'past', label: 'Past', empty: 'Completed stays appear here after check-out.' },
  { id: 'cancelled', label: 'Cancelled', empty: 'No cancelled or expired reservations.' },
] as const;
type GroupId = (typeof GROUPS)[number]['id'];

type SP = Promise<Record<string, string | string[] | undefined>>;

/** HTL-20: my hotel reservations in Upcoming / Past / Cancelled tabs (Dynamic SSR, owner only) */
export default async function MyHotelStaysPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = (GROUPS.find((g) => g.id === sp.tab)?.id ?? 'upcoming') as GroupId;
  const page = Math.max(1, Number(sp.page) || 1);

  let data: Paginated<HotelBookingSummary>;
  let counts: Record<GroupId, number> | null = null;
  try {
    const [one, all] = await Promise.all([
      apiServer<Paginated<HotelBookingSummary> & { group: string }>('/hotel-bookings', { query: { group: tab, page, limit: 10 } }),
      apiServer<MyHotelBookings>('/hotel-bookings', { query: { limit: 1 } }),
    ]);
    data = one;
    counts = { upcoming: all.upcoming.total, past: all.past.total, cancelled: all.cancelled.total };
  } catch (err) {
    return (
      <>
        <PageHeader title="My hotel stays" />
        <ErrorState title="We could not load your reservations" message={messageOf(err)} />
      </>
    );
  }

  const current = GROUPS.find((g) => g.id === tab)!;
  return (
    <>
      <PageHeader title="My hotel stays" description="Your hotel reservations. Open one to pay, cancel or see the details." actions={<ButtonLink href="/hotels" variant="secondary">Find a hotel</ButtonLink>} />
      <LinkTabs
        current={tab}
        tabs={GROUPS.map((g) => ({
          id: g.id,
          href: g.id === 'upcoming' ? '/account/hotels' : `/account/hotels?tab=${g.id}`,
          label: (
            <>
              {g.label}
              {counts && counts[g.id] > 0 && <span className="ml-1.5 rounded-full bg-ink-50 px-1.5 text-xs text-ink-700">{counts[g.id]}</span>}
            </>
          ),
        }))}
      />

      {data.items.length === 0 ? (
        <EmptyState title={`No ${current.label.toLowerCase()} stays`} message={current.empty} action={tab === 'upcoming' ? <ButtonLink href="/hotels">Search hotels</ButtonLink> : undefined} />
      ) : (
        <ul className="space-y-3">
          {data.items.map((b) => (
            <li key={b.id}>
              <Link
                href={`/account/hotels/${b.id}`}
                className="block rounded-xl border border-ink-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={b.status} label={BOOKING_STATUS_LABELS[b.status]} />
                      <span className="font-mono text-xs text-ink-500">{b.reference}</span>
                    </div>
                    <p className="mt-1 font-display text-lg font-bold text-ink-900">{b.hotel.name}</p>
                    <p className="text-sm text-ink-500">
                      {cityLabel(b.hotel.city)} · {formatDate(b.checkIn)} – {formatDate(b.checkOut)} · {b.nights} night{b.nights === 1 ? '' : 's'}
                    </p>
                    <p className="text-sm text-ink-500">
                      {b.rooms.map((r) => `${ROOM_TYPE_LABELS[r.type]} ${r.roomNumber}`).join(', ')} · {b.guests.adults} adult{b.guests.adults === 1 ? '' : 's'}
                      {b.guests.children > 0 && `, ${b.guests.children} child${b.guests.children === 1 ? '' : 'ren'}`}
                    </p>
                  </div>
                  <div className="shrink-0 sm:text-right">
                    <Money amount={b.totalAmount} className="font-display text-xl font-bold text-ink-900" />
                    {b.status === 'pending' && <p className="text-xs font-medium text-amber-700">Waiting for payment</p>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/account/hotels" searchParams={sp} />
    </>
  );
}
