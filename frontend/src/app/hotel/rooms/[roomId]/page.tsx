import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CalendarLegend } from '@/components/hotel/CalendarLegend';
import { MonthCalendar } from '@/components/hotel/MonthCalendar';
import { BlocksManager, BookableRangesManager } from '@/components/hotel/RoomDatesManagers';
import { Card, PageHeader } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { myHotel } from '@/lib/hotel-moderator';
import { ROOM_TYPE_LABELS, todayInZone, type Room, type RoomBlock, type RoomCalendar, type RoomRange } from '@/lib/hotels';

export const metadata: Metadata = { title: 'Room', robots: { index: false } };

/** "2026-12" -> first day of that month and of the next one */
function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1));
  const to = new Date(Date.UTC(y, m, 1));
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}
function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

/**
 * One room (HTL-04, HTL-05, HTL-06, HTL-08): its month calendar (available / booked with the
 * reservation reference / blocked), bookable date ranges and blocked dates. Dynamic SSR.
 */
export default async function RoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ roomId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { roomId } = await params;
  const sp = await searchParams;
  const hotel = await myHotel();
  const today = todayInZone(hotel.timeZone);
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? '') ? sp.month! : today.slice(0, 7);
  const { from, to } = monthBounds(month);
  const base = `/hotels/${hotel.id}/rooms/${encodeURIComponent(roomId)}`;

  let room: Room & { bookableRanges: RoomRange[] };
  let blocks: RoomBlock[];
  let calendar: RoomCalendar;
  try {
    [room, blocks, calendar] = await Promise.all([
      apiServer<Room & { bookableRanges: RoomRange[] }>(base),
      apiServer<RoomBlock[]>(`${base}/blocks`),
      apiServer<RoomCalendar>(`${base}/calendar`, { query: { from, to } }),
    ]);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }

  const monthName = new Date(`${from}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const navLink = 'rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-sm font-medium text-ink-800 hover:bg-ink-50';

  return (
    <>
      <nav className="mb-3 text-sm text-ink-500" aria-label="Breadcrumb">
        <Link href="/hotel/rooms" className="hover:text-brand-700">
          Rooms
        </Link>{' '}
        / {room.roomNumber}
      </nav>
      <PageHeader
        title={`Room ${room.roomNumber}`}
        description={`${ROOM_TYPE_LABELS[room.type]} · ${room.beds} bed${room.beds === 1 ? '' : 's'} · up to ${room.maxOccupancy} guest${room.maxOccupancy === 1 ? '' : 's'}`}
        actions={
          <>
            <StatusBadge status={room.isActive ? 'active' : 'inactive'} className="text-sm" />
            <span className="text-sm text-ink-700">
              <Money amount={room.pricePerNight} className="font-semibold" /> / night
            </span>
          </>
        }
      />

      <div className="space-y-6">
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold text-ink-900">{monthName}</h2>
            <div className="flex gap-2">
              <Link href={`/hotel/rooms/${room.id}?month=${shiftMonth(month, -1)}`} className={navLink} aria-label="Previous month">
                ←
              </Link>
              <Link href={`/hotel/rooms/${room.id}`} className={navLink}>
                This month
              </Link>
              <Link href={`/hotel/rooms/${room.id}?month=${shiftMonth(month, 1)}`} className={navLink} aria-label="Next month">
                →
              </Link>
            </div>
          </div>
          <MonthCalendar nights={calendar.nights} today={today} />
          <CalendarLegend className="mt-4" />
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <BookableRangesManager hotelId={hotel.id} roomId={room.id} ranges={room.bookableRanges} today={today} />
          <BlocksManager hotelId={hotel.id} roomId={room.id} blocks={blocks} today={today} />
        </div>
      </div>
    </>
  );
}
