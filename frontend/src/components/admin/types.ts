/** Shapes of the admin endpoints (Member 1). See Swagger, tag "Admin". */

export interface AdminAccount {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'user' | 'admin' | 'airline_moderator' | 'hotel_moderator';
  status: 'active' | 'suspended' | 'deactivated';
  emailVerified: boolean;
  mustChangePassword: boolean;
  providerType?: 'airline' | 'hotel';
  providerId?: string;
  createdAt: string;
}

export interface Provider {
  id: string;
  name: string;
  isActive: boolean;
  // airline
  iataCode?: string;
  country?: string;
  // hotel
  city?: string;
  starRating?: number;
  createdAt?: string;
}

export interface AdminReport {
  _id: string;
  reporter: { _id: string; email: string; firstName: string; lastName: string } | null;
  targetType: 'post' | 'comment' | 'review' | 'itinerary';
  targetId: string;
  reason: string;
  details?: string;
  status: 'open' | 'dismissed' | 'content_hidden' | 'content_deleted';
  resolutionNote?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface AuditLog {
  _id: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface AdminFlightBooking {
  id: string;
  bookingType: 'flight';
  reference: string;
  status: string;
  user: string;
  totalAmount: number;
  flights: { flightNumber: string; route: string; departureUtc: string; departureLocal?: string; cabinClass: string; seats: number }[];
  passengerCounts?: { adults: number; children: number; infants: number };
  createdAt: string;
}

export interface AdminHotelBooking {
  id: string;
  bookingType: 'hotel';
  reference: string;
  status: string;
  user: string;
  hotel: { id: string; name: string; city: string };
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: { roomNumber: string; type: string }[];
  totalAmount: number;
  createdAt: string;
}

export const ROLE_OPTIONS = [
  { value: 'user', label: 'Traveller' },
  { value: 'airline_moderator', label: 'Airline moderator' },
  { value: 'hotel_moderator', label: 'Hotel moderator' },
  { value: 'admin', label: 'Administrator' },
];

export const REASON_LABELS: Record<string, string> = {
  spam: 'Spam',
  offensive: 'Offensive',
  inappropriate: 'Inappropriate',
  false_information: 'False information',
  other: 'Other',
};

/** First value of a search param */
export function one(v: string | string[] | undefined): string | undefined {
  const x = Array.isArray(v) ? v[0] : v;
  return x === '' ? undefined : x;
}
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
