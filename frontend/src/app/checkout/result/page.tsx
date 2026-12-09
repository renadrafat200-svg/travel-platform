import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AutoRefresh } from '@/components/payments/AutoRefresh';
import { ButtonLink } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { Alert, EmptyState, ErrorState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer, apiServerOrNull } from '@/lib/api/server';
import { messageOf } from '@/lib/api/types';
import { requireSession } from '@/lib/auth/session';
import { formatDateTime } from '@/lib/format';
import {
  BOOKING_TYPE_LABELS,
  bookingApiPath,
  bookingHref,
  checkoutHrefFor,
  type BookingStatusView,
  type Payment,
} from '@/lib/payments';

export const metadata: Metadata = { title: 'Payment result', robots: { index: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;

type Outcome = 'succeeded' | 'processing' | 'failed';

/**
 * PAY-01: what happened to a payment (succeeded / processing / failed) and what to do next.
 * /checkout/result?payment=<paymentId>. Dynamic SSR; refreshes itself while still processing.
 */
export default async function PaymentResultPage({ searchParams }: { searchParams: SP }) {
  await requireSession('any');
  const sp = await searchParams;
  const paymentId = Array.isArray(sp.payment) ? sp.payment[0] : sp.payment;

  if (!paymentId) {
    return (
      <Shell>
        <EmptyState
          title="No payment to show"
          message="Open this page from a booking you paid for."
          action={<ButtonLink href="/account">My account</ButtonLink>}
        />
      </Shell>
    );
  }

  let payment: Payment;
  try {
    payment = await apiServer<Payment>(`/payments/${encodeURIComponent(paymentId)}`);
  } catch (err) {
    return (
      <Shell>
        <ErrorState title="We could not load this payment" message={messageOf(err)} action={<ButtonLink href="/account">My account</ButtonLink>} />
      </Shell>
    );
  }
  const booking = await apiServerOrNull<BookingStatusView>(bookingApiPath(payment.bookingType, payment.bookingId));
  const bookingConfirmed = booking?.status === 'confirmed' || booking?.status === 'completed';
  const holdActive =
    booking?.status === 'pending' && !!booking.holdExpiresAt && new Date(booking.holdExpiresAt).getTime() > Date.now();

  // succeeded only once the webhook confirmed the booking; until then it is still processing
  const outcome: Outcome =
    payment.status === 'succeeded'
      ? bookingConfirmed
        ? 'succeeded'
        : 'processing'
      : payment.status === 'pending'
        ? 'processing'
        : 'failed';

  const label = `${BOOKING_TYPE_LABELS[payment.bookingType]}${booking ? ` ${booking.reference}` : ''}`;
  const viewBooking = (
    <ButtonLink href={bookingHref(payment.bookingType, payment.bookingId)} variant={outcome === 'succeeded' ? 'primary' : 'secondary'}>
      View booking
    </ButtonLink>
  );

  return (
    <Shell>
      {outcome === 'processing' && payment.status === 'succeeded' && <AutoRefresh />}
      <Card className="space-y-5">
        <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
          <OutcomeIcon outcome={outcome} />
          <div>
            <h2 className="text-xl font-semibold text-ink-900">
              {outcome === 'succeeded'
                ? 'Payment succeeded'
                : outcome === 'processing'
                  ? payment.status === 'succeeded'
                    ? 'Payment received, confirming your booking'
                    : 'Payment not finished yet'
                  : payment.status === 'refunded'
                    ? 'Payment refunded'
                    : payment.status === 'cancelled'
                      ? 'Payment cancelled'
                      : 'Payment failed'}
            </h2>
            <p className="text-sm text-ink-500">{label}</p>
          </div>
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <Item label="Amount">
            <Money amount={payment.amount} currency={payment.currency} className="font-semibold text-ink-900" />
          </Item>
          <Item label="Status">
            <StatusBadge status={outcome === 'failed' ? payment.status : outcome} />
          </Item>
          <Item label="Last update">{formatDateTime(payment.updatedAt)}</Item>
        </dl>

        <div>
          <h3 className="mb-2 font-semibold text-ink-900">Next steps</h3>
          {outcome === 'succeeded' && (
            <Alert kind="success">
              Your booking is confirmed. You will find it, with its details{payment.bookingType === 'flight' ? ' and e-ticket' : ''}, in your
              account. We also sent you a notification.
            </Alert>
          )}
          {outcome === 'processing' && payment.status === 'succeeded' && (
            <Alert kind="info">
              Stripe took the payment and is telling us about it. This page updates by itself; it usually takes a few seconds.
            </Alert>
          )}
          {outcome === 'processing' && payment.status === 'pending' && (
            <Alert kind="info">
              {holdActive
                ? 'This payment was started but not completed. You can finish it from the booking page before the hold ends.'
                : 'This payment was not completed. If the hold has ended, you were not charged.'}
            </Alert>
          )}
          {outcome === 'failed' && payment.status === 'failed' && (
            <Alert kind="error">
              {payment.lastError ?? 'Your card was declined.'} You were not charged.{' '}
              {holdActive ? 'You can try again with the same or another card before the hold ends.' : 'The hold has ended; please book again.'}
            </Alert>
          )}
          {payment.status === 'cancelled' && (
            <Alert kind="warning">The hold ended (or a newer payment replaced this one), so this payment was cancelled and you were not charged.</Alert>
          )}
          {payment.status === 'refunded' && (
            <Alert kind="warning">
              The payment arrived after the hold ended, so the booking could not be confirmed and the money was sent back to your card.
            </Alert>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          {outcome !== 'succeeded' && holdActive && (
            <ButtonLink href={checkoutHrefFor(payment.bookingType, payment.bookingId)}>
              {payment.status === 'failed' ? 'Try again' : 'Finish paying'}
            </ButtonLink>
          )}
          {payment.status === 'refunded' && <ButtonLink href="/account/refunds">My refunds</ButtonLink>}
          {viewBooking}
          {outcome !== 'succeeded' && !holdActive && (
            <ButtonLink href={payment.bookingType === 'flight' ? '/flights' : '/hotels'} variant="ghost">
              Search again
            </ButtonLink>
          )}
        </div>
      </Card>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <PageHeader title="Payment result" />
      {children}
    </div>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-ink-50 px-3 py-2">
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function OutcomeIcon({ outcome }: { outcome: Outcome }) {
  const style = {
    succeeded: 'bg-emerald-100 text-emerald-700',
    processing: 'bg-sky-100 text-sky-700',
    failed: 'bg-red-100 text-red-700',
  }[outcome];
  return (
    <span aria-hidden className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-2xl ${style}`}>
      {outcome === 'succeeded' ? '✓' : outcome === 'processing' ? '…' : '✕'}
    </span>
  );
}
