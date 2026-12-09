import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer, apiServerOrNull } from '@/lib/api/server';
import { messageOf, type Paginated } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { BOOKING_TYPE_LABELS, bookingApiPath, bookingHref, refundReasonLabel, type BookingStatusView, type Refund } from '@/lib/payments';

export const metadata: Metadata = { title: 'My refunds', robots: { index: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;

/** PAY-03: my refunds, newest first, with the booking each belongs to (Dynamic SSR) */
export default async function MyRefundsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  let data: Paginated<Refund>;
  try {
    data = await apiServer<Paginated<Refund>>('/refunds', { query: { page, limit: 10 } });
  } catch (err) {
    return (
      <>
        <PageHeader title="Refunds" />
        <ErrorState title="We could not load your refunds" message={messageOf(err)} />
      </>
    );
  }

  // The booking reference for each refund (a refund only stores the booking id)
  const bookings = await Promise.all(
    data.items.map((r) => apiServerOrNull<BookingStatusView>(bookingApiPath(r.bookingType, r.bookingId))),
  );

  return (
    <>
      <PageHeader
        title="Refunds"
        description="Money sent back to your card after a cancellation. Refunds usually show on your statement within 5–10 business days."
      />
      {data.items.length === 0 ? (
        <EmptyState
          title="No refunds"
          message="When you cancel a paid booking and a refund is due under the provider’s policy, it appears here."
          action={<ButtonLink href="/account/flights" variant="secondary">My flights</ButtonLink>}
        />
      ) : (
        <ul className="space-y-3">
          {data.items.map((r, i) => {
            const ref = bookings[i]?.reference;
            return (
              <li key={r.id} className="rounded-xl border border-ink-100 bg-white p-4 shadow-[0_1px_2px_rgb(16_24_56/0.04)]">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Money amount={r.amount} currency={r.currency} className="font-display text-xl font-bold text-ink-900" />
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="mt-1 text-sm text-ink-700">
                      {BOOKING_TYPE_LABELS[r.bookingType]}{' '}
                      <Link href={bookingHref(r.bookingType, r.bookingId)} className="font-medium text-brand-700 hover:underline">
                        {ref ?? 'view booking'}
                      </Link>
                    </p>
                    <p className="text-xs text-ink-500">
                      {refundReasonLabel(r.reason)} · {formatDate(r.createdAt)}
                    </p>
                  </div>
                  <ButtonLink href={`/account/refunds/${r.id}`} variant="secondary" size="sm" className="self-start sm:self-center">
                    Details
                  </ButtonLink>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={data.page} totalPages={data.totalPages} pathname="/account/refunds" searchParams={sp} />
    </>
  );
}
