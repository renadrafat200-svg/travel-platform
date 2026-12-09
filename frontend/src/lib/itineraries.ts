/**
 * Itineraries (Member 7): types that mirror the backend responses (Swagger: Itineraries) and
 * small helpers shared by the itinerary pages.
 * Dates are "YYYY-MM-DD"; a day's date is the start date + (day number - 1).
 */
import type { CabinClass, FlightResult } from '@/lib/flights';
import type { HotelSearchResponse } from '@/lib/hotels';

/** The public page /itineraries/[id] is rebuilt at most every 5 minutes (ISR) */
export const ITINERARY_REVALIDATE_SECONDS = 300;

export type Visibility = 'public' | 'private';

export type BudgetCategory = 'food' | 'accommodation' | 'in_city_transport' | 'activities';
export const BUDGET_CATEGORIES: BudgetCategory[] = ['food', 'accommodation', 'in_city_transport', 'activities'];

/** The budget summary also has intercity transport (ITN-16) */
export type SummaryCategory = BudgetCategory | 'intercity_transport';
export const SUMMARY_CATEGORIES: SummaryCategory[] = [...BUDGET_CATEGORIES, 'intercity_transport'];

export const CATEGORY_LABELS: Record<SummaryCategory, string> = {
  food: 'Food',
  accommodation: 'Accommodation',
  in_city_transport: 'In-city transport',
  activities: 'Activities',
  intercity_transport: 'Between cities',
};

export type TransportMode = 'flight' | 'train' | 'bus' | 'car' | 'ferry' | 'taxi' | 'other';
export const TRANSPORT_MODES: TransportMode[] = ['flight', 'train', 'bus', 'car', 'ferry', 'taxi', 'other'];
export const TRANSPORT_LABELS: Record<TransportMode, string> = {
  flight: 'Flight',
  train: 'Train',
  bus: 'Bus',
  car: 'Car',
  ferry: 'Ferry',
  taxi: 'Taxi',
  other: 'Other',
};

/** Limits from the backend (itinerary.constants.ts) */
export const LIMITS = {
  title: 100,
  countries: 20,
  days: 60,
  dayNotes: 2000,
  activityName: 100,
  activityDescription: 1000,
  activityImages: 5,
  note: 200,
} as const;

export interface ClonedFrom {
  itineraryId: string;
  authorId: string;
  authorName: string;
  title: string;
}

export interface ActivityImage {
  id: string;
  /** "/api/activities/images/<file>", served through the /api rewrite */
  url: string;
}

export interface Activity {
  id: string;
  name: string;
  description?: string;
  /** "09:30" or null */
  time: string | null;
  cost: number | null;
  currency: string | null;
  images: ActivityImage[];
}

export interface BudgetEntry {
  id: string;
  category: BudgetCategory;
  amount: number;
  currency: string;
  note?: string;
}

export interface ItineraryDay {
  id: string;
  dayNumber: number;
  date: string;
  /** city id, e.g. "cairo" */
  city: string;
  cityName: string;
  notes: string;
  activities: Activity[];
  budgets: BudgetEntry[];
  /** Budget entries + activity costs + transport of this day in budget.currency; null without exchange rates */
  total: number | null;
}

export interface TransportCost {
  id: string;
  mode: TransportMode;
  fromCity: string;
  toCity: string;
  amount: number;
  currency: string;
  dayId: string;
  dayNumber: number | null;
  note?: string;
}

/** ITN-09: consecutive days in the same city */
export interface CityGroup {
  groupNumber: number;
  city: string;
  cityName: string;
  firstDay: number;
  lastDay: number;
  startDate: string;
  endDate: string;
  dayCount: number;
  dayIds: string[];
  subtotal: number | null;
}

/** ITN-27 (bonus): a confirmed booking attached to my itinerary */
export interface AttachedBooking {
  id: string;
  bookingType: 'flight' | 'hotel';
  bookingId: string;
  attachedAt: string;
  /** null if the booking no longer exists */
  booking: {
    reference: string;
    status: string;
    title: string;
    startDate: string;
    endDate: string;
    totalAmount: number;
    currency: string;
  } | null;
  /** The day numbers whose dates fall in the booking */
  dayNumbers: number[];
}

/** GET /api/itineraries/:id (and the answer of every edit) */
export interface Itinerary {
  id: string;
  owner: string;
  title: string;
  countries: string[];
  startDate: string;
  endDate: string;
  dayCount: number;
  visibility: Visibility;
  isHidden: boolean;
  clonedFrom: ClonedFrom | null;
  days: ItineraryDay[];
  transportCosts: TransportCost[];
  groups: CityGroup[];
  budget: { currency: string; total: number | null; rateDate: string | null };
  /** Only on GET /api/itineraries/:id (the owner's view) */
  bookings?: AttachedBooking[];
  createdAt: string;
  updatedAt: string;
}

/** GET /api/itineraries/public/:id */
export interface PublicItinerary extends Itinerary {
  author: { id: string; name: string };
  readOnly: boolean;
}

/** One row of GET /api/itineraries (my itineraries) */
export interface ItinerarySummary {
  id: string;
  title: string;
  countries: string[];
  startDate: string;
  endDate: string;
  days: number;
  visibility: Visibility;
  isHidden: boolean;
  clonedFrom: ClonedFrom | null;
  updatedAt: string;
}

/** One row of GET /api/itineraries/public/search */
export interface PublicItinerarySummary {
  id: string;
  title: string;
  countries: string[];
  cities: string[];
  startDate: string;
  endDate: string;
  days: number;
  author: { id: string; name: string };
  clonedFrom: ClonedFrom | null;
  updatedAt: string;
}

/** GET /api/itineraries/:id/budget-summary?currency= */
export interface BudgetSummary {
  itineraryId: string;
  currency: string;
  /** Date of the exchange rates used, null when no conversion was needed */
  rateDate: string | null;
  ratesFetchedAt: string | null;
  byCategory: Record<SummaryCategory, number>;
  byDay: { dayId: string; dayNumber: number; date: string; city: string; total: number }[];
  byGroup: (Omit<CityGroup, 'subtotal'> & { subtotal: number })[];
  total: number;
  /** The amounts as entered, per currency, before conversion */
  originalAmounts: { currency: string; amount: number }[];
}

/** GET /api/itineraries/:id/hotels */
export interface ItineraryHotels {
  group: Omit<CityGroup, 'subtotal'>;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  hotels: HotelSearchResponse;
}

/** GET /api/itineraries/:id/flights */
export interface ItineraryFlights {
  tripType: 'one_way' | 'round_trip';
  from: string;
  destinationCity: string;
  departureDate: string;
  returnDate: string | null;
  results: {
    to: string;
    airport: string;
    tripType: 'one_way' | 'round_trip';
    passengers: { adults: number; children: number; infants: number };
    cabinClass: CabinClass;
    outbound: { items: FlightResult[]; total: number; page: number; limit: number; totalPages: number };
    return?: { items: FlightResult[]; total: number; page: number; limit: number; totalPages: number };
    message?: string;
  }[];
}

// ---------- helpers ----------

/** "3 days" */
export function daysLabel(n: number): string {
  return `${n} ${n === 1 ? 'day' : 'days'}`;
}

/** Joins a list of country codes or city names into "EG, JO" */
export function listLabel(items: string[], max = 4): string {
  if (items.length <= max) return items.join(', ');
  return `${items.slice(0, max).join(', ')} +${items.length - max}`;
}

/** The days of a booking as "Day 2" or "Days 2–4" */
export function dayNumbersLabel(numbers: number[]): string {
  if (numbers.length === 0) return 'Outside the trip dates';
  if (numbers.length === 1) return `Day ${numbers[0]}`;
  return `Days ${numbers[0]}–${numbers[numbers.length - 1]}`;
}

/**
 * Reads an amount typed in a form: '' -> null, "12.5" -> 12.5.
 * Returns an error message for a negative number or more than 2 decimals (the backend's rules).
 */
export function parseAmount(value: string): { amount: number | null; error?: string } {
  const v = value.trim().replace(',', '.');
  if (v === '') return { amount: null };
  const n = Number(v);
  if (!Number.isFinite(n)) return { amount: null, error: 'Enter a number, e.g. 25 or 12.50' };
  if (n < 0) return { amount: null, error: 'The amount cannot be negative' };
  if (Math.round(n * 100) / 100 !== n) return { amount: null, error: 'Use at most 2 decimals' };
  if (n > 1_000_000_000) return { amount: null, error: 'That amount is too large' };
  return { amount: n };
}

/** Total of the amounts entered on a day, per currency (shown when no exchange rates are available) */
export function dayAmountsByCurrency(day: ItineraryDay, transport: TransportCost[] = []): { currency: string; amount: number }[] {
  const totals = new Map<string, number>();
  const add = (currency: string | null, amount: number | null) => {
    if (!currency || amount === null) return;
    totals.set(currency, Math.round(((totals.get(currency) ?? 0) + amount) * 100) / 100);
  };
  for (const b of day.budgets) add(b.currency, b.amount);
  for (const a of day.activities) add(a.currency, a.cost);
  for (const t of transport) if (t.dayId === day.id) add(t.currency, t.amount);
  return [...totals.entries()].map(([currency, amount]) => ({ currency, amount }));
}
