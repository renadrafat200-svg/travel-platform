import type { Metadata } from 'next';
import { RoomsManager } from '@/components/hotel/RoomsManager';
import { PageHeader } from '@/components/ui/Card';
import { apiServer } from '@/lib/api/server';
import { myHotel } from '@/lib/hotel-moderator';
import type { Room } from '@/lib/hotels';

export const metadata: Metadata = { title: 'Rooms', robots: { index: false } };

/** HTL-03 / HTL-05 / HTL-06: the hotel's rooms, deactivated ones included (Dynamic SSR, hotel moderators only) */
export default async function HotelRoomsPage() {
  const hotel = await myHotel();
  const { items } = await apiServer<{ items: Room[] }>(`/hotels/${hotel.id}/rooms`, { query: { includeInactive: true } });
  return (
    <>
      <PageHeader
        title="Rooms"
        description="A room can only be booked on the dates you open for it: open a room with “Dates” to set them, block nights and see its calendar."
      />
      <RoomsManager hotelId={hotel.id} rooms={items} />
    </>
  );
}
