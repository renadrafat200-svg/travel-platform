import type { Metadata } from 'next';
import Link from 'next/link';
import { ReservationsTable } from '@/components/hotel/ReservationsTable';
import { PageHeader } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { messageOf, type Paginated } from '@/lib/api/types';
import { myHotel, reservationsOf } from '@/lib/hotel-moderator';
import { BOOKING_STATUS_LABELS, todayInZone, type HotelBookingStatus, type Reservation, type Room } from '@/lib/hotels';

export const metadata: Metadata = { title: 'Reservations', robots: { index: false } };

const STATUSES = Object.keys(BOOKING_STATUS_LABELS) as HotelBookingStatus[];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * HTL-22: reservations of the moderator's own hotel with filters (status, dates, room).
 * The filters are a plain GET form, so they live in the URL. Dynamic SSR.
 */
export default async function HotelReservationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const hotel = await myHotel();
  const today = todayInZone(hotel.timeZone);
  const status = STATUSES.includes(sp.status as HotelBookingStatus) ? sp.status : undefined;
  const from = DATE.test(sp.from ?? '') ? sp.from : undefined;
  const to = DATE.test(sp.to ?? '') ? sp.to : undefined;
  const roomId = /^[a-f0-9]{24}$/i.test(sp.roomId ?? '') ? sp.roomId : undefined;
  const page = Math.max(1, Number(sp.page) || 1);

  const rooms = await apiServer<{ items: Room[] }>(`/hotels/${hotel.id}/rooms`, { query: { includeInactive: true } }).then((r) => r.items);
  let data: Paginated<Reservation>;
  try {
    data = await reservationsOf(hotel.id, { status, from, to, roomId, page, limit: 10 });
  } catch (err) {
    return (
      <>
        <PageHeader title="Reservations" />
        <ErrorState title="We could not load the reservations" message={messageOf(err)} />
      </>
    );
  }
  const filtered = Boolean(status || from || to || roomId);
  const control = 'block w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm';

  return (
    <>
      <PageHeader title="Reservations" description={`${data.total} reservation${data.total === 1 ? '' : 's'}${filtered ? ' match the filters' : ''}. Open one to see it or cancel it for the guest.`} />

      <form action="/hotel/reservations" className="mb-4 grid gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <label className="space-y-1 text-sm font-medium text-ink-700">
          <span>Status</span>
          <select name="status" defaultValue={status ?? ''} className={control}>
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {BOOKING_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium text-ink-700">
          <span>Staying after</span>
          <input type="date" name="from" defaultValue={from} className={control} />
        </label>
        <label className="space-y-1 text-sm font-medium text-ink-700">
          <span>Arriving before</span>
          <input type="date" name="to" defaultValue={to} className={control} />
        </label>
        <label className="space-y-1 text-sm font-medium text-ink-700">
          <span>Room</span>
          <select name="roomId" defaultValue={roomId ?? ''} className={control}>
            <option value="">All rooms</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.roomNumber}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <button type="submit" className="h-10 flex-1 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
            Filter
          </button>
          {filtered && (
            <Link href="/hotel/reservations" className="inline-flex h-10 items-center rounded-lg border border-ink-200 bg-white px-3 text-sm font-medium text-ink-800 hover:bg-ink-50">
              Clear
            </Link>
          )}
        </div>
      </form>

      <ReservationsTable hotelId={hotel.id} rows={data.items} today={today} empty={filtered ? 'No reservations match these filters.' : 'No reservations yet.'} />
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/hotel/reservations" searchParams={sp} />
    </>
  );
}
