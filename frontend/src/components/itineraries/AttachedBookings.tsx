'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Money } from '@/components/ui/Money';
import { Spinner } from '@/components/ui/Spinner';
import { Alert } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf, type Paginated } from '@/lib/api/types';
import type { FlightBooking } from '@/lib/flight-bookings';
import { formatDate } from '@/lib/format';
import type { HotelBookingSummary } from '@/lib/hotels';
import { dayNumbersLabel, type AttachedBooking } from '@/lib/itineraries';

interface Choice {
  bookingType: 'flight' | 'hotel';
  bookingId: string;
  title: string;
  reference: string;
  dates: string;
  amount: number;
}

const ATTACHABLE = ['confirmed', 'completed'];

/** My confirmed flight and hotel bookings (the only ones that can be attached) */
async function loadMyBookings(): Promise<Choice[]> {
  const [confirmedFlights, completedFlights, upcomingStays, pastStays] = await Promise.all([
    apiClient<Paginated<FlightBooking>>('/flight-bookings', { query: { status: 'confirmed', limit: 50 } }),
    apiClient<Paginated<FlightBooking>>('/flight-bookings', { query: { status: 'completed', limit: 50 } }),
    apiClient<Paginated<HotelBookingSummary>>('/hotel-bookings', { query: { group: 'upcoming', limit: 50 } }),
    apiClient<Paginated<HotelBookingSummary>>('/hotel-bookings', { query: { group: 'past', limit: 50 } }),
  ]);
  const flights: Choice[] = [...confirmedFlights.items, ...completedFlights.items].map((b) => ({
    bookingType: 'flight',
    bookingId: b.id,
    title: b.flights.map((f) => `${f.flightNumber} ${f.route}`).join(', '),
    reference: b.reference,
    dates: b.flights.map((f) => formatDate(f.departureUtc)).join(' / '),
    amount: b.totalAmount,
  }));
  const stays: Choice[] = [...upcomingStays.items, ...pastStays.items]
    .filter((b) => ATTACHABLE.includes(b.status))
    .map((b) => ({
      bookingType: 'hotel',
      bookingId: b.id,
      title: b.hotel.name,
      reference: b.reference,
      dates: `${formatDate(b.checkIn)} – ${formatDate(b.checkOut)}`,
      amount: b.totalAmount,
    }));
  return [...flights, ...stays];
}

/**
 * ITN-27 (bonus): attach my confirmed bookings to my itinerary; they then show on the days they
 * cover. Detaching never changes the booking itself. Only the owner sees them (not on the public page).
 */
export function AttachedBookings({ itineraryId, initial }: { itineraryId: string; initial: AttachedBooking[] }) {
  const router = useRouter();
  const toast = useToast();
  const [items, setItems] = useState(initial);
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const openPicker = async () => {
    setOpen(true);
    setLoadError(null);
    try {
      setChoices(await loadMyBookings());
    } catch (err) {
      setLoadError(messageOf(err));
    }
  };

  const attach = async (c: Choice) => {
    setBusyId(c.bookingId);
    try {
      const updated = await apiClient<{ bookings: AttachedBooking[] }>(`/itineraries/${itineraryId}/bookings`, {
        method: 'POST',
        json: { bookingType: c.bookingType, bookingId: c.bookingId },
      });
      setItems(updated.bookings);
      toast.success('Booking attached');
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusyId(null);
    }
  };

  const detach = async (a: AttachedBooking) => {
    setBusyId(a.id);
    try {
      const updated = await apiClient<{ bookings: AttachedBooking[] }>(`/itineraries/${itineraryId}/bookings/${a.id}`, { method: 'DELETE' });
      setItems(updated.bookings);
      toast.info('Booking detached. The booking itself is not changed.');
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusyId(null);
    }
  };

  const attachedIds = new Set(items.map((i) => i.bookingId));
  const available = choices?.filter((c) => !attachedIds.has(c.bookingId)) ?? [];

  return (
    <div className="space-y-3">
      {items.length === 0 ? (
        <p className="text-sm text-ink-500">No bookings attached. Attach your confirmed flights and hotel stays to see them on the right days.</p>
      ) : (
        <ul className="divide-y divide-ink-100 rounded-xl border border-ink-100 bg-white">
          {items.map((a) => (
            <li key={a.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 text-sm">
                <p className="font-medium break-words text-ink-900">
                  <span aria-hidden>{a.bookingType === 'flight' ? '✈ ' : '🏨 '}</span>
                  {a.booking?.title ?? 'This booking no longer exists'}
                </p>
                {a.booking && (
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-500">
                    <span>{a.booking.reference}</span>
                    <span>{dayNumbersLabel(a.dayNumbers)}</span>
                    <Money amount={a.booking.totalAmount} currency={a.booking.currency} />
                    <StatusBadge status={a.booking.status} />
                  </p>
                )}
              </div>
              <Button variant="secondary" size="sm" loading={busyId === a.id} onClick={() => void detach(a)}>Detach</Button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="secondary" size="sm" onClick={() => void openPicker()}>Attach a booking</Button>

      <Modal open={open} onClose={() => setOpen(false)} title="Attach a booking" size="lg">
        {loadError ? (
          <Alert kind="error">{loadError}</Alert>
        ) : choices === null ? (
          <p className="flex items-center gap-2 text-sm text-ink-500"><Spinner size="sm" /> Loading your bookings…</p>
        ) : available.length === 0 ? (
          <p className="text-sm text-ink-500">You have no other confirmed flight or hotel bookings to attach.</p>
        ) : (
          <ul className="divide-y divide-ink-100">
            {available.map((c) => (
              <li key={c.bookingId} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-sm">
                  <p className="font-medium break-words text-ink-900">
                    <span aria-hidden>{c.bookingType === 'flight' ? '✈ ' : '🏨 '}</span>
                    {c.title}
                  </p>
                  <p className="text-ink-500">
                    {c.reference} · {c.dates} · <Money amount={c.amount} />
                  </p>
                </div>
                <Button size="sm" loading={busyId === c.bookingId} onClick={() => void attach(c)}>Attach</Button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}
