import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarLegend, NIGHT_LABELS, NIGHT_STYLES } from '@/components/hotel/CalendarLegend';
import { PageHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { myHotel } from '@/lib/hotel-moderator';
import { plusDays, todayInZone, type HotelCalendar } from '@/lib/hotels';

export const metadata: Metadata = { title: 'Hotel calendar', robots: { index: false } };

const SPAN = 14;

/**
 * HTL-08: every room of the hotel, each night available / booked (with the reservation
 * reference) / blocked, two weeks at a time (GET /api/hotels/:id/availability). Dynamic SSR.
 */
export default async function HotelCalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const hotel = await myHotel();
  const today = todayInZone(hotel.timeZone);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? '') ? sp.from! : today;
  const to = plusDays(from, SPAN);
  const data = await apiServer<HotelCalendar>(`/hotels/${hotel.id}/availability`, { query: { from, to } });
  const dates = data.rooms[0]?.nights.map((n) => n.date) ?? [];

  const navLink = 'rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-sm font-medium text-ink-800 hover:bg-ink-50';
  const dayHead = (d: string) => {
    const date = new Date(`${d}T00:00:00Z`);
    return {
      wd: date.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
      day: date.getUTCDate(),
      weekend: [5, 6].includes(date.getUTCDay()),
    };
  };

  return (
    <>
      <PageHeader title="Calendar" description={`${formatDate(from)} – ${formatDate(plusDays(to, -1))} · every room, night by night`} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Link href={`/hotel/calendar?from=${plusDays(from, -SPAN)}`} className={navLink} aria-label="Previous two weeks">
            ← Earlier
          </Link>
          <Link href="/hotel/calendar" className={navLink}>
            Today
          </Link>
          <Link href={`/hotel/calendar?from=${plusDays(from, SPAN)}`} className={navLink} aria-label="Next two weeks">
            Later →
          </Link>
        </div>
        <form action="/hotel/calendar" className="flex items-center gap-2">
          <label htmlFor="cal-from" className="text-sm text-ink-700">
            From
          </label>
          <input id="cal-from" type="date" name="from" defaultValue={from} className="rounded-lg border border-ink-200 bg-white px-2 py-1.5 text-sm" />
          <button type="submit" className={navLink}>
            Go
          </button>
        </form>
      </div>

      {data.rooms.length === 0 ? (
        <EmptyState title="No rooms yet" message="Add rooms to see their calendar." action={<Link href="/hotel/rooms" className="font-medium text-brand-700 hover:underline">Go to rooms</Link>} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink-100 bg-white">
          <table className="w-full border-separate border-spacing-0 text-xs">
            <caption className="sr-only">Room availability per night</caption>
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 border-b border-ink-100 bg-white px-3 py-2 text-left text-sm font-semibold text-ink-900">
                  Room
                </th>
                {dates.map((d) => {
                  const h = dayHead(d);
                  return (
                    <th
                      key={d}
                      scope="col"
                      className={cn('border-b border-ink-100 px-1 py-2 text-center font-medium', d === today ? 'text-airmail' : h.weekend ? 'text-ink-700' : 'text-ink-500')}
                    >
                      <span className="block">{h.wd}</span>
                      <span className="block text-sm font-semibold tabular-nums">{h.day}</span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {data.rooms.map((r) => (
                <tr key={r.room.id}>
                  <th scope="row" className="sticky left-0 z-10 border-b border-ink-100 bg-white px-3 py-1.5 text-left whitespace-nowrap">
                    <Link href={`/hotel/rooms/${r.room.id}`} className="text-sm font-semibold text-brand-700 hover:underline">
                      {r.room.roomNumber}
                    </Link>
                    {!r.room.isActive && <span className="ml-1 text-ink-500">(inactive)</span>}
                  </th>
                  {r.nights.map((n) => {
                    const label =
                      n.status === 'booked'
                        ? `Room ${r.room.roomNumber}, ${n.date}: booked, ${n.reference ?? ''}${n.reservationStatus === 'pending' ? ' (waiting for payment)' : ''}`
                        : `Room ${r.room.roomNumber}, ${n.date}: ${NIGHT_LABELS[n.status].toLowerCase()}`;
                    return (
                      <td key={n.date} className="border-b border-ink-100 p-0.5">
                        <div
                          title={label}
                          aria-label={label}
                          className={cn('flex h-9 min-w-12 items-center justify-center rounded border px-0.5 font-mono text-[10px] leading-none', NIGHT_STYLES[n.status])}
                        >
                          {n.status === 'booked' ? `${n.reservationStatus === 'pending' ? '⏳' : ''}${n.reference ?? ''}` : ''}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <CalendarLegend className="mt-4" />
    </>
  );
}
