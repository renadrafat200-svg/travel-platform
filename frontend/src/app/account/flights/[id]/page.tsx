import { ChangeFlight } from '@/components/flight-bookings/ChangeFlight';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CancelBooking } from '@/components/flight-bookings/CancelBooking';
import { PendingHold } from '@/components/flight-bookings/PendingHold';
import { FlightTimeline } from '@/components/flights/FlightCard';
import { ButtonLink } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { FileDownloadButton } from '@/components/ui/FileDownloadButton';
import { Money } from '@/components/ui/Money';
import { Alert } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { requireSession } from '@/lib/auth/session';
import {
  PASSENGER_LABELS,
  REFUND_LABELS,
  describeCounts,
  holdActive,
  routeLabel,
  type FlightBooking,
  formatUtc,
} from '@/lib/flight-bookings';
import { CABIN_LABELS, type FlightDetails } from '@/lib/flights';
import { formatDate, formatDateTime } from '@/lib/format';

export const metadata: Metadata = {
  title: 'Flight booking',
  robots: { index: false },
};

type Props = { params: Promise<{ id: string }> };

/**
 * FLT-23/24/26: one booking. Dynamic SSR (status, hold timer and refund change over time).
 * Confirmed: e-ticket PDF, seats and cancellation with the refund shown first.
 * Pending: hold timer and the way back to passengers or payment.
 */
export default async function FlightBookingPage({ params }: Props) {
  await requireSession(['user']);
  const { id } = await params;
  let booking: FlightBooking;
  try {
    booking = await apiServer<FlightBooking>(`/flight-bookings/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof ApiError && [400, 403, 404].includes(err.status)) notFound();
    throw err;
  }
  // Local times of each flight (current schedule); the booking itself keeps UTC
  const details = await Promise.all(
    booking.flights.map((f) => apiServer<FlightDetails>(`/flights/${encodeURIComponent(f.flightId)}`).catch(() => null)),
  );

  const active = holdActive(booking);
  const ticketed = booking.status === 'confirmed' || booking.status === 'completed';
  const canCancel = booking.status === 'confirmed' || active;
  const bags = booking.flights.reduce((s, f) => s + f.baggageAmount, 0);
  const fares = booking.flights.reduce((s, f) => s + f.fareAmount, 0);

  return (
    <>
      <Link href="/account/flights" className="mb-3 inline-block text-sm text-brand-700 hover:underline">
        ← My flights
      </Link>
      <PageHeader
        title={`Booking ${booking.reference}`}
        description={`${describeCounts(booking.passengerCounts)} · booked ${formatDate(booking.createdAt)}`}
        actions={
          <>
            {ticketed && (
              <FileDownloadButton
                path={`/flight-bookings/${booking.id}/e-ticket`}
                fileName={`e-ticket-${booking.reference}.pdf`}
                variant="primary"
                size="md"
              >
                Download e-ticket (PDF)
              </FileDownloadButton>
            )}
            {booking.status === 'confirmed' && (
              <ButtonLink href={`/account/flights/${booking.id}/seats`} variant="secondary">
                Choose seats
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <StatusBadge status={booking.status} label={booking.status === 'pending' && !active ? 'hold expired' : undefined} />
        {booking.confirmedAt && <span className="text-sm text-ink-500">Paid {formatDateTime(booking.confirmedAt)}</span>}
      </div>

      {booking.status === 'pending' &&
        (active ? (
          <PendingHold bookingId={booking.id} expiresAt={booking.holdExpiresAt!} detailsComplete={booking.detailsComplete} />
        ) : (
          <div className="mb-5">
            <Alert kind="warning">This hold ran out before payment and the seats were released. Search again to book.</Alert>
          </div>
        ))}
      {booking.status === 'expired' && (
        <div className="mb-5">
          <Alert kind="warning">
            This hold expired {booking.expiredAt ? formatDateTime(booking.expiredAt) : ''} before it was paid. Nothing was charged.
          </Alert>
        </div>
      )}
      {booking.status === 'cancelled' && (
        <div className="mb-5">
          <Alert kind="info">
            <p className="font-medium">
              Cancelled {booking.cancelledAt ? formatDateTime(booking.cancelledAt) : ''}
              {booking.cancelledBy && booking.cancelledBy !== 'user' ? ` by the ${booking.cancelledBy}` : ''}.
            </p>
            {booking.cancellationReason && <p className="mt-1">Reason: {booking.cancellationReason}</p>}
            {booking.refundAmount ? (
              <p className="mt-1">
                Refund: <Money amount={booking.refundAmount} /> ({booking.refundPercent}%) · {REFUND_LABELS[booking.refundStatus ?? 'none']}{' '}
                <Link href="/account/refunds" className="underline">
                  See refunds
                </Link>
              </p>
            ) : (
              <p className="mt-1">No refund applies to this booking.</p>
            )}
          </Alert>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-4">
          {booking.flights.map((f, i) => (
            <Card key={f.flightId}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink-900">
                  {booking.flights.length > 1 ? (i === 0 ? 'Outbound · ' : 'Return · ') : ''}
                  {details[i]?.airline.name ? `${details[i]?.airline.name} ` : ''}
                  {f.flightNumber} · {routeLabel(f.route)}
                </p>
                <span className="flex items-center gap-3 text-sm text-ink-500">
                  {CABIN_LABELS[f.cabinClass]}
                  {/* FLT-27 bonus: only a paid booking, before this flight leaves */}
                  {booking.status === 'confirmed' &&
                    details[i]?.status !== 'cancelled' &&
                    new Date(f.departureUtc).getTime() > Date.now() && (
                      <ChangeFlight bookingId={booking.id} flight={f} counts={booking.passengerCounts} />
                    )}
                </span>
              </div>
              {details[i] ? (
                <>
                  <FlightTimeline flight={details[i]!} />
                  {details[i]!.status === 'cancelled' && (
                    <div className="mt-3">
                      <Alert kind="error">
                        The airline cancelled this flight
                        {details[i]!.cancellationReason ? `: ${details[i]!.cancellationReason}` : ''}.
                      </Alert>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-ink-600">Departs {formatUtc(f.departureUtc)}</p>
              )}
              <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-ink-100 pt-3 text-sm">
                <div>
                  <dt className="text-ink-500">Seats</dt>
                  <dd>{f.seats}</dd>
                </div>
                <div>
                  <dt className="text-ink-500">Fare</dt>
                  <dd>
                    <Money amount={f.fareAmount} />
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-500">Extra bags</dt>
                  <dd>
                    <Money amount={f.baggageAmount} />
                  </dd>
                </div>
              </dl>
            </Card>
          ))}

          <Card>
            <h2 className="mb-3 text-base font-semibold text-ink-900">Passengers</h2>
            {booking.passengers.length === 0 ? (
              <p className="text-sm text-ink-500">No passenger details yet.</p>
            ) : (
              <ul className="divide-y divide-ink-100 text-sm">
                {booking.passengers.map((p, i) => (
                  <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
                    <span className="font-medium text-ink-900">
                      {p.firstName} {p.lastName} <span className="font-normal text-ink-500">· {PASSENGER_LABELS[p.type]}</span>
                    </span>
                    <span className="text-ink-600">
                      Born {formatDate(p.dateOfBirth)} · ID {p.passportNumber ?? '—'} · {p.extraBags} extra bag
                      {p.extraBags === 1 ? '' : 's'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {booking.changes && booking.changes.length > 0 && (
            <Card>
              <h2 className="mb-3 text-base font-semibold text-ink-900">Flight changes</h2>
              <ul className="space-y-1 text-sm text-ink-600">
                {booking.changes.map((c, i) => (
                  <li key={i}>
                    {formatDate(c.changedAt)}: {c.from.flightNumber} ({formatDateTime(c.from.departureUtc)}) → {c.to.flightNumber} (
                    {formatDateTime(c.to.departureUtc)})
                    {!!c.fareDifference && c.fareDifference > 0 && (
                      <span className="text-ink-500"> · you paid <Money amount={c.fareDifference} /> more</span>
                    )}
                    {!!c.fareDifference && c.fareDifference < 0 && (
                      <span className="text-ink-500">
                        {' '}
                        · <Money amount={-c.fareDifference} /> refunded
                        {c.refundStatus === 'pending' ? ' (in progress)' : c.refundStatus === 'failed' ? ' (failed, contact support)' : ''}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <aside className="space-y-4">
          <Card>
            <h2 className="mb-3 text-base font-semibold text-ink-900">Price</h2>
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-500">Fares</dt>
                <dd>
                  <Money amount={fares} />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-500">Extra bags</dt>
                <dd>
                  <Money amount={bags} />
                </dd>
              </div>
              <div className="flex justify-between border-t border-ink-100 pt-2 text-base font-semibold text-ink-900">
                <dt>Total</dt>
                <dd>
                  <Money amount={booking.totalAmount} />
                </dd>
              </div>
            </dl>
          </Card>
          {canCancel && (
            <Card>
              <h2 className="mb-1 text-base font-semibold text-ink-900">
                {booking.status === 'pending' ? 'Release the hold' : 'Cancel booking'}
              </h2>
              <p className="mb-3 text-sm text-ink-500">
                {booking.status === 'pending'
                  ? 'Not going ahead? Release the seats now. Nothing has been charged.'
                  : 'The refund depends on how many days before departure you cancel. You will see the amount before you confirm.'}
              </p>
              <CancelBooking bookingId={booking.id} pending={booking.status === 'pending'} />
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
