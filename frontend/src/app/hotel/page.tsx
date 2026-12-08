import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { Money } from '@/components/ui/Money';
import { Alert } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import { formatDate } from '@/lib/format';
import { myHotel, reservationsOf } from '@/lib/hotel-moderator';
import { BOOKING_STATUS_LABELS, cityLabel, plusDays as addDays, todayInZone, type Reservation, type Room } from '@/lib/hotels';

export const metadata: Metadata = { title: 'Hotel dashboard', robots: { index: false } };

/**
 * Hotel moderator dashboard (Dynamic SSR; the /hotel layout checks the role). "Today" is the
 * hotel's own date, in its time zone. The backend only ever returns this moderator's hotel.
 */
export default async function HotelDashboard() {
  const hotel = await myHotel();
  const today = todayInZone(hotel.timeZone);
  const tomorrow = addDays(today, 1);

  const [rooms, tonight, departing, upcoming, pending] = await Promise.all([
    apiServer<{ items: Room[] }>(`/hotels/${hotel.id}/rooms`, { query: { includeInactive: true } }),
    // stays that include tonight (arrivals today + guests already in house)
    reservationsOf(hotel.id, { status: 'confirmed', from: today, to: tomorrow, limit: 100 }),
    // stays whose check-out day is today
    reservationsOf(hotel.id, { status: 'confirmed', from: addDays(today, -1), to: today, limit: 100 }),
    reservationsOf(hotel.id, { status: 'confirmed', from: today, limit: 10 }),
    reservationsOf(hotel.id, { status: 'pending', limit: 1 }),
  ]);

  const arrivals = tonight.items.filter((r) => r.checkIn === today);
  const departures = departing.items.filter((r) => r.checkOut === today);
  const nextStays = upcoming.items.filter((r) => r.checkIn >= today);
  const activeRooms = rooms.items.filter((r) => r.isActive).length;
  const occupiedRooms = new Set(tonight.items.flatMap((r) => r.rooms.map((x) => x.roomId))).size;

  const stats = [
    { label: 'Arrivals today', value: arrivals.length, href: '/hotel/reservations?status=confirmed' },
    { label: 'Departures today', value: departures.length, href: '/hotel/reservations?status=confirmed' },
    { label: 'Rooms occupied tonight', value: `${occupiedRooms} / ${activeRooms}`, href: '/hotel/calendar' },
    { label: 'Waiting for payment', value: pending.total, href: '/hotel/reservations?status=pending' },
  ];

  const todayRows = [
    ...arrivals.map((r) => ({ ...r, movement: 'Arrival' as const })),
    ...departures.map((r) => ({ ...r, movement: 'Departure' as const })),
  ];

  return (
    <>
      <PageHeader
        title={hotel.name}
        description={`${hotel.address} · ${cityLabel(hotel.city)}, ${hotel.country} · today is ${formatDate(today)} at the hotel`}
        actions={
          <>
            <ButtonLink href="/hotel/rooms" variant="secondary">
              Rooms
            </ButtonLink>
            <ButtonLink href={`/hotels/${hotel.id}`} variant="secondary">
              Public page
            </ButtonLink>
          </>
        }
      />

      {!hotel.isActive && (
        <div className="mb-6">
          <Alert kind="warning">
            An administrator deactivated this hotel. It is hidden from search and cannot be booked; existing reservations stay valid.
          </Alert>
        </div>
      )}
      {rooms.items.length === 0 && (
        <div className="mb-6">
          <Alert kind="info">
            Your hotel has no rooms yet. <Link href="/hotel/rooms" className="font-semibold underline">Add rooms</Link>, then give each one the dates it can be booked.
          </Alert>
        </div>
      )}

      <dl className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="rounded-xl border border-ink-100 bg-white p-4 shadow-sm hover:border-brand-300">
            <dt className="text-sm text-ink-500">{s.label}</dt>
            <dd className="font-display text-2xl font-bold text-ink-900 tabular-nums">{s.value}</dd>
          </Link>
        ))}
      </dl>

      <section className="mb-8" aria-labelledby="today-heading">
        <h2 id="today-heading" className="mb-3 text-lg font-bold text-ink-900">
          Today
        </h2>
        <DataTable
          rows={todayRows}
          rowKey={(r) => `${r.movement}-${r.id}`}
          empty="No arrivals or departures today."
          columns={[
            { key: 'm', header: '', cell: (r) => <StatusBadge status={r.movement === 'Arrival' ? 'confirmed' : 'completed'} label={r.movement} /> },
            { key: 'g', header: 'Guest', cell: (r) => <GuestCell r={r} /> },
            { key: 'rooms', header: 'Rooms', cell: (r) => r.rooms.map((x) => x.roomNumber).join(', ') },
            { key: 'dates', header: 'Stay', cell: (r) => `${formatDate(r.checkIn)} – ${formatDate(r.checkOut)}` },
            { key: 'ref', header: 'Reference', cell: (r) => <span className="font-mono text-xs">{r.reference}</span> },
          ]}
        />
      </section>

      <section aria-labelledby="upcoming-heading">
        <div className="mb-3 flex items-end justify-between gap-2">
          <h2 id="upcoming-heading" className="text-lg font-bold text-ink-900">
            Upcoming reservations
          </h2>
          <Link href="/hotel/reservations?status=confirmed" className="text-sm font-medium text-brand-700 hover:underline">
            All reservations
          </Link>
        </div>
        <DataTable<Reservation>
          rows={nextStays}
          rowKey={(r) => r.id}
          empty="No upcoming confirmed reservations."
          columns={[
            { key: 'in', header: 'Check-in', cell: (r) => <span className="whitespace-nowrap">{formatDate(r.checkIn)}</span> },
            { key: 'n', header: 'Nights', cell: (r) => r.nights },
            { key: 'g', header: 'Guest', cell: (r) => <GuestCell r={r} /> },
            { key: 'rooms', header: 'Rooms', cell: (r) => r.rooms.map((x) => x.roomNumber).join(', ') },
            { key: 'st', header: 'Status', cell: (r) => <StatusBadge status={r.status} label={BOOKING_STATUS_LABELS[r.status]} /> },
            { key: 'tot', header: 'Total', className: 'text-right', cell: (r) => <Money amount={r.totalAmount} /> },
          ]}
        />
      </section>

      <Card className="mt-8">
        <p className="text-sm text-ink-500">
          Set what travellers see on the{' '}
          <Link href="/hotel/profile" className="font-medium text-brand-700 hover:underline">
            hotel profile
          </Link>{' '}
          and the check-in times and refund rules in{' '}
          <Link href="/hotel/policies" className="font-medium text-brand-700 hover:underline">
            Policies
          </Link>
          .
        </p>
      </Card>
    </>
  );
}

function GuestCell({ r }: { r: Reservation }) {
  return (
    <div className="min-w-0">
      <p className="font-medium text-ink-900">{r.guest.name}</p>
      <p className="text-xs text-ink-500">
        {r.totalAdults} adult{r.totalAdults === 1 ? '' : 's'}
        {r.totalChildren > 0 && `, ${r.totalChildren} child${r.totalChildren === 1 ? '' : 'ren'}`}
      </p>
    </div>
  );
}
