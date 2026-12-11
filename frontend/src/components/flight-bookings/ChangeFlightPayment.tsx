'use client';

import { CardElement, Elements, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HoldCountdown } from '@/components/ui/HoldCountdown';
import { Money } from '@/components/ui/Money';
import { Spinner } from '@/components/ui/Spinner';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { FlightBooking } from '@/lib/flight-bookings';
import { notifyNotificationsChanged, type Payment } from '@/lib/payments';

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
let stripePromise: Promise<Stripe | null> | null = null;
const getStripe = () => (stripePromise ??= PUBLISHABLE_KEY ? loadStripe(PUBLISHABLE_KEY) : Promise.resolve(null));

interface ChangeStart {
  paymentId: string;
  clientSecret: string | null;
  status: string;
  change: { difference: number; expiresAt: string; legIndex: number; newFlightId: string };
}

interface Props {
  bookingId: string;
  currentFlightId: string;
  newFlightId: string;
  newFlightNumber: string;
  difference: number;
  /** Called once the webhook applied the change */
  onDone: () => void;
  /** Called after "Back" (the held seats are released) */
  onBack: () => void;
}

/**
 * FLT-27 (bonus): pay the fare difference to move to a more expensive flight.
 * The card goes only to Stripe (CardElement). The backend holds the seats on the new flight for
 * 10 minutes and applies the change only when Stripe's webhook confirms the payment; we wait for it.
 */
export function ChangeFlightPayment(props: Props) {
  if (!PUBLISHABLE_KEY) {
    return <Alert kind="error">Card payments are not set up: NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is missing in frontend/.env.local.</Alert>;
  }
  return (
    <Elements stripe={getStripe()} options={{ appearance: { theme: 'stripe' } }}>
      <PayDifference {...props} />
    </Elements>
  );
}

function PayDifference({ bookingId, currentFlightId, newFlightId, newFlightNumber, difference, onDone, onBack }: Props) {
  const stripe = useStripe();
  const elements = useElements();
  const [phase, setPhase] = useState<'ready' | 'paying' | 'waiting' | 'done' | 'expired'>('ready');
  const [error, setError] = useState<string | null>(null);
  const [cardComplete, setCardComplete] = useState(false);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const started = useRef(0);

  // Wait for the webhook: the booking shows the new flight once the change is applied
  useEffect(() => {
    if (phase !== 'waiting' || !paymentId) return;
    started.current = Date.now();
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        const b = await apiClient<FlightBooking>(`/flight-bookings/${bookingId}`);
        if (!alive) return;
        if (b.flights.some((f) => f.flightId === newFlightId)) {
          setPhase('done');
          notifyNotificationsChanged();
          onDone();
          return;
        }
        const p = await apiClient<Payment>(`/payments/${paymentId}`);
        if (!alive) return;
        if (p.status === 'refunded') {
          setError('Your payment arrived after the hold ended, so the change could not be made. The amount is being refunded to your card.');
          setPhase('expired');
          return;
        }
        if (p.status === 'failed') {
          setError(p.lastError ?? 'Your card was declined.');
          setPhase('ready');
          return;
        }
      } catch {
        // keep checking
      }
      if (!alive) return;
      if (Date.now() - started.current > 45000) setSlow(true);
      timer = setTimeout(() => void check(), 3000);
    };
    void check();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [phase, paymentId, bookingId, newFlightId, onDone]);

  async function pay() {
    if (!stripe || !elements) return;
    const card = elements.getElement(CardElement);
    if (!card) return;
    setError(null);
    setPhase('paying');
    try {
      // A new PaymentIntent for every attempt; the backend keeps the same seat hold
      const start = await apiClient<ChangeStart>('/payments/flight-change', {
        method: 'POST',
        json: { bookingId, currentFlightId, newFlightId },
      });
      setPaymentId(start.paymentId);
      setExpiresAt(start.change.expiresAt);
      if (!start.clientSecret) throw new Error('Stripe did not return a payment form. Try again.');
      const result = await stripe.confirmCardPayment(start.clientSecret, { payment_method: { card } });
      if (result.error) {
        const pi = result.error.payment_intent;
        if (pi?.status === 'succeeded' || pi?.status === 'processing') {
          setPhase('waiting');
          return;
        }
        setError(result.error.message ?? 'Your card was declined.');
        setPhase('ready');
        return;
      }
      setPhase('waiting');
    } catch (err) {
      setError(messageOf(err));
      setPhase('ready');
    }
  }

  async function back() {
    // Give the seats on the new flight back (only if we already held them)
    if (expiresAt) await apiClient(`/flight-bookings/${bookingId}/pending-change`, { method: 'DELETE' }).catch(() => undefined);
    onBack();
  }

  if (phase === 'waiting' || phase === 'done') {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center" role="status">
        <Spinner />
        <p className="font-medium text-ink-900">Payment received. Moving you to {newFlightNumber}…</p>
        {slow && <p className="text-sm text-ink-500">Stripe is taking longer than usual. You can close this; the change is applied as soon as the payment is confirmed.</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-700">
        {newFlightNumber} costs <Money amount={difference} className="font-semibold" /> more for the same passengers. Pay the difference to
        move to it. Your current flight stays booked until the payment is confirmed.
      </p>
      {expiresAt && phase !== 'expired' && (
        <p className="text-sm text-ink-500">
          Seats held on {newFlightNumber} for <HoldCountdown expiresAt={expiresAt} onExpire={() => setPhase('expired')} />
        </p>
      )}
      {error && <Alert kind="error">{error}</Alert>}
      {phase === 'expired' ? (
        <Button variant="secondary" onClick={onBack}>Back to the flights</Button>
      ) : (
        <>
          <div className="rounded-lg border border-ink-200 bg-white px-3 py-3">
            <CardElement options={{ hidePostalCode: true }} onChange={(e) => setCardComplete(e.complete)} />
          </div>
          <p className="text-xs text-ink-500">Test card: 4242 4242 4242 4242, any future date, any CVC. Your card number goes only to Stripe.</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={back} disabled={phase === 'paying'}>Back</Button>
            <Button onClick={pay} loading={phase === 'paying'} disabled={!stripe || !cardComplete}>
              Pay {<Money amount={difference} />} and change
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
