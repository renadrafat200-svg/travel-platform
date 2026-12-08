/**
 * Flights and airlines (malak member 2). Types mirror the backend responses:
 * GET /api/flights/search, GET /api/flights/:id, GET /api/flights/mine, GET /api/airlines/mine.
 */
import type { Paginated } from '@/lib/api/types';

export type CabinClass = 'economy' | 'premium_economy' | 'business' | 'first';
export type FlightStatus = 'scheduled' | 'departed' | 'cancelled';

export const CABIN_CLASSES: CabinClass[] = ['economy', 'premium_economy', 'business', 'first'];

export const CABIN_LABELS: Record<CabinClass, string> = {
  economy: 'Economy',
  premium_economy: 'Premium economy',
  business: 'Business',
  first: 'First',
};

export const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: 'price:asc', label: 'Cheapest first' },
  { value: 'price:desc', label: 'Most expensive first' },
  { value: 'departureTime:asc', label: 'Earliest departure' },
  { value: 'departureTime:desc', label: 'Latest departure' },
  { value: 'arrivalTime:asc', label: 'Earliest arrival' },
  { value: 'duration:asc', label: 'Shortest' },
];

/** GET /api/airports */
export interface Airport {
  iataCode: string;
  name: string;
  cityId?: string;
  countryCode?: string;
  timeZone: string;
}

/** GET /api/countries */
export interface Country {
  code: string;
  name: string;
  currency: string;
}

/** One end of a flight: the airport's own local time plus its UTC offset (FLT-02) */
export interface FlightPoint {
  airport: string;
  airportName?: string;
  cityId?: string;
  timeZone?: string;
  /** "2026-12-10T09:30" in the airport's time zone */
  localTime?: string;
  /** "UTC+02:00" */
  utcOffset?: string;
  utc: string;
}

export interface Cabin {
  id: string;
  cabinClass: CabinClass;
  totalSeats: number;
  availableSeats: number;
  price: number;
  prices: { adult: number; child: number; infant: number };
  baggageAllowance: { freeBags: number; maxBagWeightKg: number };
}

export interface BaggagePolicy {
  extraBagPrice: number;
  maxExtraBags: number;
  currency?: string;
  notes?: string;
  freeAllowance?: string;
}

export interface CancellationRule {
  daysBeforeDeparture: number;
  refundPercent: number;
}

export interface CancellationPolicy {
  rules: CancellationRule[];
  notes?: string;
}

export interface Flight {
  id: string;
  flightNumber: string;
  airline: { id: string; name?: string; iataCode?: string };
  departure: FlightPoint;
  arrival: FlightPoint;
  durationMinutes: number;
  currency: string;
  status: FlightStatus;
  cancellationReason?: string;
  departedAt?: string;
  cabins: Cabin[];
}

/** GET /api/flights/:id also sends the airline's policies (FLT-17) */
export interface FlightDetails extends Flight {
  baggagePolicy?: BaggagePolicy;
  cancellationPolicy?: CancellationPolicy;
}

/** A search result: the flight plus the price of the chosen cabin for the whole group */
export interface FlightResult extends Flight {
  pricing: {
    cabinId: string;
    cabinClass: CabinClass;
    seatsLeft: number;
    perPassenger: { adult: number; child: number; infant: number };
    totalPrice: number;
    currency: string;
  };
}

/** GET /api/flights/search */
export interface FlightSearchResponse {
  tripType: 'one_way' | 'round_trip';
  passengers: { adults: number; children: number; infants: number };
  cabinClass: CabinClass;
  outbound: Paginated<FlightResult>;
  return?: Paginated<FlightResult>;
  message?: string;
}

/** GET /api/airlines/mine and /api/airlines/:id */
export interface Airline {
  id: string;
  name: string;
  iataCode: string;
  country: string;
  description?: string;
  logoUrl?: string | null;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  baggagePolicy: BaggagePolicy;
  cancellationPolicy: CancellationPolicy;
  isActive: boolean;
}

/** "2h 05m" */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

/** "09:30" from "2026-12-10T09:30" */
export function timeOf(local?: string): string {
  return local?.slice(11, 16) ?? '';
}

/** +1 when the arrival is on a later local day than the departure */
export function dayShift(dep?: string, arr?: string): number {
  if (!dep || !arr) return 0;
  const a = Date.parse(`${dep.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${arr.slice(0, 10)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** The search query names, exactly as the backend expects them */
export interface FlightSearchParams {
  from: string;
  to: string;
  departureDate: string;
  returnDate?: string;
  adults: number;
  children: number;
  infants: number;
  cabinClass: CabinClass;
}

/** Reads and cleans the search part of a URL (?from=CAI&to=DXB&departureDate=...) */
export function readSearchParams(sp: Record<string, string | undefined>): FlightSearchParams {
  const int = (v: string | undefined, def: number, min: number, max: number) => {
    const n = Number.parseInt(v ?? '', 10);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
  };
  const cabin = CABIN_CLASSES.includes(sp.cabinClass as CabinClass) ? (sp.cabinClass as CabinClass) : 'economy';
  return {
    from: (sp.from ?? '').toUpperCase(),
    to: (sp.to ?? '').toUpperCase(),
    departureDate: sp.departureDate ?? '',
    returnDate: sp.returnDate || undefined,
    adults: int(sp.adults, 1, 1, 9),
    children: int(sp.children, 0, 0, 8),
    infants: int(sp.infants, 0, 0, 9),
    cabinClass: cabin,
  };
}

/** Link to Member 3's booking page with the chosen flight(s) and passengers */
export function bookingHref(p: {
  outbound: string;
  returnFlight?: string;
  cabinClass: CabinClass;
  adults: number;
  children: number;
  infants: number;
}): string {
  const qs = new URLSearchParams({
    outbound: p.outbound,
    cabinClass: p.cabinClass,
    adults: String(p.adults),
    children: String(p.children),
    infants: String(p.infants),
  });
  if (p.returnFlight) qs.set('returnFlight', p.returnFlight);
  return `/flights/book?${qs.toString()}`;
}