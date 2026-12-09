import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { Alert, ErrorState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer, apiServerOrNull } from '@/lib/api/server';
import { ApiError, messageOf } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';
import {
  BOOKING_TYPE_LABELS,
  REFUND_STATUS_TEXT,
  bookingApiPath,
  bookingHref,
  paymentResultHref,
  refundReasonLabel,
  type BookingStatusView,
  type Refund,
} from '@/lib/payments';

export const metadata: Metadata = { title: 'Refund', robots: { index: false } };

type Props = { params: Promise<{ id: string }> };

/** PAY-03: one refund in detail (Dynamic SSR, owner or admin) */
export default async function RefundPage({ params }: Props) {
  const { id } = await params;
  let refund: Refund;
  try {
    refund = await apiServer<Refund>(`/refunds/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    return (
      <>
        <PageHeader title="Refund" />
        <ErrorState title="We could not load this refund" message={messageOf(err)} action={<ButtonLink href="/account/refunds">All refunds</ButtonLink>} />
      </>
    );
  }
  const booking = await apiServerOrNull<BookingStatusView>(bookingApiPath(refund.bookingType, refund.bookingId));

  return (
    <>
      <Link href="/account/refunds" className="mb-3 inline-block text-sm text-ink-500 hover:text-ink-900">
        ← All refunds
      </Link>
      <PageHeader title="Refund" description={`${BOOKING_TYPE_LABELS[refund.bookingType]}${booking ? ` ${booking.reference}` : ''}`} />
      <div className="space-y-4">
        <Card className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Money amount={refund.amount} currency={refund.currency} className="font-display text-3xl font-bold text-ink-900" />
            <StatusBadge status={refund.status} className="text-sm" />
          </div>
          <Alert kind={refund.status === 'failed' ? 'error' : refund.status === 'refunded' ? 'success' : 'info'}>
            {REFUND_STATUS_TEXT[refund.status]}
          </Alert>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Item label="Booking">
              <Link href={bookingHref(refund.bookingType, refund.bookingId)} className="font-medium text-brand-700 hover:underline">
                {booking?.reference ?? 'View booking'}
              </Link>
              {booking && <StatusBadge status={booking.status} className="ml-2" />}
            </Item>
            <Item label="Why">{refundReasonLabel(refund.reason)}</Item>
            <Item label="Requested">{formatDateTime(refund.createdAt)}</Item>
            <Item label="Last update">{formatDateTime(refund.updatedAt)}</Item>
            <Item label="Original payment">
              <Link href={paymentResultHref(refund.paymentId)} className="text-brand-700 hover:underline">
                See payment
              </Link>
            </Item>
            {refund.stripeRefundId && (
              <Item label="Stripe reference">
                <span className="font-mono text-xs break-all">{refund.stripeRefundId}</span>
              </Item>
            )}
          </dl>
        </Card>
        <p className="text-xs text-ink-500">
          Refunds go back to the card used for the booking. Banks usually show them within 5–10 business days after the status is
          Refunded.
        </p>
      </div>
    </>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-ink-50 px-3 py-2">
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="mt-0.5 text-ink-900">{children}</dd>
    </div>
  );
}
