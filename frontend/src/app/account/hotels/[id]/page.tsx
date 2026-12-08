import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CancelReservation } from '@/components/hotels/CancelReservation';
import { HoldTimer } from '@/components/hotels/HoldRoomsButton';
import { ReviewFormPlaceholder } from '@/components/hotels/Placeholders';
import { PolicyView } from '@/components/hotels/PolicyView';
import { StaySummary } from '@/components/hotels/StaySummary';
import { ButtonLink } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { Alert, ErrorState } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import { ApiError, messageOf } from '@/lib/api/types';
import { formatDate, formatDateTime } from '@/lib/format';
import { BOOKING_STATUS_LABELS, cityLabel, type HotelBooking } from '@/lib/hotels';

export const metadata: Metadata = { title: 'Hotel reservation', robots: { index: false } };

const REFUND_LABELS = { none: 'No refund', pending: 'Refund on its way', refunded: 'Refunded', failed: 'Refund failed' } as const;

/**
 * HTL-20 / HTL-21: one reservation (owner only, Dynamic SSR). Pending -> pay now; confirmed and
 * before the check-in date -> cancel with the refund shown first; completed -> write a review.
 */
export default async function ReservationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let b: HotelBooking;
  try {
    b = await apiServer<HotelBooking>(`/hotel-bookings/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    if (err instanceof ApiError && err.status === 403) {
      return <ErrorState title="Not your reservation" message="You can only open reservations you made yourself." />;
    }
    return <ErrorState title="We could not load this reservation" message={messageOf(err)} />;
  }

  // The backend decides whether it can still be cancelled (before the check-in date, in the hotel's
  // time zone): its refund preview answers only while cancelling is allowed.
  const cancelBlocked =
    b.status === 'confirmed'
      ? await apiServer(`/hotel-bookings/${b.id}/refund-preview`).then(
          () => null,
          (err) => messageOf(err),
        )
      : null;

  return (
    <>
      <nav className="mb-3 text-sm text-ink-500" aria-label="Breadcrumb">
        <Link href="/account/hotels" className="hover:text-brand-700">
          My hotel stays
        </Link>{' '}
        / {b.reference}
      </nav>
      <PageHeader
        title={b.hotel.name}
        description={`${cityLabel(b.hotel.city)} · reservation ${b.reference}`}
        actions={
          <>
            <StatusBadge status={b.status} label={BOOKING_STATUS_LABELS[b.status]} className="text-sm" />
            {b.status === 'pending' && b.holdExpiresAt && <HoldTimer expiresAt={b.holdExpiresAt} />}
          </>
        }
      />

      <div className="space-y-6">
        {b.status === 'pending' && (
          <Alert kind="warning">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>Your rooms are held until you pay. Unpaid holds expire after 10 minutes and the rooms are released.</span>
              <ButtonLink href={`/hotels/book?booking=${b.id}`} size="sm">
                Pay now
              </ButtonLink>
            </div>
          </Alert>
        )}
        {b.status === 'expired' && <Alert kind="info">This hold expired before payment, so the rooms were released. Nothing was charged.</Alert>}
        {b.status === 'cancelled' && (
          <Alert kind="info">
            Cancelled {b.cancelledAt ? `on ${formatDateTime(b.cancelledAt)}` : ''}
            {b.cancelledBy === 'hotel' ? ' by the hotel' : ''}.{b.cancellationReason ? ` Reason: ${b.cancellationReason}.` : ''}
          </Alert>
        )}

        <Card>
          <StaySummary
            hotelName={b.hotel.name}
            checkIn={b.checkIn}
            checkOut={b.checkOut}
            checkInTime={b.checkInTime}
            checkOutTime={b.checkOutTime}
            nights={b.nights}
            rooms={b.rooms}
            total={b.totalAmount}
          />
          <dl className="mt-4 grid gap-3 border-t border-ink-100 pt-4 text-sm sm:grid-cols-3">
            <Info label="Guest" value={b.guestName} />
            <Info label="Booked on" value={formatDateTime(b.createdAt)} />
            {b.confirmedAt && <Info label="Paid on" value={formatDateTime(b.confirmedAt)} />}
          </dl>
        </Card>

        {b.status === 'cancelled' && (
          <Card>
            <h2 className="mb-3 font-semibold text-ink-900">Refund</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <Info label="Refund" value={`${b.refundPercent ?? 0}% of the total`} />
              <div>
                <dt className="text-xs text-ink-500">Amount</dt>
                <dd className="font-semibold text-ink-900">
                  <Money amount={b.refundAmount ?? 0} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-500">Status</dt>
                <dd>
                  <StatusBadge status={b.refundStatus === 'pending' ? 'processing' : b.refundStatus === 'none' ? 'inactive' : b.refundStatus} label={REFUND_LABELS[b.refundStatus]} />
                </dd>
              </div>
            </dl>
          </Card>
        )}

        {b.status === 'completed' && (
          // PLACEHOLDER: replace with Omar's <ReviewForm bookingId={b.id} /> when it is on develop
          <ReviewFormPlaceholder bookingId={b.id} hotelId={b.hotel.id} />
        )}

        {(b.status === 'confirmed' || b.status === 'pending') && (
          <Card>
            <h2 className="mb-3 font-semibold text-ink-900">Cancellation policy</h2>
            <PolicyView checkInTime={b.checkInTime} checkOutTime={b.checkOutTime} tiers={b.cancellationTiers} />
            {b.status === 'confirmed' && (
              <div className="mt-4 border-t border-ink-100 pt-4">
                {cancelBlocked ? <p className="text-sm text-ink-500">{cancelBlocked}</p> : <CancelReservation bookingId={b.id} />}
              </div>
            )}
          </Card>
        )}

        <p className="text-sm">
          <Link href={`/hotels/${b.hotel.id}`} className="font-medium text-brand-700 hover:underline">
            View the hotel
          </Link>
          {b.status === 'confirmed' && <span className="text-ink-500"> · Check-in {formatDate(b.checkIn)} from {b.checkInTime}</span>}
        </p>
      </div>
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="font-semibold text-ink-900">{value}</dd>
    </div>
  );
}
