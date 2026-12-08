import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SeatPicker } from '@/components/flight-bookings/SeatPicker';
import { PageHeader } from '@/components/ui/Card';
import { Alert } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { ApiError, messageOf } from '@/lib/api/types';
import { requireSession } from '@/lib/auth/session';
import type { SeatsView } from '@/lib/flight-bookings';

export const metadata: Metadata = {
  title: 'Choose seats',
  robots: { index: false },
};

/** FLT-28 (optional): choose a seat for each passenger on each flight. Dynamic SSR, seats change live. */
export default async function SeatsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession(['user']);
  const { id } = await params;
  let view: SeatsView | null = null;
  let problem: string | null = null;
  try {
    view = await apiServer<SeatsView>(`/flight-bookings/${encodeURIComponent(id)}/seats`);
  } catch (err) {
    if (err instanceof ApiError && [403, 404].includes(err.status)) notFound();
    if (err instanceof ApiError && err.status === 400) problem = messageOf(err);
    else throw err;
  }

  return (
    <>
      <Link href={`/account/flights/${id}`} className="mb-3 inline-block text-sm text-brand-700 hover:underline">
        ← Back to the booking
      </Link>
      <PageHeader
        title="Choose seats"
        description={view ? `Booking ${view.reference}. Infants sit on an adult’s lap and need no seat.` : undefined}
      />
      {problem && <Alert kind="warning">{problem}</Alert>}
      {view && <SeatPicker bookingId={id} initial={view} />}
    </>
  );
}
