/**
 * PLACEHOLDERS for teammates' components that are not on develop yet (Member 4).
 * Each one has the props the real component is expected to need. When the real one is merged,
 * replace the import where it is used (search for "PLACEHOLDER") and delete it from this file.
 *
 *   <PoliciesStepPlaceholder>  ->  Youssef Samy's <PoliciesStep type="hotel" bookingId={…} />
 *   <PaymentStepPlaceholder>   ->  Youssef Samy's <PaymentStep type="hotel" bookingId={…} />
 */
import type { ReactNode } from 'react';
import { Money } from '@/components/ui/Money';

function Slot({ owner, component, id, children }: { owner: string; component: string; id?: string; children?: ReactNode }) {
  return (
    <div id={id} className="rounded-xl border border-dashed border-ink-200 bg-white p-5">
      <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">
        {component} · coming from {owner}
      </p>
      {children && <div className="mt-2 text-sm text-ink-700">{children}</div>}
    </div>
  );
}

/** PLACEHOLDER for Youssef Samy's <PoliciesStep type="hotel" bookingId={…} /> (accept policies, PAY-02) */
export function PoliciesStepPlaceholder({ children }: { type: 'hotel'; bookingId: string; children?: ReactNode }) {
  return (
    <Slot owner="Youssef Samy" component="<PoliciesStep>">
      {children ?? 'Accept the hotel’s policies here before paying.'}
    </Slot>
  );
}

/** PLACEHOLDER for Youssef Samy's <PaymentStep type="hotel" bookingId={…} /> (Stripe payment, PAY-01) */
export function PaymentStepPlaceholder({ amount }: { type: 'hotel'; bookingId: string; amount: number; holdExpiresAt: string }) {
  return (
    <Slot owner="Youssef Samy" component="<PaymentStep>">
      Card payment of <Money amount={amount} className="font-semibold" /> with Stripe goes here. Once paid, the reservation is
      confirmed automatically.
    </Slot>
  );
}
