import type { Metadata } from 'next';
import Link from 'next/link';
import { FilterBar, FilterInput, FilterSelect } from '@/components/admin/FilterBar';
import { one, type AdminFlightBooking, type AdminHotelBooking, type Provider, type SearchParams } from '@/components/admin/types';
import { FilterError } from '@/components/admin/FilterError';
import { PageHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { Money } from '@/components/ui/Money';
import { Pagination } from '@/components/ui/Pagination';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { formatDeparture } from '@/lib/flight-bookings';

export const metadata: Metadata = { title: 'All bookings', robots: { index: false } };

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled', 'expired'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }));

/** ACC-17 (Member 1, Judy): every flight and hotel booking with filters. Dynamic SSR. */
export default async function AdminBookingsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const type = one(sp.type) === 'hotel' ? 'hotel' : 'flight';
  const query = {
    type,
    status: one(sp.status),
    from: one(sp.from),
    to: one(sp.to),
    userId: one(sp.userId),
    providerId: one(sp.providerId),
    page: Number(one(sp.page)) || 1,
    limit: 10,
  };
  let data: Paginated<AdminFlightBooking | AdminHotelBooking>;
  try {
    data = await apiServer<Paginated<AdminFlightBooking | AdminHotelBooking>>('/admin/bookings', { query });
  } catch (err) {
    return <FilterError title="All bookings" err={err} reset={`/admin/bookings?type=${type}`} />;
  }
  const [providers] = await Promise.all([
    apiServer<Paginated<Provider>>(type === 'flight' ? '/airlines' : '/hotels', { query: { includeInactive: true, limit: 100 } }).catch(() => null),
  ]);

  const tab = (t: 'flight' | 'hotel', label: string) => (
    <Link
      href={`/admin/bookings?type=${t}`}
      aria-current={t === type ? 'page' : undefined}
      className={cn(
        '-mb-px border-b-2 px-4 py-2 text-sm font-medium',
        t === type ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-600 hover:text-slate-900',
      )}
    >
      {label}
    </Link>
  );

  return (
    <>
      <PageHeader title="All bookings" description={`${data.total} ${type} booking${data.total === 1 ? '' : 's'}`} />
      <nav className="mb-4 flex border-b border-slate-200">
        {tab('flight', 'Flights')}
        {tab('hotel', 'Hotels')}
      </nav>
      <FilterBar action="/admin/bookings" resetHref={`/admin/bookings?type=${type}`}>
        <input suppressHydrationWarning type="hidden" name="type" value={type} />
        <FilterSelect label="Status" name="status" defaultValue={query.status} options={STATUSES} />
        <FilterSelect
          label={type === 'flight' ? 'Airline' : 'Hotel'}
          name="providerId"
          defaultValue={query.providerId}
          options={(providers?.items ?? []).map((p) => ({ value: p.id, label: p.name }))}
        />
        <FilterInput label={type === 'flight' ? 'Departs from' : 'Check-in from'} name="from" type="date" defaultValue={query.from} />
        <FilterInput label="To" name="to" type="date" defaultValue={query.to} />
        <FilterInput label="User id" name="userId" defaultValue={query.userId} placeholder="From the accounts page" />
      </FilterBar>

      {type === 'flight' ? (
        <DataTable
          rows={data.items as AdminFlightBooking[]}
          rowKey={(b) => b.id}
          empty="No flight bookings match these filters."
          columns={[
            { key: 'ref', header: 'Reference', cell: (b) => <span className="font-mono font-medium">{b.reference}</span> },
            {
              key: 'flights',
              header: 'Flights',
              cell: (b) => (
                <ul className="space-y-0.5">
                  {b.flights.map((f) => (
                    <li key={f.flightNumber + f.departureUtc}>
                      {f.flightNumber} {f.route} <span className="text-xs text-slate-500">· {formatDeparture(f)} · {f.cabinClass}</span>
                    </li>
                  ))}
                </ul>
              ),
            },
            {
              key: 'pax',
              header: 'Passengers',
              cell: (b) => (b.passengerCounts ? b.passengerCounts.adults + b.passengerCounts.children + b.passengerCounts.infants : '–'),
            },
            { key: 'status', header: 'Status', cell: (b) => <StatusBadge status={b.status} /> },
            { key: 'total', header: 'Total', cell: (b) => <Money amount={b.totalAmount} />, className: 'text-right' },
            { key: 'user', header: 'User', cell: (b) => <UserLink id={b.user} type={type} /> },
            { key: 'created', header: 'Booked', cell: (b) => formatDate(b.createdAt), className: 'whitespace-nowrap' },
          ]}
        />
      ) : (
        <DataTable
          rows={data.items as AdminHotelBooking[]}
          rowKey={(b) => b.id}
          empty="No hotel bookings match these filters."
          columns={[
            { key: 'ref', header: 'Reference', cell: (b) => <span className="font-mono font-medium">{b.reference}</span> },
            {
              key: 'hotel',
              header: 'Hotel',
              cell: (b) => (
                <div>
                  <p>{b.hotel.name}</p>
                  <p className="text-xs text-slate-500">{b.rooms.map((r) => `Room ${r.roomNumber} (${r.type})`).join(', ')}</p>
                </div>
              ),
            },
            {
              key: 'dates',
              header: 'Stay',
              cell: (b) => (
                <span className="whitespace-nowrap">
                  {formatDate(b.checkIn)} → {formatDate(b.checkOut)} <span className="text-xs text-slate-500">({b.nights} n.)</span>
                </span>
              ),
            },
            { key: 'status', header: 'Status', cell: (b) => <StatusBadge status={b.status} /> },
            { key: 'total', header: 'Total', cell: (b) => <Money amount={b.totalAmount} />, className: 'text-right' },
            { key: 'user', header: 'User', cell: (b) => <UserLink id={b.user} type={type} /> },
            { key: 'created', header: 'Booked', cell: (b) => formatDate(b.createdAt), className: 'whitespace-nowrap' },
          ]}
        />
      )}
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/admin/bookings" searchParams={sp} />
    </>
  );
}

/** Click to see all bookings of this user */
function UserLink({ id, type }: { id: string; type: string }) {
  return (
    <Link href={`/admin/bookings?type=${type}&userId=${id}`} className="font-mono text-xs text-brand-700 hover:underline" title="All bookings of this user">
      {id.slice(-6)}
    </Link>
  );
}
