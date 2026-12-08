import type { Metadata } from 'next';
import { BaggagePolicyForm, CancellationPolicyForm } from '@/components/airline/PoliciesForms';
import { PageHeader } from '@/components/ui/Card';
import { apiServer } from '@/lib/api/server';
import type { Airline } from '@/lib/flights';

export const metadata: Metadata = { title: 'Airline policies', robots: { index: false } };

/** Dynamic SSR (inside /airline). Travellers see these rules on every flight before they book (FLT-08, FLT-17). */
export default async function AirlinePoliciesPage() {
  const airline = await apiServer<Airline>('/airlines/mine');
  // key: reset the forms with the saved values after each save
  const key = JSON.stringify([airline.baggagePolicy, airline.cancellationPolicy]);
  return (
    <>
      <PageHeader title="Policies" description={`Baggage and refund rules of ${airline.name}. Changes apply to new bookings only.`} />
      <div className="space-y-6">
        <BaggagePolicyForm key={`b-${key}`} airline={airline} />
        <CancellationPolicyForm key={`c-${key}`} airline={airline} />
      </div>
    </>
  );
}
