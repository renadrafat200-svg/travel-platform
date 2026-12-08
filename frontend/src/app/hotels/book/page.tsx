import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HoldRoomsButton, HoldTimer } from '@/components/hotels/HoldRoomsButton';
import { PaymentStepPlaceholder, PoliciesStepPlaceholder } from '@/components/hotels/Placeholders';
import { PolicyView } from '@/components/hotels/PolicyView';
import { StaySummary } from '@/components/hotels/StaySummary';
import { ButtonLink } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { Alert, EmptyState, ErrorState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { ApiError, messageOf } from '@/lib/api/types';
import { requireSession } from '@/lib/auth/session';
import { decodeRoomChoices, hotelHref, type HotelBooking, type HotelDetails } from '@/lib/hotels';

export const metadata: Metadata = { title: 'Book your stay', robots: { index: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Hotel booking (HTL-16, HTL-18, PAY-01/02). Dynamic SSR, travellers only.
 *  1. /hotels/book?hotel=&checkIn=&checkOut=&rooms=id:adults:children,…  -> review, then
 *     "Hold" = POST /api/hotel-bookings (all rooms held together for 10 minutes)
 *  2. /hotels/book?booking=<id> -> the hold countdown, nights × price per room, then the
 *     policies and payment steps (Youssef Samy). "Pay now" on a pending reservation links here.
 */
export default async function BookHotelPage({ searchParams }: { searchParams: SP }) {
  await requireSession(['user']);
  const sp = await searchParams;
  const bookingId = one(sp.booking);
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      {bookingId ? <HeldBooking id={bookingId} /> : <ReviewChoice sp={sp} />}
    </div>
  );
}

/** Step 1: what the traveller picked on the hotel page, priced with today's prices */
async function ReviewChoice({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const hotelId = one(sp.hotel) ?? '';
  const checkIn = one(sp.checkIn) ?? '';
  const checkOut = one(sp.checkOut) ?? '';
  const choices = decodeRoomChoices(one(sp.rooms));
  if (!hotelId || !checkIn || !checkOut || choices.length === 0) {
    return (
      <EmptyState
        title="Nothing to book yet"
        message="Choose a hotel, your dates and one or more rooms first."
        action={<ButtonLink href="/hotels">Find a hotel</ButtonLink>}
      />
    );
  }

  let hotel: HotelDetails;
  try {
    hotel = await apiServer<HotelDetails>(`/hotels/${encodeURIComponent(hotelId)}`, { query: { checkIn, checkOut } });
  } catch (err) {
    return <ErrorState title="We could not prepare this booking" message={messageOf(err)} action={<ButtonLink href="/hotels" variant="secondary">Back to hotels</ButtonLink>} />;
  }
  const free = hotel.availableRooms;
  const nights = free?.nights ?? 0;
  const picked = choices.map((c) => ({ choice: c, room: free?.items.find((r) => r.roomId === c.roomId) }));
  const gone = picked.filter((p) => !p.room);
  const back = hotelHref(hotel.id, { checkIn, checkOut });

  if (!free || gone.length > 0) {
    return (
      <>
        <PageHeader title="Book your stay" />
        <Alert kind="warning">
          {gone.length === choices.length
            ? 'The rooms you chose are no longer free on these dates.'
            : 'One of the rooms you chose is no longer free on these dates.'}{' '}
          Please choose again.
        </Alert>
        <div className="mt-4">
          <ButtonLink href={back}>Back to {hotel.name}</ButtonLink>
        </div>
      </>
    );
  }

  const rooms = picked.map(({ choice, room }) => ({
    roomNumber: room!.roomNumber,
    type: room!.type,
    adults: choice.adults,
    children: choice.children,
    pricePerNight: room!.pricePerNight,
    amount: room!.totalPrice,
  }));
  const total = Math.round(rooms.reduce((s, r) => s + r.amount, 0) * 100) / 100;

  return (
    <>
      <PageHeader title="Book your stay" description="Check your rooms and dates. Nothing is held until you continue." />
      <Steps current={1} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <StaySummary
            hotelName={hotel.name}
            checkIn={checkIn}
            checkOut={checkOut}
            checkInTime={free.checkInTime}
            checkOutTime={free.checkOutTime}
            nights={nights}
            rooms={rooms}
            total={total}
          />
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <HoldRoomsButton hotelId={hotel.id} checkIn={checkIn} checkOut={checkOut} rooms={choices} />
            <ButtonLink href={back} variant="ghost">
              Change rooms
            </ButtonLink>
          </div>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold text-ink-900">Hotel policies</h2>
          <PolicyView checkInTime={hotel.policies.checkInTime} checkOutTime={hotel.policies.checkOutTime} tiers={hotel.policies.cancellationTiers} notes={hotel.policies.notes} />
        </Card>
      </div>
    </>
  );
}

/** Step 2: the held reservation (or what happened to it) */
async function HeldBooking({ id }: { id: string }) {
  let booking: HotelBooking;
  try {
    booking = await apiServer<HotelBooking>(`/hotel-bookings/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) notFound();
    return <ErrorState title="We could not load this reservation" message={messageOf(err)} />;
  }

  const summary = (
    <StaySummary
      hotelName={booking.hotel.name}
      checkIn={booking.checkIn}
      checkOut={booking.checkOut}
      checkInTime={booking.checkInTime}
      checkOutTime={booking.checkOutTime}
      nights={booking.nights}
      rooms={booking.rooms}
      total={booking.totalAmount}
    />
  );

  if (booking.status !== 'pending') {
    const done = booking.status === 'confirmed' || booking.status === 'completed';
    return (
      <>
        <PageHeader title={done ? 'Your stay is booked' : 'This hold has ended'} description={`Reservation ${booking.reference}`} />
        <div className="space-y-4">
          {done ? (
            <Alert kind="success">Payment received. Reservation {booking.reference} is confirmed; you can find it in My hotel stays.</Alert>
          ) : booking.status === 'expired' ? (
            <Alert kind="warning">The 10 minutes passed before payment, so the rooms were released. You can search again; they may still be free.</Alert>
          ) : (
            <Alert kind="info">This reservation was cancelled.</Alert>
          )}
          <Card>{summary}</Card>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`/account/hotels/${booking.id}`}>View reservation</ButtonLink>
            {!done && (
              <ButtonLink href={`/hotels/${booking.hotel.id}?checkIn=${booking.checkIn}&checkOut=${booking.checkOut}`} variant="secondary">
                Search this hotel again
              </ButtonLink>
            )}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Complete your booking"
        description={`Reservation ${booking.reference} · pending payment`}
        actions={booking.holdExpiresAt && <HoldTimer expiresAt={booking.holdExpiresAt} />}
      />
      <Steps current={2} />
      <div className="space-y-6">
        <Card>{summary}</Card>

        {/* PLACEHOLDER: replace with Youssef Samy's <PoliciesStep type="hotel" bookingId={booking.id} /> */}
        <PoliciesStepPlaceholder type="hotel" bookingId={booking.id}>
          <PolicyView checkInTime={booking.checkInTime} checkOutTime={booking.checkOutTime} tiers={booking.cancellationTiers} />
        </PoliciesStepPlaceholder>

        {/* PLACEHOLDER: replace with Youssef Samy's <PaymentStep type="hotel" bookingId={booking.id} /> */}
        <PaymentStepPlaceholder type="hotel" bookingId={booking.id} amount={booking.totalAmount} holdExpiresAt={booking.holdExpiresAt ?? ''} />
      </div>
    </>
  );
}

function Steps({ current }: { current: 1 | 2 }) {
  const items = ['1. Review rooms', '2. Policies and payment'];
  return (
    <ol className="mb-6 flex flex-wrap gap-2 text-sm" aria-label="Booking steps">
      {items.map((label, i) => (
        <li
          key={label}
          aria-current={i + 1 === current ? 'step' : undefined}
          className={
            i + 1 === current
              ? 'rounded-full bg-brand-600 px-3 py-1 font-medium text-white'
              : i + 1 < current
                ? 'rounded-full bg-emerald-100 px-3 py-1 text-emerald-800'
                : 'rounded-full bg-ink-50 px-3 py-1 text-ink-500'
          }
        >
          {label}
        </li>
      ))}
    </ol>
  );
}
