import { Money } from '@/components/ui/Money';
import type { BaggagePolicy, CancellationPolicy } from '@/lib/flights';

/** "7+ days before: 100% back" lines, shown to travellers before they book (FLT-08, FLT-17) */
export function CancellationRulesList({ policy }: { policy: CancellationPolicy }) {
  const rules = [...policy.rules].sort((a, b) => b.daysBeforeDeparture - a.daysBeforeDeparture);
  if (rules.length === 0) return <p className="text-sm text-slate-600">No refunds after booking.</p>;
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {rules.map((r) => (
        <li key={r.daysBeforeDeparture} className="flex justify-between gap-4 py-2">
          <span className="text-slate-700">
            {r.daysBeforeDeparture === 0
              ? 'Less than a day before departure'
              : `${r.daysBeforeDeparture}+ day${r.daysBeforeDeparture === 1 ? '' : 's'} before departure`}
          </span>
          <span className={r.refundPercent === 0 ? 'font-medium text-red-700' : 'font-medium text-slate-900'}>
            {r.refundPercent === 0 ? 'No refund' : `${r.refundPercent}% back`}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function BaggagePolicyView({ policy }: { policy: BaggagePolicy }) {
  return (
    <div className="space-y-1 text-sm text-slate-700">
      {policy.maxExtraBags > 0 ? (
        <p>
          Extra bags: <Money amount={policy.extraBagPrice} currency={policy.currency ?? 'USD'} className="font-medium" /> each, up to{' '}
          {policy.maxExtraBags} per passenger.
        </p>
      ) : (
        <p>This airline does not sell extra bags.</p>
      )}
      {policy.notes && <p className="text-slate-600">{policy.notes}</p>}
    </div>
  );
}
