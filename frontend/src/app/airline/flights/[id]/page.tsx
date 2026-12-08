import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CabinsEditor, CancelFlightButton, ScheduleEditor } from '@/components/airline/ManageFlight';
import { FlightTimeline } from '@/components/flights/FlightCard';
import { ButtonLink } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { FileDownloadButton } from '@/components/ui/FileDownloadButton';
import { Alert } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { requireSession } from '@/lib/auth/session';
import { formatDateTime } from '@/lib/format';
import type { FlightDetails } from '@/lib/flights';

export const metadata: Metadata = { title: 'Manage flight', robots: { index: false } };

/**
 * Manage one flight (FLT-04, FLT-05, FLT-06). Dynamic SSR.
 * Another airline's flight answers 404 here: a moderator only manages their own airline
 * (the backend refuses the changes anyway).
 */
export default async function ManageFlightPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireSession(['airline_moderator']);

  let flight: FlightDetails;
  try {
    flight = await apiServer<FlightDetails>(`/flights/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    throw err;
  }
  if (flight.airline.id !== user.providerId) notFound();

  const departed = new Date(flight.departure.utc) <= new Date();
  const editable = flight.status === 'scheduled' && !departed;

  return (
    <>
      <nav className="mb-3 text-sm text-slate-500" aria-label="Breadcrumb">
        <Link href="/airline" className="hover:underline">Flights</Link> <span aria-hidden>/</span> {flight.flightNumber}
      </nav>
      <PageHeader
        title={`${flight.flightNumber} · ${flight.departure.airport} → ${flight.arrival.airport}`}
        description={<StatusBadge status={flight.status} />}
        actions={
          <>
            <ButtonLink href={`/flights/${flight.id}`} variant="secondary">Public page</ButtonLink>
            <ButtonLink href={`/airline/flights/${flight.id}/bookings`} variant="secondary">Bookings</ButtonLink>
            <FileDownloadButton path={`/flights/${flight.id}/passengers/export`} size="md">
              Passenger list (CSV)
            </FileDownloadButton>
            {editable && <CancelFlightButton flight={flight} />}
          </>
        }
      />

      {flight.status === 'cancelled' && (
        <div className="mb-6">
          <Alert kind="error">
            Cancelled{flight.cancellationReason ? `: ${flight.cancellationReason}` : ''}. It no longer appears in search.
          </Alert>
        </div>
      )}
      {flight.status === 'departed' && flight.departedAt && (
        <div className="mb-6">
          <Alert kind="info">Departed (marked at {formatDateTime(flight.departedAt)}). Departed flights cannot be edited.</Alert>
        </div>
      )}

      <div className="space-y-6">
        <Card>
          <FlightTimeline flight={flight} />
        </Card>
        <ScheduleEditor key={`${flight.flightNumber}-${flight.departure.localTime}-${flight.arrival.localTime}`} flight={flight} editable={editable} />
        <CabinsEditor flight={flight} editable={editable} />
      </div>
    </>
  );
}
