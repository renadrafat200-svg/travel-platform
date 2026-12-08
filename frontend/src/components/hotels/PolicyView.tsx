import { describeTier, sortTiers, type CancellationTier } from '@/lib/hotels';

/** HTL-09 / HTL-10: check-in and check-out times and the refund tiers, as travellers see them */
export function PolicyView({
  checkInTime,
  checkOutTime,
  tiers,
  notes,
}: {
  checkInTime: string;
  checkOutTime: string;
  tiers: CancellationTier[];
  notes?: string;
}) {
  const sorted = sortTiers(tiers);
  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-ink-50 px-3 py-2">
          <dt className="text-xs text-ink-500">Check-in from</dt>
          <dd className="font-display text-lg font-bold text-ink-900">{checkInTime}</dd>
        </div>
        <div className="rounded-lg bg-ink-50 px-3 py-2">
          <dt className="text-xs text-ink-500">Check-out until</dt>
          <dd className="font-display text-lg font-bold text-ink-900">{checkOutTime}</dd>
        </div>
      </dl>
      <div>
        <p className="font-medium text-ink-900">If you cancel a paid reservation</p>
        {sorted.length === 0 ? (
          <p className="mt-1 text-ink-500">No refund: this hotel does not refund cancellations.</p>
        ) : (
          <ul className="mt-1 space-y-1 text-ink-700">
            {sorted.map((t) => (
              <li key={t.daysBeforeCheckIn} className="flex gap-2">
                <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
                {describeTier(t)}
              </li>
            ))}
            {sorted.at(-1)!.daysBeforeCheckIn > 0 && (
              <li className="flex gap-2 text-ink-500">
                <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink-200" />
                Later than that: no refund
              </li>
            )}
          </ul>
        )}
        <p className="mt-2 text-xs text-ink-500">
          Days are counted to the check-in date; the refund is a share of the full total. You can cancel until the day before check-in.
        </p>
      </div>
      {notes && <p className="text-ink-700">{notes}</p>}
    </div>
  );
}
