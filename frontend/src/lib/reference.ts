/**
 * Reference data (Member 2): airports, cities, countries, currencies and attractions from the
 * official CSV files, served by the backend's public lookups (GET /api/airports, /cities, ...).
 *
 * Server components: `await getAirports()` etc. (cached for a day, no cookies, safe on ISR pages).
 * Client components: use the pickers in '@/components/pickers' (they load the lists themselves).
 */
import { apiServer } from '@/lib/api/server';

/** GET /api/airports */
export interface Airport {
  iataCode: string;
  name: string;
  /** city id, e.g. "cairo" */
  cityId?: string;
  countryCode?: string;
  /** IANA time zone, e.g. "Africa/Cairo" */
  timeZone: string;
}

/** GET /api/cities */
export interface City {
  /** e.g. "cairo" */
  id: string;
  name: string;
  countryCode: string;
}

/** GET /api/countries */
export interface Country {
  /** ISO code, e.g. "EG" */
  code: string;
  name: string;
  /** e.g. "EGP" */
  currency: string;
}

/** GET /api/attractions */
export interface Attraction {
  id: string;
  name: string;
  cityId: string;
}

/** The lists hardly ever change: cache them for a day */
const DAY = 86_400;

async function referenceGet<T>(path: string, query?: Record<string, string | undefined>): Promise<T> {
  return apiServer<T>(path, { auth: false, query, next: { revalidate: DAY } });
}

export const getAirports = () => referenceGet<Airport[]>('/airports');
export const getCities = (country?: string) => referenceGet<City[]>('/cities', { country });
export const getCountries = () => referenceGet<Country[]>('/countries');
export const getCurrencies = () => referenceGet<string[]>('/currencies');
export const getAttractions = (city?: string) => referenceGet<Attraction[]>('/attractions', { city });
