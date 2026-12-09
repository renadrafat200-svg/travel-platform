'use client';

import { useCallback, useEffect, useState } from 'react';
import { BaggagePolicyView, CancellationRulesList } from '@/components/flights/PolicyView';
import { PolicyView } from '@/components/hotels/PolicyView';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Field';
import { Spinner } from '@/components/ui/Spinner';
import { Alert, ErrorState } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';
import {
  POLICIES_ACCEPTED_EVENT,
  type AcceptPoliciesResponse,
  type BookingPolicies,
  type BookingType,
  type FlightPolicies,
  type HotelPoliciesView,
  type PoliciesAcceptedDetail,
} from '@/lib/payments';

/**
 * PAY-02: the provider's cancellation rules and baggage (flight) or hotel policies for one booking.
 * The traveller ticks "I accept" before paying. Used by the flight and the hotel booking flows:
 *
 *   <PoliciesStep type="hotel" bookingId={booking.id} onAccepted={() => …} />
 *
 * After accepting, <PaymentStep> on the same page unlocks by itself.
 */
export function PoliciesStep({
  type,
  bookingId,
  onAccepted,
}: {
  type: BookingType;
  bookingId: string;
  onAccepted?: () => void;
}) {
  const [policies, setPolicies] = useState<BookingPolicies | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ticked, setTicked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setPolicies(await apiClient<BookingPolicies>(`/bookings/${type}/${encodeURIComponent(bookingId)}/policies`));
    } catch (err) {
      setLoadError(messageOf(err));
    }
  }, [type, bookingId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function accept() {
    setSaving(true);
    setError(null);
    try {
      const res = await apiClient<AcceptPoliciesResponse>(`/bookings/${type}/${encodeURIComponent(bookingId)}/accept-policies`, {
        method: 'POST',
        json: { accepted: true },
      });
      setPolicies((p) => (p ? { ...p, accepted: true, acceptedAt: res.acceptedAt } : p));
      window.dispatchEvent(
        new CustomEvent<PoliciesAcceptedDetail>(POLICIES_ACCEPTED_EVENT, { detail: { type, bookingId } }),
      );
      onAccepted?.();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  if (loadError) {
    return (
      <ErrorState
        title="We could not load the policies"
        message={loadError}
        action={
          <Button variant="secondary" onClick={() => void load()}>
            Try again
          </Button>
        }
      />
    );
  }

  return (
    <Card>
      <section aria-labelledby="policies-step-title">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="policies-step-title" className="text-lg font-semibold text-ink-900">
            {type === 'flight' ? 'Airline policies' : 'Hotel policies'}
          </h2>
          {policies?.accepted && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
              <span aria-hidden>✓</span> Accepted
            </span>
          )}
        </div>

        {!policies ? (
          <div className="flex items-center gap-2 py-6 text-sm text-ink-500">
            <Spinner size="sm" className="text-brand-600" /> Loading the policies…
          </div>
        ) : (
          <>
            {policies.provider === 'airline' ? <FlightPoliciesView policies={policies} /> : <HotelPolicies policies={policies} />}

            <div className="mt-5 border-t border-ink-100 pt-4">
              {policies.accepted ? (
                <Alert kind="success">
                  You accepted these policies{policies.acceptedAt ? ` on ${formatDateTime(policies.acceptedAt)}` : ''}. You can pay
                  now.
                </Alert>
              ) : (
                <div className="space-y-3">
                  <Checkbox
                    checked={ticked}
                    onChange={(e) => setTicked(e.target.checked)}
                    disabled={saving}
                    label={
                      <>
                        I have read and accept the {type === 'flight' ? 'airline’s cancellation and baggage' : 'hotel’s cancellation and stay'}{' '}
                        policies for booking <span className="font-medium">{policies.reference}</span>.
                      </>
                    }
                  />
                  {error && <Alert kind="error">{error}</Alert>}
                  <Button onClick={() => void accept()} disabled={!ticked} loading={saving} className="w-full sm:w-auto">
                    Accept and continue
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </Card>
  );
}

function FlightPoliciesView({ policies }: { policies: FlightPolicies }) {
  return (
    <div className="space-y-5">
      {policies.airlines.map((a) => {
        const flights = policies.flights.filter((f) => f.airlineId === a.airlineId);
        return (
          <div key={a.airlineId} className="space-y-3">
            <div>
              <p className="font-medium text-ink-900">
                {a.name}
                {a.iataCode && <span className="text-ink-500"> ({a.iataCode})</span>}
              </p>
              {flights.length > 0 && (
                <p className="text-xs text-ink-500">
                  {flights.map((f) => `${f.flightNumber} ${f.route.replace('-', ' → ')}`).join(' · ')}
                </p>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-lg bg-ink-50 p-3">
                <p className="mb-1 text-sm font-medium text-ink-900">If you cancel</p>
                <CancellationRulesList policy={a.cancellationPolicy} />
                {a.cancellationPolicy.notes && <p className="mt-2 text-xs text-ink-500">{a.cancellationPolicy.notes}</p>}
              </div>
              <div className="rounded-lg bg-ink-50 p-3">
                <p className="mb-1 text-sm font-medium text-ink-900">Baggage</p>
                {a.baggagePolicy ? (
                  <>
                    {a.baggagePolicy.freeAllowance && <p className="mb-1 text-sm text-ink-700">Included: {a.baggagePolicy.freeAllowance}</p>}
                    <BaggagePolicyView policy={a.baggagePolicy} />
                  </>
                ) : (
                  <p className="text-sm text-ink-500">The airline has not published a baggage policy.</p>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function HotelPolicies({ policies }: { policies: HotelPoliciesView }) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-ink-500">{policies.hotelName}</p>
      <PolicyView
        checkInTime={policies.checkInTime ?? '—'}
        checkOutTime={policies.checkOutTime ?? '—'}
        tiers={policies.cancellationPolicy.tiers}
        notes={policies.notes}
      />
    </div>
  );
}
