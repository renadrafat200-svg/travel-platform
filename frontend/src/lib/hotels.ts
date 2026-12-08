/**
 * Hotels (Member 4): types that mirror the backend responses (Swagger: Hotels, Hotel rooms,
 * Hotel bookings) and small helpers shared by the hotel pages.
 * Hotel dates are the hotel's LOCAL dates "YYYY-MM-DD"; checkOut is the day you leave, not a night.
 */

export type RoomType = 'single' | 'double' | 'twin' | 'triple' | 'family' | 'suite';
export const ROOM_TYPES: RoomType[] = ['single', 'double', 'twin', 'triple', 'family', 'suite'];
export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  single: 'Single',
  double: 'Double',
  twin: 'Twin',
  triple: 'Triple',
  family: 'Family',
  suite: 'Suite',
};

export type HotelBookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'expired';
export const BOOKING_STATUS_LABELS: Record<HotelBookingStatus, string> = {
  pending: 'Pending payment',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export interface CancellationTier {
  daysBeforeCheckIn: number;
  refundPercent: number;
}

export interface HotelPolicies {
  checkInTime: string;
  checkOutTime: string;
  cancellationTiers: CancellationTier[];
  notes?: string;
}

/** Short hotel info used in search results and bookings */
export interface HotelSummary {
  id: string;
  name: string;
  city: string;
  country: string;
  address: string;
  starRating: number;
  /** null = no reviews yet */
  averageRating: number | null;
  reviewCount: number;
  amenities: string[];
  photo?: string;
}

/** GET /api/hotels/:id and /api/hotels/mine */
export interface Hotel {
  id: string;
  name: string;
  address: string;
  city: string;
  country: string;
  timeZone: string;
  description?: string;
  starRating: number;
  amenities: string[];
  photos: { id: string; url: string }[];
  currency: string;
  policies: HotelPolicies;
  averageRating: number | null;
  reviewCount: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** One free room of GET /api/hotels/:id/rooms/available */
export interface AvailableRoom {
  roomId: string;
  roomNumber: string;
  type: RoomType;
  beds: number;
  maxOccupancy: number;
  pricePerNight: number;
  totalPrice: number;
}

export interface AvailableRooms {
  hotel: HotelSummary;
  checkIn: string;
  checkOut: string;
  nights: number;
  checkInTime: string;
  checkOutTime: string;
  currency: string;
  items: AvailableRoom[];
}

/** GET /api/hotels/:id (with dates it also lists the free rooms) */
export interface HotelDetails extends Hotel {
  reviews: { id: string; rating: number; comment?: string; createdAt: string }[];
  availableRooms?: AvailableRooms;
}

/** GET /api/hotels/search */
export interface HotelSearchResult {
  hotel: HotelSummary;
  /** Price per night of the cheapest qualifying room */
  pricePerNight: number;
  currency: string;
  freeRooms: number;
  nights: number;
}

export interface HotelSearchResponse {
  search: { city?: string; country?: string; checkIn: string; checkOut: string; nights: number; guests: number; rooms: number };
  items: HotelSearchResult[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** A room as the moderator sees it (GET /api/hotels/:id/rooms) */
export interface Room {
  id: string;
  hotelId: string;
  roomNumber: string;
  type: RoomType;
  description?: string;
  beds: number;
  maxOccupancy: number;
  pricePerNight: number;
  currency: string;
  amenities: string[];
  isActive: boolean;
}

/** A bookable date range or a block: from = first night, to = first night NOT included */
export interface RoomRange {
  id: string;
  from: string;
  to: string;
  nights: number;
}

export interface RoomBlock extends RoomRange {
  roomId: string;
  roomNumber: string;
  reason?: string;
  createdAt: string;
}

export type NightStatus = 'available' | 'booked' | 'blocked' | 'not_bookable';

export interface CalendarNight {
  date: string;
  status: NightStatus;
  reference?: string;
  reservationStatus?: HotelBookingStatus;
  reservationId?: string;
  blockId?: string;
}

/** GET /api/hotels/:id/rooms/:roomId/calendar */
export interface RoomCalendar {
  room: Room;
  from: string;
  to: string;
  nights: CalendarNight[];
}

/** GET /api/hotels/:id/availability (every room) */
export interface HotelCalendar {
  hotelId: string;
  from: string;
  to: string;
  rooms: RoomCalendar[];
}

/** One item of GET /api/hotel-bookings (my reservations) */
export interface HotelBookingSummary {
  id: string;
  reference: string;
  status: HotelBookingStatus;
  hotel: { id: string; name: string; city: string };
  checkIn: string;
  checkOut: string;
  checkInTime: string;
  checkOutTime: string;
  nights: number;
  rooms: { roomNumber: string; type: RoomType }[];
  guests: { adults: number; children: number };
  totalAmount: number;
  currency: string;
  holdExpiresAt?: string;
}

/** GET /api/hotel-bookings/:id (and the answer of POST /api/hotel-bookings) */
export interface HotelBooking extends Omit<HotelBookingSummary, 'rooms'> {
  bookingType: 'hotel';
  checkInAt: string;
  checkOutAt: string;
  rooms: {
    roomId: string;
    roomNumber: string;
    type: RoomType;
    beds: number;
    adults: number;
    children: number;
    pricePerNight: number;
    amount: number;
  }[];
  guestName: string;
  cancellationTiers: CancellationTier[];
  confirmedAt?: string;
  paymentReference?: string;
  completedAt?: string;
  expiredAt?: string;
  cancelledAt?: string;
  cancelledBy?: 'user' | 'hotel' | 'admin';
  cancellationReason?: string;
  refundPercent?: number;
  refundAmount?: number;
  refundStatus: 'none' | 'pending' | 'refunded' | 'failed';
  createdAt: string;
  updatedAt: string;
}

export interface MyHotelBookings {
  upcoming: Paged<HotelBookingSummary>;
  past: Paged<HotelBookingSummary>;
  cancelled: Paged<HotelBookingSummary>;
}

interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** GET /api/hotel-bookings/:id/refund-preview */
export interface RefundPreview {
  bookingId: string;
  reference: string;
  checkIn: string;
  totalAmount: number;
  currency: string;
  daysBeforeCheckIn: number;
  refundPercent: number;
  refundAmount: number;
  cancellationTiers: CancellationTier[];
}

/** One item of GET /api/hotels/:id/bookings (moderator) */
export interface Reservation {
  id: string;
  reference: string;
  status: HotelBookingStatus;
  guest: { name: string; email: string };
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: { roomId: string; roomNumber: string; adults: number; children: number }[];
  totalAdults: number;
  totalChildren: number;
  totalAmount: number;
  currency: string;
  createdAt: string;
}

/** GET /api/cities */
export interface City {
  id: string;
  name: string;
  countryCode: string;
}

// ---------- search params ----------

export interface HotelSearchParams {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reads /hotels/search?city=&checkIn=&checkOut=&guests=&rooms= (the home page sends exactly
 * these names). Bad values become empty / defaults; the backend checks the rest.
 */
export function readHotelSearchParams(sp: Record<string, string | string[] | undefined>): HotelSearchParams {
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() ?? '';
  };
  const int = (k: string, def: number, min: number, max: number) => {
    const n = Number(one(k));
    return Number.isInteger(n) && n >= min && n <= max ? n : def;
  };
  return {
    city: one('city').toLowerCase(),
    country: one('country').toUpperCase(),
    checkIn: DATE.test(one('checkIn')) ? one('checkIn') : '',
    checkOut: DATE.test(one('checkOut')) ? one('checkOut') : '',
    guests: int('guests', 2, 1, 100),
    rooms: int('rooms', 1, 1, 10),
  };
}

/** Link to a hotel page that keeps the searched dates and guests */
export function hotelHref(id: string, p?: Partial<HotelSearchParams>): string {
  const qs = new URLSearchParams();
  if (p?.checkIn) qs.set('checkIn', p.checkIn);
  if (p?.checkOut) qs.set('checkOut', p.checkOut);
  if (p?.guests) qs.set('guests', String(p.guests));
  if (p?.rooms && p.rooms > 1) qs.set('rooms', String(p.rooms));
  const s = qs.toString();
  return s ? `/hotels/${id}?${s}` : `/hotels/${id}`;
}

// ---------- small helpers ----------

/** Nights between two YYYY-MM-DD dates */
export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000);
}

/** Every YYYY-MM-DD date from `from` up to (not including) `to` */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) < to; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** "Cairo" from "cairo" or "new_york" -> "New York" when the city list is not at hand */
export function cityLabel(id: string, cities?: City[]): string {
  const found = cities?.find((c) => c.id === id);
  if (found) return found.name;
  return id.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** "7+ days before check-in: 100% back" lines, highest threshold first (HTL-10) */
export function describeTier(t: CancellationTier): string {
  const when = t.daysBeforeCheckIn === 0 ? 'Before the check-in date' : `${t.daysBeforeCheckIn}+ day${t.daysBeforeCheckIn === 1 ? '' : 's'} before check-in`;
  return `${when}: ${t.refundPercent === 0 ? 'no refund' : `${t.refundPercent}% refund`}`;
}

export function sortTiers(tiers: CancellationTier[]): CancellationTier[] {
  return [...tiers].sort((a, b) => b.daysBeforeCheckIn - a.daysBeforeCheckIn);
}

/** Today's date in the given IANA time zone (the hotel's), YYYY-MM-DD */
export function todayInZone(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** Room selection in the URL of /hotels/book: "roomId:adults:children,roomId:adults:children" */
export interface RoomChoice {
  roomId: string;
  adults: number;
  children: number;
}

export function encodeRoomChoices(rooms: RoomChoice[]): string {
  return rooms.map((r) => `${r.roomId}:${r.adults}:${r.children}`).join(',');
}

export function decodeRoomChoices(value: string | undefined): RoomChoice[] {
  if (!value) return [];
  return value
    .split(',')
    .map((part) => {
      const [roomId, a, c] = part.split(':');
      return { roomId, adults: Number(a), children: Number(c) || 0 };
    })
    .filter((r) => /^[a-f0-9]{24}$/i.test(r.roomId) && Number.isInteger(r.adults) && r.adults >= 0 && Number.isInteger(r.children) && r.children >= 0);
}

/** Adds days to a YYYY-MM-DD date (usable in server components, unlike the DatePicker helper) */
export function plusDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
