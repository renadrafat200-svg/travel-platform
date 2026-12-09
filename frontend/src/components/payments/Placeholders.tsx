/**
 * PLACEHOLDERS for Youssef Samy's (Member 6) payment components, used by the flight checkout.
 * When his components are merged, replace these where they are used (search for "PLACEHOLDER")
 * and delete this file. Props are the agreed ones:
 *   <PoliciesStep type="flight" | "hotel" bookingId={…} onAccepted={…} />
 *   <PaymentStep  type="flight" | "hotel" bookingId={…} amount={…} holdExpiresAt={…} />
 */
import type { ReactNode } from 'react';
import { Money } from '@/components/ui/Money';

function Slot({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-ink-200 bg-white p-5">
      <p className="text-sm font-semibold text-ink-900">{title}</p>
      {children && <div className="mt-2 text-sm text-ink-700">{children}</div>}
      <p className="mt-3 text-xs text-ink-500">Coming from Member 6 (Youssef Samy).</p>
    </div>
  );
}

/** PLACEHOLDER for <PoliciesStep type bookingId /> */
export function PoliciesStepPlaceholder({ children }: { type: 'flight' | 'hotel'; bookingId: string; children?: ReactNode }) {
  return <Slot title="Accept the policies">{children ?? 'Read and accept the cancellation and baggage rules before paying.'}</Slot>;
}

/** PLACEHOLDER for <PaymentStep type bookingId amount holdExpiresAt /> */
export function PaymentStepPlaceholder({ amount }: { type: 'flight' | 'hotel'; bookingId: string; amount: number; holdExpiresAt: string }) {
  return (
    <Slot title="Pay by card">
      Card payment of <Money amount={amount} className="font-semibold" /> with Stripe goes here. Once paid, the booking is confirmed and
      the e-ticket can be downloaded.
    </Slot>
  );
}
