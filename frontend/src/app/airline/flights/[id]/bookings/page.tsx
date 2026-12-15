import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { FileDownloadButton } from '@/components/ui/FileDownloadButton';
import { Money } from '@/components/ui/Money';
import { Pagination } from '@/components/ui/Pagination';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LinkTabs } from '@/components/ui/Tabs';
import { apiServer } from '@/lib/api/server';
import { ApiError, type Paginated } from '@/lib/api/types';
import { requireSession } from '@/lib/auth/session';
import { describeCounts, routeLabel, type FlightBookingRow, type FlightBookingStatus, formatDeparture } from '@/lib/flight-bookings';
import { CABIN_LABELS } from '@/lib/flights';
import { formatDateTime } from '@/lib/format';

export const metadata: Metadata = {
  title: 'Flight bookings',
  robots: { index: false },
};

type Data = Paginated<FlightBookingRow> & {
  flight: {
    id: string;
    flightNumber: string;
    route?: string;
    departureUtc?: string;
    departureLocal?: string;
    status: string;
  };
};

const STATUSES: FlightBookingStatus[] = ['confirmed', 'pending', 'completed', 'cancelled', 'expired'];

/** FLT-29: an airline moderator sees who booked one of their flights. Dynamic SSR. */
export default async function FlightBookingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireSession(['airline_moderator']);
  const { id } = await params;
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status as FlightBookingStatus) ? (sp.status as FlightBookingStatus) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);

  let data: Data;
  try {
    data = await apiServer<Data>(`/flights/${encodeURIComponent(id)}/bookings`, { query: { status, page, limit: 10 } });
  } catch (err) {
    // 403: another airline's flight; 404 / 400: unknown id
    if (err instanceof ApiError && [400, 403, 404].includes(err.status)) notFound();
    throw err;
  }
  const base = `/airline/flights/${id}/bookings`;

  return (
    <>
      <Link href={`/airline/flights/${id}`} className="mb-3 inline-block text-sm text-brand-700 hover:underline">
        ← Manage flight
      </Link>
      <PageHeader
        title={`Bookings on ${data.flight.flightNumber}`}
        description={[
          data.flight.route ? routeLabel(data.flight.route) : null,
          data.flight.departureUtc ? formatDeparture({ ...data.flight, departureUtc: data.flight.departureUtc }) : null,
          `${data.total} booking${data.total === 1 ? '' : 's'}`,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <FileDownloadButton path={`/flights/${id}/passengers/export`} fileName={`passengers-${data.flight.flightNumber}.csv`}>
            Passenger list (CSV)
          </FileDownloadButton>
        }
      />

      <div className="mb-4">
        <LinkTabs
          current={status ?? 'all'}
          tabs={[
            { id: 'all', href: base, label: 'All' },
            ...STATUSES.map((s) => ({
              id: s,
              href: `${base}?status=${s}`,
              label: s[0].toUpperCase() + s.slice(1),
            })),
          ]}
        />
      </div>

      <DataTable
        rows={data.items}
        rowKey={(b) => b.id}
        empty={status ? `No ${status} bookings on this flight.` : 'Nobody has booked this flight yet.'}
        columns={[
          {
            key: 'ref',
            header: 'Reference',
            cell: (b) => <span className="font-medium">{b.reference}</span>,
          },
          {
            key: 'pax',
            header: 'Passengers',
            cell: (b) => (
              <div>
                <p>{b.passengers.length ? b.passengers.join(', ') : <span className="text-ink-400">Details not added</span>}</p>
                <p className="text-xs text-ink-500">{describeCounts(b.passengerCounts)}</p>
              </div>
            ),
          },
          {
            key: 'cabin',
            header: 'Cabin',
            cell: (b) => `${CABIN_LABELS[b.cabinClass]} · ${b.seats} seat${b.seats === 1 ? '' : 's'}`,
          },
          {
            key: 'amount',
            header: 'Amount',
            cell: (b) => <Money amount={b.amount} currency={b.currency} />,
            className: 'text-right',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (b) => <StatusBadge status={b.status} />,
          },
          {
            key: 'when',
            header: 'Booked',
            cell: (b) => <span className="text-xs text-ink-500">{formatDateTime(b.confirmedAt ?? b.createdAt)}</span>,
          },
        ]}
      />

      <div className="mt-6">
        <Pagination page={data.page} totalPages={data.totalPages} pathname={base} searchParams={status ? { status } : {}} />
      </div>
    </>
  );
}
