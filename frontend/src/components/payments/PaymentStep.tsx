'use client';

import { CardElement, Elements, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe, type Stripe, type StripeCardElementChangeEvent } from '@stripe/stripe-js';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { HoldCountdown } from '@/components/ui/HoldCountdown';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Money } from '@/components/ui/Money';
import { Spinner } from '@/components/ui/Spinner';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import {
  BOOKING_TYPE_LABELS,
  POLICIES_ACCEPTED_EVENT,
  bookingApiPath,
  bookingHref,
  notifyNotificationsChanged,
  paymentResultHref,
  type BookingPolicies,
  type BookingStatusView,
  type BookingType,
  type Payment,
  type PaymentStart,
  type PoliciesAcceptedDetail,
} from '@/lib/payments';

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
/** Loaded once for the whole app (Stripe's own advice) */
let stripePromise: Promise<Stripe | null> | null = null;
function getStripe() {
  stripePromise ??= PUBLISHABLE_KEY ? loadStripe(PUBLISHABLE_KEY) : Promise.resolve(null);
  return stripePromise;
}

/** How often we ask the backend whether the Stripe webhook confirmed the booking */
const POLL_MS = 3000;
/** After this long we say "still processing" (and keep checking) */
const SLOW_AFTER_MS = 45000;

interface Props {
  type: BookingType;
  bookingId: string;
  /** The USD total */
  amount: number;
  /** ISO time the hold ends */
  holdExpiresAt: string;
}

/**
 * PAY-01: card payment with Stripe Elements for one held booking (flight or hotel).
 *
 *   <PaymentStep type="hotel" bookingId={booking.id} amount={booking.totalAmount} holdExpiresAt={booking.holdExpiresAt ?? ''} />
 *
 * Locked until the policies are accepted (it listens to <PoliciesStep> on the same page).
 * The card number only goes to Stripe (CardElement is an iframe); our backend only creates the
 * PaymentIntent and confirms the booking when Stripe's webhook arrives, which we wait for here.
 */
export function PaymentStep(props: Props) {
  if (!PUBLISHABLE_KEY) {
    return (
      <Card>
        <h2 className="mb-2 text-lg font-semibold text-ink-900">Payment</h2>
        <Alert kind="error">
          Card payments are not set up: NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is missing in frontend/.env.local. Add it and restart the
          frontend.
        </Alert>
      </Card>
    );
  }
  return (
    <Elements stripe={getStripe()} options={{ appearance: { theme: 'stripe' } }}>
      <PaymentForm {...props} />
    </Elements>
  );
}

type Phase =
  | 'ready' // waiting for the card and the click on Pay
  | 'paying' // Stripe is confirming the card
  | 'declined' // card refused: show the reason and "Try again"
  | 'waiting' // paid; waiting for the webhook to confirm the booking
  | 'confirmed' // booking confirmed
  | 'refunded'; // paid too late, the money was sent back

function PaymentForm({ type, bookingId, amount, holdExpiresAt }: Props) {
  const stripe = useStripe();
  const elements = useElements();

  const [accepted, setAccepted] = useState<boolean | null>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const [payment, setPayment] = useState<PaymentStart | null>(null);
  /** The current clientSecret was already used for a declined attempt: a retry is needed first */
  const [needsRetry, setNeedsRetry] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cardComplete, setCardComplete] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [expired, setExpired] = useState(() => !!holdExpiresAt && new Date(holdExpiresAt).getTime() <= Date.now());
  const [slow, setSlow] = useState(false);
  const [reference, setReference] = useState<string | null>(null);

  // ---- Are the policies accepted? (asked once, then told by <PoliciesStep>) ----------------
  useEffect(() => {
    let alive = true;
    apiClient<BookingPolicies>(`/bookings/${type}/${encodeURIComponent(bookingId)}/policies`)
      .then((p) => {
        if (!alive) return;
        setAccepted((a) => a || p.accepted);
        setReference(p.reference);
      })
      .catch(() => alive && setAccepted((a) => a ?? false));
    const onAccepted = (e: Event) => {
      const d = (e as CustomEvent<PoliciesAcceptedDetail>).detail;
      if (d?.type === type && d.bookingId === bookingId) setAccepted(true);
    };
    window.addEventListener(POLICIES_ACCEPTED_EVENT, onAccepted);
    return () => {
      alive = false;
      window.removeEventListener(POLICIES_ACCEPTED_EVENT, onAccepted);
    };
  }, [type, bookingId]);

  const onExpire = useCallback(() => setExpired(true), []);

  // ---- After paying: wait for the webhook to confirm the booking ------------------------
  const paymentId = payment?.paymentId;
  const startedWaiting = useRef(0);
  useEffect(() => {
    if (phase !== 'waiting' || !paymentId) return;
    startedWaiting.current = Date.now();
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        const p = await apiClient<Payment>(`/payments/${encodeURIComponent(paymentId)}`);
        if (!alive) return;
        if (p.status === 'refunded') {
          setPhase('refunded');
          notifyNotificationsChanged();
          return;
        }
        if (p.status === 'failed') {
          setError(p.lastError ?? 'Your card was declined.');
          setNeedsRetry(true);
          setPhase('declined');
          return;
        }
        if (p.status === 'succeeded') {
          const b = await apiClient<BookingStatusView>(bookingApiPath(type, bookingId));
          if (!alive) return;
          setReference(b.reference);
          if (b.status === 'confirmed' || b.status === 'completed') {
            setPhase('confirmed');
            notifyNotificationsChanged();
            return;
          }
        }
      } catch {
        // A network hiccup: keep checking
      }
      if (!alive) return;
      if (Date.now() - startedWaiting.current > SLOW_AFTER_MS) setSlow(true);
      timer = setTimeout(() => void check(), POLL_MS);
    };
    void check();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [phase, paymentId, type, bookingId]);

  // ---- Paying ---------------------------------------------------------------------------
  async function pay() {
    setConfirmOpen(false);
    if (!stripe || !elements) return;
    const card = elements.getElement(CardElement);
    if (!card) return;
    setError(null);
    setPhase('paying');
    try {
      // Reuse the PaymentIntent we already have; otherwise ask the backend for one
      let current = payment;
      if (!current) {
        current = await apiClient<PaymentStart>('/payments', { method: 'POST', json: { bookingType: type, bookingId } });
        setPayment(current);
      }
      if (current.status === 'succeeded') {
        setPhase('waiting');
        return;
      }

      const result = await stripe.confirmCardPayment(current.clientSecret, { payment_method: { card } });
      if (result.error) {
        const pi = result.error.payment_intent;
        if (pi?.status === 'succeeded' || pi?.status === 'processing') {
          setPhase('waiting');
          return;
        }
        setError(result.error.message ?? 'Your card was declined.');
        // A refused card needs a new attempt (POST /payments/:id/retry); a typo in the form does not
        const declined = result.error.type === 'card_error' || pi?.status === 'requires_payment_method';
        setNeedsRetry(declined);
        setPhase(declined ? 'declined' : 'ready');
        return;
      }
      setPhase('waiting');
    } catch (err) {
      setError(messageOf(err));
      setPhase('ready');
    }
  }

  async function retry() {
    if (!payment) return;
    setRetrying(true);
    setError(null);
    try {
      const next = await apiClient<PaymentStart>(`/payments/${encodeURIComponent(payment.paymentId)}/retry`, {
        method: 'POST',
        json: {},
      });
      setPayment(next);
      setNeedsRetry(false);
      setPhase('ready');
      elements?.getElement(CardElement)?.clear();
      setCardComplete(false);
      elements?.getElement(CardElement)?.focus();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setRetrying(false);
    }
  }

  const onCardChange = (e: StripeCardElementChangeEvent) => {
    setCardComplete(e.complete);
    setCardError(e.error?.message ?? null);
  };

  // ---- Finished states ----------------------------------------------------------------
  if (phase === 'confirmed') {
    return (
      <Card>
        <div className="space-y-4 text-center sm:text-left">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700 sm:mx-0" aria-hidden>
            ✓
          </div>
          <div>
            <h2 className="text-xl font-semibold text-ink-900">Payment received, you are booked!</h2>
            <p className="mt-1 text-sm text-ink-500">
              {BOOKING_TYPE_LABELS[type]} {reference ?? ''} is confirmed. We also sent you a notification and an email.
            </p>
          </div>
          <p className="text-sm text-ink-700">
            Paid: <Money amount={payment?.amount ?? amount} className="font-semibold" />
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <ButtonLink href={bookingHref(type, bookingId)}>View my booking</ButtonLink>
            {payment && (
              <ButtonLink href={paymentResultHref(payment.paymentId)} variant="secondary">
                Payment details
              </ButtonLink>
            )}
          </div>
        </div>
      </Card>
    );
  }

  if (phase === 'refunded') {
    return (
      <Card>
        <h2 className="mb-3 text-lg font-semibold text-ink-900">Payment</h2>
        <Alert kind="warning">
          Your payment arrived after the hold ended, so the booking could not be confirmed. The full amount is being refunded to your card
          automatically.
        </Alert>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <ButtonLink href="/account/refunds">See my refunds</ButtonLink>
          <ButtonLink href={type === 'flight' ? '/flights' : '/hotels'} variant="secondary">
            Search again
          </ButtonLink>
        </div>
      </Card>
    );
  }

  if (phase === 'waiting') {
    return (
      <Card>
        <div role="status" className="flex flex-col items-center gap-3 py-6 text-center">
          <Spinner size="lg" className="text-brand-600" />
          <p className="font-semibold text-ink-900">Payment accepted. Confirming your booking…</p>
          <p className="max-w-md text-sm text-ink-500">
            Stripe is letting us know your payment went through. This usually takes a few seconds; please keep this page open.
          </p>
          {slow && payment && (
            <Alert kind="info">
              This is taking longer than usual. Your payment is safe; you can wait here or check the{' '}
              <Link href={paymentResultHref(payment.paymentId)} className="font-medium underline">
                payment status page
              </Link>{' '}
              later.
            </Alert>
          )}
        </div>
      </Card>
    );
  }

  // ---- The form -------------------------------------------------------------------------
  const locked = accepted !== true || expired;
  const busy = phase === 'paying';
  const canPay = !locked && !busy && !needsRetry && !!stripe && cardComplete;

  return (
    <Card>
      <section aria-labelledby="payment-step-title" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="payment-step-title" className="text-lg font-semibold text-ink-900">
            Payment
          </h2>
          {holdExpiresAt && <HoldCountdown expiresAt={holdExpiresAt} onExpire={onExpire} />}
        </div>

        <div className="flex items-baseline justify-between gap-3 rounded-lg bg-ink-50 px-4 py-3">
          <span className="text-sm text-ink-700">Total to pay</span>
          <Money amount={amount} className="font-display text-2xl font-bold text-ink-900" />
        </div>

        {expired ? (
          <Alert kind="warning">
            The hold ended before payment, so {type === 'flight' ? 'the seats were' : 'the rooms were'} released and you were not charged.
            Please search again; they may still be free.{' '}
            <Link href={type === 'flight' ? '/flights' : '/hotels'} className="font-medium underline">
              Search again
            </Link>
          </Alert>
        ) : accepted === null ? (
          <p className="flex items-center gap-2 text-sm text-ink-500">
            <Spinner size="sm" className="text-brand-600" /> Checking the policies…
          </p>
        ) : (
          !accepted && <Alert kind="info">Accept the policies above to unlock the payment.</Alert>
        )}

        <div aria-disabled={locked} className={cn('space-y-1', locked && 'pointer-events-none opacity-50')}>
          <label className="block text-sm font-medium text-slate-700">Card details</label>
          <div
            className={cn(
              'rounded-lg border bg-white px-3 py-3 transition-colors',
              cardError ? 'border-red-500' : 'border-ink-200 focus-within:border-brand-600 focus-within:ring-4 focus-within:ring-brand-600/15',
            )}
          >
            <CardElement
              onChange={onCardChange}
              options={{
                disabled: locked || busy || needsRetry,
                hidePostalCode: true,
                style: {
                  base: { fontSize: '16px', color: '#101828', '::placeholder': { color: '#98a2b3' } },
                  invalid: { color: '#b42318' },
                },
              }}
            />
          </div>
          {cardError ? (
            <p className="text-sm text-red-600" role="alert">
              {cardError}
            </p>
          ) : (
            <p className="text-xs text-ink-500">
              <span aria-hidden>🔒</span> Your card details go straight to Stripe; we never see or store them.
            </p>
          )}
        </div>

        {error && (
          <Alert kind="error">
            <p className="font-medium">{phase === 'declined' ? 'Payment declined' : 'Payment not completed'}</p>
            <p>{error}</p>
          </Alert>
        )}

        {phase === 'declined' && needsRetry ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button onClick={() => void retry()} loading={retrying} disabled={expired} className="w-full sm:w-auto">
              Try again
            </Button>
            <p className="text-xs text-ink-500">You were not charged. You can use the same card or another one.</p>
          </div>
        ) : (
          <Button size="lg" onClick={() => setConfirmOpen(true)} disabled={!canPay} loading={busy} className="w-full">
            {busy ? 'Processing…' : `Pay ${formatMoney(amount)}`}
          </Button>
        )}

        <p className="text-center text-xs text-ink-500">
          Test mode: use card 4242 4242 4242 4242 (or 4000 0000 0000 0002 to see a decline), any future date and any CVC.
        </p>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title={`Pay ${formatMoney(amount)}?`}
        message={
          <>
            Your card will be charged <Money amount={amount} className="font-semibold" /> for {BOOKING_TYPE_LABELS[type].toLowerCase()}
            {reference ? ` ${reference}` : ''}. Refunds after this follow the cancellation policy you accepted.
          </>
        }
        confirmLabel="Pay now"
        onConfirm={() => void pay()}
        onCancel={() => setConfirmOpen(false)}
      />
    </Card>
  );
}
