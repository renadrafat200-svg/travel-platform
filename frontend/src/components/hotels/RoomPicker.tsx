'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { DateRangePicker, todayIso } from '@/components/ui/DatePicker';
import { Field, Input } from '@/components/ui/Field';
import { Money } from '@/components/ui/Money';
import { Alert, EmptyState } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { useUser } from '@/lib/auth/AuthProvider';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { ROOM_TYPE_LABELS, encodeRoomChoices, type AvailableRoom, type AvailableRooms } from '@/lib/hotels';

interface Choice {
  selected: boolean;
  adults: string;
  children: string;
}

/**
 * HTL-15 / HTL-16 on the hotel page: pick dates, see the rooms free for the whole stay with the
 * total price, choose one or more rooms and the guests in each, then go to /hotels/book.
 * Checks the backend's rules first: at least one adult, no room over its max occupancy.
 */
export function RoomPicker({
  hotelId,
  initial,
  initialCheckIn,
  initialCheckOut,
  guests,
}: {
  hotelId: string;
  /** Free rooms already loaded on the server when the URL had dates */
  initial?: AvailableRooms;
  initialCheckIn?: string;
  initialCheckOut?: string;
  guests?: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading: userLoading } = useUser();
  const [range, setRange] = useState({ from: initial?.checkIn ?? initialCheckIn ?? '', to: initial?.checkOut ?? initialCheckOut ?? '' });
  const [data, setData] = useState<AvailableRooms | undefined>(initial);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookError, setBookError] = useState<string | null>(null);

  const load = async () => {
    if (!range.from || !range.to) return setError('Choose your check-in and check-out dates');
    if (range.from < todayIso()) return setError('Check-in cannot be in the past');
    if (range.to <= range.from) return setError('Check-out must be after check-in');
    setError(null);
    setBookError(null);
    setLoading(true);
    try {
      const res = await apiClient<AvailableRooms>(`/hotels/${hotelId}/rooms/available`, {
        query: { checkIn: range.from, checkOut: range.to },
      });
      setData(res);
      setChoices({});
      // keep the dates in the address, so the page can be shared and reloads with the same rooms
      const qs = new URLSearchParams({ checkIn: range.from, checkOut: range.to });
      if (guests) qs.set('guests', String(guests));
      router.replace(`${pathname}?${qs.toString()}`, { scroll: false });
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  };

  const choiceOf = (room: AvailableRoom): Choice =>
    choices[room.roomId] ?? { selected: false, adults: String(Math.min(room.maxOccupancy, Math.max(1, guests ?? 2))), children: '0' };
  const update = (room: AvailableRoom, patch: Partial<Choice>) =>
    setChoices((c) => ({ ...c, [room.roomId]: { ...choiceOf(room), ...patch } }));

  const selected = (data?.items ?? []).filter((r) => choiceOf(r).selected);
  const total = Math.round(selected.reduce((s, r) => s + r.totalPrice, 0) * 100) / 100;
  const totalAdults = selected.reduce((s, r) => s + (Number(choiceOf(r).adults) || 0), 0);
  const totalChildren = selected.reduce((s, r) => s + (Number(choiceOf(r).children) || 0), 0);

  const reserve = () => {
    // wait until we know who is logged in, or a logged-in traveller would be sent to the login page
    if (!data || userLoading) return;
    for (const r of selected) {
      const c = choiceOf(r);
      const a = Number(c.adults);
      const ch = Number(c.children);
      if (!Number.isInteger(a) || a < 0 || !Number.isInteger(ch) || ch < 0) return setBookError(`Room ${r.roomNumber}: enter whole numbers of guests`);
      if (a + ch < 1) return setBookError(`Room ${r.roomNumber} needs at least one guest`);
      if (a + ch > r.maxOccupancy) return setBookError(`Room ${r.roomNumber} fits at most ${r.maxOccupancy} guest${r.maxOccupancy === 1 ? '' : 's'}`);
    }
    if (totalAdults < 1) return setBookError('A reservation needs at least one adult');
    setBookError(null);

    const qs = new URLSearchParams({
      hotel: hotelId,
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      rooms: encodeRoomChoices(selected.map((r) => ({ roomId: r.roomId, adults: Number(choiceOf(r).adults), children: Number(choiceOf(r).children) }))),
    });
    const target = `/hotels/book?${qs.toString()}`;
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(target)}`);
      return;
    }
    if (user.role !== 'user') {
      setBookError('Only traveller accounts can book hotels. Log in with a traveller account to reserve.');
      return;
    }
    router.push(target);
  };

  return (
    <section aria-labelledby="rooms-heading" className="space-y-4">
      <h2 id="rooms-heading" className="text-xl font-bold text-ink-900">
        Rooms
      </h2>

      <div className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 shadow-sm sm:flex-row sm:items-end">
        <div className="flex-1">
          <DateRangePicker from={range.from} to={range.to} onChange={setRange} fromLabel="Check-in" toLabel="Check-out" />
        </div>
        <Button onClick={load} loading={loading} className="sm:mb-0.5">
          {data ? 'Update' : 'Show free rooms'}
        </Button>
      </div>
      {error && <Alert kind="error">{error}</Alert>}

      {!data ? (
        <p className="text-sm text-ink-500">Choose your dates to see which rooms are free and what your stay costs.</p>
      ) : data.items.length === 0 ? (
        <EmptyState title="No free rooms on these dates" message="Every room is taken for at least one of these nights. Try other dates." />
      ) : (
        <>
          <p className="text-sm text-ink-500">
            {formatDate(data.checkIn)} – {formatDate(data.checkOut)} · {data.nights} night{data.nights === 1 ? '' : 's'} · check-in from {data.checkInTime},
            check-out until {data.checkOutTime}
          </p>
          <ul className="space-y-3">
            {data.items.map((r) => {
              const c = choiceOf(r);
              return (
                <li
                  key={r.roomId}
                  className={cn(
                    'rounded-xl border bg-white p-4 shadow-sm transition-colors',
                    c.selected ? 'border-brand-600 ring-2 ring-brand-600/15' : 'border-ink-100',
                  )}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        suppressHydrationWarning
                        checked={c.selected}
                        onChange={(e) => update(r, { selected: e.target.checked })}
                        className="mt-1 h-5 w-5 shrink-0 rounded accent-brand-600"
                        aria-describedby={`room-${r.roomId}-info`}
                      />
                      <span>
                        <span className="block font-semibold text-ink-900">
                          {ROOM_TYPE_LABELS[r.type]} room {r.roomNumber}
                        </span>
                        <span id={`room-${r.roomId}-info`} className="block text-sm text-ink-500">
                          {r.beds} bed{r.beds === 1 ? '' : 's'} · up to {r.maxOccupancy} guest{r.maxOccupancy === 1 ? '' : 's'}
                        </span>
                      </span>
                    </label>
                    <div className="text-left sm:text-right">
                      <Money amount={r.totalPrice} className="font-display text-xl font-bold text-ink-900" />
                      <p className="text-xs text-ink-500">
                        {data.nights} × <Money amount={r.pricePerNight} /> per night
                      </p>
                    </div>
                  </div>
                  {c.selected && (
                    <div className="mt-3 grid grid-cols-2 gap-3 border-t border-ink-100 pt-3 sm:max-w-sm">
                      <Field label="Adults" htmlFor={`a-${r.roomId}`}>
                        <Input id={`a-${r.roomId}`} type="number" inputMode="numeric" min={0} max={r.maxOccupancy} value={c.adults} onChange={(e) => update(r, { adults: e.target.value })} />
                      </Field>
                      <Field label="Children (0–17)" htmlFor={`c-${r.roomId}`}>
                        <Input id={`c-${r.roomId}`} type="number" inputMode="numeric" min={0} max={r.maxOccupancy} value={c.children} onChange={(e) => update(r, { children: e.target.value })} />
                      </Field>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <div
            className={`${selected.length > 0 ? 'sticky bottom-3 z-10 shadow-lg' : ''} flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4 sm:flex-row sm:items-center sm:justify-between`}
          >
            <div>
              {selected.length === 0 ? (
                <p className="text-sm text-ink-500">Select one or more rooms.</p>
              ) : (
                <>
                  <p className="text-sm text-ink-500">
                    {selected.length} room{selected.length === 1 ? '' : 's'} · {totalAdults} adult{totalAdults === 1 ? '' : 's'}
                    {totalChildren > 0 && `, ${totalChildren} child${totalChildren === 1 ? '' : 'ren'}`} · {data.nights} night{data.nights === 1 ? '' : 's'}
                  </p>
                  <p className="text-sm text-ink-700">
                    Total <Money amount={total} className="font-display text-2xl font-bold text-ink-900" />
                  </p>
                </>
              )}
              {bookError && (
                <p role="alert" className="mt-1 text-sm text-red-600">
                  {bookError}
                </p>
              )}
            </div>
            <Button size="lg" onClick={reserve} disabled={selected.length === 0} loading={userLoading && selected.length > 0}>
              Reserve {selected.length > 1 ? `${selected.length} rooms` : 'room'}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
