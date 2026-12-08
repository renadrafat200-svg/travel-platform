import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LinkTabs } from '@/components/ui/Tabs';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import { requireSession } from '@/lib/auth/session';
import {
  GROUP_LABELS,
  describeCounts,
  holdActive,
  routeLabel,
  type BookingGroup,
  type FlightBooking,
  formatUtc,
} from '@/lib/flight-bookings';
import { CABIN_LABELS } from '@/lib/flights';

export const metadata: Metadata = {
  title: 'My flights',
  robots: { index: false },
};

const GROUPS: BookingGroup[] = ['upcoming', 'past', 'cancelled'];
const EMPTY: Record<BookingGroup, string> = {
  upcoming: 'Flights you book will show here until they depart.',
  past: 'Trips you have completed will show here.',
  cancelled: 'Cancelled bookings and unpaid holds that expired show here, with any refund.',
};

/** FLT-25: my flight bookings grouped as upcoming / past / cancelled. Dynamic SSR, one group per tab. */
export default async function MyFlightsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSession(['user']);
  const sp = await searchParams;
  const group: BookingGroup = GROUPS.includes(sp.group as BookingGroup) ? (sp.group as BookingGroup) : 'upcoming';
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await apiServer<Paginated<FlightBooking>>('/flight-bookings', {
    query: { group, page, limit: 10 },
  });

  return (
    <>
      <PageHeader
        title="My flights"
        description="Your flight bookings, e-tickets and cancellations."
        actions={<ButtonLink href="/flights">Book a flight</ButtonLink>}
      />
      <div className="mb-5">
        <LinkTabs
          current={group}
          tabs={GROUPS.map((g) => ({
            id: g,
            href: `/account/flights?group=${g}`,
            label: GROUP_LABELS[g],
          }))}
        />
      </div>

      {data.items.length === 0 ? (
        <EmptyState
          title={`No ${GROUP_LABELS[group].toLowerCase()} flights`}
          message={EMPTY[group]}
          action={
            group === 'upcoming' ? (
              <Link href="/flights" className="text-sm font-medium text-brand-700 hover:underline">
                Search flights →
              </Link>
            ) : undefined
          }
        />
      ) : (
        <ul className="space-y-3">
          {data.items.map((b) => (
            <li key={b.id}>
              <Link
                href={`/account/flights/${b.id}`}
                className="block rounded-xl border border-ink-100 bg-white p-4 shadow-[0_1px_2px_rgb(16_24_56/0.04)] transition hover:border-brand-300"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium tracking-wide text-ink-500 uppercase">{b.reference}</p>
                    <p className="mt-1 text-lg font-semibold text-ink-900">{b.flights.map((f) => routeLabel(f.route)).join('  ·  ')}</p>
                    <p className="mt-1 text-sm text-ink-600">
                      {b.flights.map((f) => `${f.flightNumber} ${formatUtc(f.departureUtc)}`).join(' · ')}
                    </p>
                    <p className="mt-1 text-sm text-ink-500">
                      {describeCounts(b.passengerCounts)} · {CABIN_LABELS[b.flights[0]?.cabinClass ?? 'economy']}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <StatusBadge
                      status={b.status}
                      label={b.status === 'pending' ? (holdActive(b) ? 'awaiting payment' : 'hold expired') : undefined}
                    />
                    <Money amount={b.totalAmount} className="text-base font-semibold text-ink-900" />
                    {b.status === 'cancelled' && b.refundAmount ? (
                      <span className="text-xs text-ink-500">
                        Refund <Money amount={b.refundAmount} />
                      </span>
                    ) : null}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6">
        <Pagination page={data.page} totalPages={data.totalPages} pathname="/account/flights" searchParams={{ group }} />
      </div>
    </>
  );
}
