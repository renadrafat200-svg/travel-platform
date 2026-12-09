'use client';

import { useState, type FormEvent } from 'react';
import { HotelCard } from '@/components/hotels/HotelCard';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Alert, EmptyState } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { hotelHref } from '@/lib/hotels';
import type { CityGroup, ItineraryHotels as HotelsResult } from '@/lib/itineraries';

/**
 * ITN-25: hotels for one city group of my itinerary. Check-in is the group's first day and
 * check-out the day after its last day (the backend works them out). "Book" opens Obay's
 * hotel page with those dates, guests and rooms.
 */
export function ItineraryHotels({ itineraryId, groups }: { itineraryId: string; groups: CityGroup[] }) {
  const [groupIndex, setGroupIndex] = useState(String(groups[0]?.groupNumber ?? 1));
  const [guests, setGuests] = useState('2');
  const [rooms, setRooms] = useState('1');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<HotelsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (groups.length === 0) {
    return <p className="text-sm text-ink-500">Add days to your itinerary to look for hotels.</p>;
  }

  const search = async (toPage: number) => {
    const g = Number(guests);
    const r = Number(rooms);
    if (!Number.isInteger(g) || g < 1) return setError('At least 1 guest');
    if (!Number.isInteger(r) || r < 1) return setError('At least 1 room');
    if (r > g) return setError('Every room needs at least one guest, so rooms cannot be more than guests');
    setBusy(true);
    setError(null);
    try {
      const data = await apiClient<HotelsResult>(`/itineraries/${itineraryId}/hotels`, {
        query: { groupIndex, guests: g, rooms: r, page: toPage, limit: 5 },
      });
      setResult(data);
      setPage(toPage);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void search(1);
  };

  const list = result?.hotels;

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <Field label="City" htmlFor="hotels-group">
          <Select
            id="hotels-group"
            value={groupIndex}
            onChange={(e) => setGroupIndex(e.target.value)}
            options={groups.map((g) => ({
              value: String(g.groupNumber),
              label: `${g.cityName} · ${g.firstDay === g.lastDay ? `day ${g.firstDay}` : `days ${g.firstDay}–${g.lastDay}`}`,
            }))}
          />
        </Field>
        <Field label="Guests" htmlFor="hotels-guests">
          <Input id="hotels-guests" type="number" min={1} max={100} value={guests} onChange={(e) => setGuests(e.target.value)} />
        </Field>
        <Field label="Rooms" htmlFor="hotels-rooms">
          <Input id="hotels-rooms" type="number" min={1} max={10} value={rooms} onChange={(e) => setRooms(e.target.value)} />
        </Field>
        <Button type="submit" loading={busy}>Find hotels</Button>
      </form>

      {error && <Alert kind="error">{error}</Alert>}

      {result && list && (
        <div className="space-y-3">
          <p className="text-sm text-ink-500">
            {list.total} hotel{list.total === 1 ? '' : 's'} in {result.group.cityName} from {formatDate(result.checkIn)} to{' '}
            {formatDate(result.checkOut)} for {result.guests} guest{result.guests === 1 ? '' : 's'}, {result.rooms} room
            {result.rooms === 1 ? '' : 's'}.
          </p>
          {list.items.length === 0 ? (
            <EmptyState title="No free hotels for these dates" message="Try fewer rooms, or another city of your trip." />
          ) : (
            <ul className="space-y-3">
              {list.items.map((h) => {
                const href = hotelHref(h.hotel.id, { checkIn: result.checkIn, checkOut: result.checkOut, guests: result.guests, rooms: result.rooms });
                return (
                  <li key={h.hotel.id}>
                    <HotelCard
                      id={h.hotel.id}
                      name={h.hotel.name}
                      city={h.hotel.city}
                      country={h.hotel.country}
                      starRating={h.hotel.starRating}
                      averageRating={h.hotel.averageRating}
                      reviewCount={h.hotel.reviewCount}
                      photo={h.hotel.photo}
                      amenities={h.hotel.amenities}
                      pricePerNight={h.pricePerNight}
                      href={href}
                      actions={<ButtonLink href={href} size="sm">Book</ButtonLink>}
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {list.totalPages > 1 && (
            <div className="flex items-center justify-between gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1 || busy} onClick={() => void search(page - 1)}>← Previous</Button>
              <span className="text-sm text-ink-500">Page {page} of {list.totalPages}</span>
              <Button variant="secondary" size="sm" disabled={page >= list.totalPages || busy} onClick={() => void search(page + 1)}>Next →</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
