import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/Field';
import { Pagination } from '@/components/ui/Pagination';
import { Alert } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import { cn } from '@/lib/cn';
import { formatLocalTime } from '@/lib/format';
import type { Airline, Flight, FlightStatus } from '@/lib/flights';

export const metadata: Metadata = { title: 'Airline dashboard', robots: { index: false } };

const STATUSES: { id?: FlightStatus; label: string }[] = [
  { label: 'All' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'departed', label: 'Departed' },
  { id: 'cancelled', label: 'Cancelled' },
];

type SP = Record<string, string | undefined>;

/**
 * Airline moderator dashboard (Dynamic SSR, the layout checks the role).
 * The backend only ever returns the moderator's own airline's flights (GET /flights/mine).
 */
export default async function AirlineDashboard({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const status = STATUSES.some((s) => s.id === sp.status) ? (sp.status as FlightStatus) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const order = sp.order === 'desc' ? 'desc' : 'asc';
  const flightNumber = sp.flightNumber?.trim() || undefined;

  const count = (s: FlightStatus) =>
    apiServer<Paginated<Flight>>('/flights/mine', { query: { status: s, limit: 1 } }).then((r) => r.total);

  const [airline, flights, scheduled, departed, cancelled] = await Promise.all([
    apiServer<Airline>('/airlines/mine'),
    apiServer<Paginated<Flight>>('/flights/mine', { query: { status, flightNumber, page, limit: 10, order } }),
    count('scheduled'),
    count('departed'),
    count('cancelled'),
  ]);

  const link = (changes: SP) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...changes })) if (v) qs.set(k, v);
    const s = qs.toString();
    return s ? `/airline?${s}` : '/airline';
  };

  return (
    <>
      <PageHeader
        title={airline.name}
        description={`${airline.iataCode} · ${airline.country} · your flights, in each airport’s local time`}
        actions={<ButtonLink href="/airline/flights/new">+ New flight</ButtonLink>}
      />

      {!airline.isActive && (
        <div className="mb-6">
          <Alert kind="warning">
            An administrator deactivated this airline. Its flights are hidden from search and cannot be booked; existing
            bookings stay valid.
          </Alert>
        </div>
      )}

      <dl className="mb-6 grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Scheduled', value: scheduled, href: link({ status: 'scheduled', page: undefined }) },
          { label: 'Departed', value: departed, href: link({ status: 'departed', page: undefined }) },
          { label: 'Cancelled', value: cancelled, href: link({ status: 'cancelled', page: undefined }) },
        ].map((s) => (
          <Link key={s.label} href={s.href} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand-300">
            <dt className="text-sm text-slate-500">{s.label} flights</dt>
            <dd className="text-2xl font-bold text-slate-900 tabular-nums">{s.value}</dd>
          </Link>
        ))}
      </dl>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <nav aria-label="Flight status" className="flex overflow-x-auto border-b border-slate-200">
          {STATUSES.map((s) => (
            <Link
              key={s.label}
              href={link({ status: s.id, page: undefined })}
              aria-current={s.id === status ? 'page' : undefined}
              className={cn(
                '-mb-px border-b-2 px-4 py-2 text-sm font-medium whitespace-nowrap',
                s.id === status ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-600 hover:text-slate-900',
              )}
            >
              {s.label}
            </Link>
          ))}
        </nav>
        <form action="/airline" className="flex gap-2" role="search">
          {status && <input type="hidden" name="status" value={status} />}
          <label htmlFor="fn" className="sr-only">Flight number</label>
          <Input id="fn" name="flightNumber" placeholder="Flight number, e.g. MS777" defaultValue={flightNumber} className="w-52" />
          <button type="submit" className="rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium hover:bg-slate-50">
            Find
          </button>
        </form>
      </div>

      <DataTable<Flight>
        rows={flights.items}
        rowKey={(f) => f.id}
        empty={
          flightNumber || status ? (
            <>No flights match. <Link href="/airline" className="text-brand-700 hover:underline">Show all</Link></>
          ) : (
            <>No flights yet. <Link href="/airline/flights/new" className="text-brand-700 hover:underline">Create your first flight</Link></>
          )
        }
        columns={[
          {
            key: 'no',
            header: 'Flight',
            cell: (f) => (
              <Link href={`/airline/flights/${f.id}`} className="font-semibold text-brand-700 hover:underline">
                {f.flightNumber}
              </Link>
            ),
          },
          { key: 'route', header: 'Route', cell: (f) => `${f.departure.airport} → ${f.arrival.airport}` },
          {
            key: 'dep',
            header: (
              <Link href={link({ order: order === 'asc' ? 'desc' : 'asc', page: undefined })} className="hover:underline">
                Departs (local) {order === 'asc' ? '↑' : '↓'}
              </Link>
            ),
            cell: (f) => (f.departure.localTime ? formatLocalTime(f.departure.localTime) : '—'),
          },
          { key: 'arr', header: 'Arrives (local)', cell: (f) => (f.arrival.localTime ? formatLocalTime(f.arrival.localTime) : '—') },
          { key: 'status', header: 'Status', cell: (f) => <StatusBadge status={f.status} /> },
          {
            key: 'seats',
            header: 'Seats taken',
            cell: (f) => {
              const total = f.cabins.reduce((n, c) => n + c.totalSeats, 0);
              const sold = f.cabins.reduce((n, c) => n + c.totalSeats - c.availableSeats, 0);
              return f.cabins.length ? `${sold} / ${total}` : <span className="text-amber-700">No cabins</span>;
            },
          },
          {
            key: 'manage',
            header: <span className="sr-only">Actions</span>,
            className: 'text-right',
            cell: (f) => (
              <ButtonLink href={`/airline/flights/${f.id}`} size="sm" variant="secondary">
                Manage
              </ButtonLink>
            ),
          },
        ]}
      />
      <Pagination page={flights.page} totalPages={flights.totalPages} pathname="/airline" searchParams={sp} />
    </>
  );
}
