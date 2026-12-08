'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { ApiError, messageOf } from '@/lib/api/types';
import type { FlightBooking } from '@/lib/flight-bookings';
import type { CabinClass } from '@/lib/flights';

export interface HoldPayload {
  outbound: { flightId: string; cabinClass: CabinClass };
  returnFlight?: { flightId: string; cabinClass: CabinClass };
  adults: number;
  children: number;
  infants: number;
}

/** FLT-22: POST /api/flight-bookings/hold, then go to the passenger step of the new booking */
export function StartHold({ payload }: { payload: HoldPayload }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hold = async () => {
    setBusy(true);
    setError(null);
    try {
      const booking = await apiClient<FlightBooking>('/flight-bookings/hold', {
        method: 'POST',
        json: payload,
      });
      router.push(`/flights/book/${booking.id}`);
    } catch (err) {
      // 409: not enough seats left, or too many unpaid holds at once
      setError(
        err instanceof ApiError && err.status === 409
          ? `${messageOf(err)} You can find your unpaid holds under My flights.`
          : messageOf(err),
      );
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-stretch gap-2 sm:items-end">
      <Button size="lg" loading={busy} onClick={hold}>
        Hold seats & add passengers
      </Button>
      {error && <Alert kind="error">{error}</Alert>}
    </div>
  );
}
