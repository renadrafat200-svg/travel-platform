'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HoldCountdown } from '@/components/ui/HoldCountdown';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { HotelBooking, RoomChoice } from '@/lib/hotels';

/**
 * HTL-16 / HTL-18: POST /api/hotel-bookings holds every chosen room together for 10 minutes as
 * one Pending Payment reservation. If any room was taken meanwhile, nothing is held and the
 * backend's message is shown.
 */
export function HoldRoomsButton({
  hotelId,
  checkIn,
  checkOut,
  rooms,
}: {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  rooms: RoomChoice[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hold = async () => {
    setBusy(true);
    setError(null);
    try {
      const booking = await apiClient<HotelBooking>('/hotel-bookings', {
        method: 'POST',
        json: { hotelId, checkIn, checkOut, rooms },
      });
      router.replace(`/hotels/book?booking=${booking.id}`);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {error && <Alert kind="error">{error}</Alert>}
      <Button size="lg" onClick={hold} loading={busy} className="w-full sm:w-auto">
        Hold {rooms.length > 1 ? 'these rooms' : 'this room'} and continue
      </Button>
      <p className="text-xs text-ink-500">The rooms are kept for you for 10 minutes while you accept the policies and pay.</p>
    </div>
  );
}

/** The hold timer; reloads the page when the 10 minutes are over, so it shows "expired" */
export function HoldTimer({ expiresAt }: { expiresAt: string }) {
  const router = useRouter();
  return <HoldCountdown expiresAt={expiresAt} onExpire={() => router.refresh()} />;
}
