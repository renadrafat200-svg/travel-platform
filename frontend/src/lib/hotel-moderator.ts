import 'server-only';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';
import type { Hotel, Reservation } from '@/lib/hotels';

/** The hotel the logged-in hotel moderator manages (GET /api/hotels/mine). The /hotel layout already checked the role. */
export function myHotel(): Promise<Hotel> {
  return apiServer<Hotel>('/hotels/mine');
}

/** Reservations of a hotel (HTL-22): from = stays ending after this date, to = stays starting before it */
export function reservationsOf(
  hotelId: string,
  query: { status?: string; from?: string; to?: string; roomId?: string; page?: number; limit?: number },
): Promise<Paginated<Reservation>> {
  return apiServer<Paginated<Reservation>>(`/hotels/${hotelId}/bookings`, { query: { limit: 10, ...query } });
}
