/**
 * Final evaluation data (SP1_Final_Evaluation_Student_Pack.xlsx, "Seed List").
 *
 *   npm run build
 *   npm run eval:seed  -- --date 2026-12-16   # wipes the app data and creates every Seed List row
 *   npm run eval:reset -- --date 2026-12-16   # after the evaluation: the same full re-seed (restores every row)
 *   npm run eval:prep                          # right before the slot: HOLD-F5, U4 lock, S1 inactive session
 *
 * D = the evaluation date. Every date in the Seed List is relative to it (D+5 = 5 days after D).
 * The script uses the app's own services, so every rule (seat holds, prices, policies) is the real one,
 * and every confirmed booking is paid with a REAL Stripe test PaymentIntent (test card pm_card_visa).
 * Reference data (countries, cities, airports, attractions) is never touched.
 *
 * It needs backend/.env with MONGODB_URI, a Stripe TEST key (sk_test_...), ADMIN_EMAIL / ADMIN_PASSWORD,
 * and FXRATES_API_KEY (for the cached rates, FX1). Emails are switched off while seeding.
 */
// Seeding must not send hundreds of emails: switch mail off before the app reads its settings
process.env.SMTP_HOST = '';
process.env.BREVO_API_KEY = '';

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { AppModule } from '../app.module';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { ProviderType, Role } from '../common/enums/role.enum';
import { UsersService } from '../users/users.service';
import { AuthService } from '../auth/auth.service';
import { AirlinesService } from '../airlines/airlines.service';
import { FlightsService } from '../flights/flights.service';
import { CabinClass } from '../flights/schemas/flight.schema';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import { HotelsService } from '../hotels/hotels.service';
import { RoomsService } from '../hotels/rooms.service';
import { RoomType } from '../hotels/schemas/room.schema';
import { HotelBookingsService } from '../hotel-bookings/hotel-bookings.service';
import { PaymentsService } from '../payments/payments.service';
import { PoliciesService } from '../payments/policies.service';
import { RefundsService } from '../payments/refunds.service';
import { StripeService } from '../payments/stripe.service';
import { BookingType } from '../payments/schemas/policy-acceptance.schema';
import { ReviewsService } from '../reviews/reviews.service';
import { BlogService } from '../blog/blog.service';
import { PostStatus } from '../blog/blog.constants';
import { ItinerariesService } from '../itineraries/itineraries.service';
import { ItineraryItemsService } from '../itineraries/itinerary-items.service';
import { ItineraryPublicService } from '../itineraries/itinerary-public.service';
import { BudgetCategory, TransportMode, Visibility } from '../itineraries/itinerary.constants';
import { ReportsService } from '../reports/reports.service';
import { ReportReason } from '../reports/schemas/report.schema';
import { ReportTargetType } from '../reports/reportable-content';
import { AdminAccountsService } from '../admin/admin-accounts.service';
import { AdminProvidersService } from '../admin/admin-providers.service';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import { image } from './png';

// ---------------------------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------------------------

/** Password of every seeded account except the admin (which keeps ADMIN_PASSWORD from .env) */
const PASSWORD = 'Eval2026pass';
const DOMAIN = 'travel.test';

/** Collections that are never wiped: the official reference data and the cached FX rates (FX1) */
const KEEP = new Set(['countries', 'cities', 'airports', 'attractions', 'exchangerates']);

const DAY_MS = 86_400_000;
const MIN_MS = 60_000;

type Cmd = 'seed' | 'reset' | 'prep';

function args() {
  const [, , cmd = 'seed', ...rest] = process.argv;
  const opts: Record<string, string> = {};
  for (let i = 0; i < rest.length; i++) {
    if (rest[i].startsWith('--')) opts[rest[i].slice(2)] = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : 'true';
  }
  if (!['seed', 'reset', 'prep'].includes(cmd)) throw new Error(`Unknown command ${cmd}. Use seed, reset or prep.`);
  return { cmd: cmd as Cmd, opts };
}

function log(msg: string) {
  console.log(`  ${msg}`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------------------------

async function main() {
  const { cmd, opts } = args();
  if ((cmd === 'seed' || cmd === 'reset') && !/^\d{4}-\d{2}-\d{2}$/.test(opts.date ?? '')) {
    throw new Error('Give the evaluation date: --date YYYY-MM-DD (for example --date 2026-12-16)');
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const s = new Seeder(app, opts.date);
    if (cmd === 'prep') await s.prep();
    else await s.seed();
  } finally {
    await app.close();
  }
}

type App = Awaited<ReturnType<typeof NestFactory.createApplicationContext>>;

class Seeder {
  private readonly conn: Connection;
  private readonly users: UsersService;
  private readonly auth: AuthService;
  private readonly airlines: AirlinesService;
  private readonly flights: FlightsService;
  private readonly flightBookings: FlightBookingsService;
  private readonly hotels: HotelsService;
  private readonly rooms: RoomsService;
  private readonly hotelBookings: HotelBookingsService;
  private readonly payments: PaymentsService;
  private readonly policies: PoliciesService;
  private readonly refunds: RefundsService;
  private readonly stripe: StripeService;
  private readonly reviews: ReviewsService;
  private readonly blog: BlogService;
  private readonly itineraries: ItinerariesService;
  private readonly items: ItineraryItemsService;
  private readonly itineraryPublic: ItineraryPublicService;
  private readonly reports: ReportsService;
  private readonly adminAccounts: AdminAccountsService;
  private readonly adminProviders: AdminProvidersService;
  private readonly fx: ExchangeRatesService;
  private readonly config: ConfigService;

  /** Seed ID -> Mongo id (also saved in the "seedmeta" collection for eval:prep) */
  private readonly ids: Record<string, string> = {};
  /** Seed ID -> AuthUser */
  private readonly who: Record<string, AuthUser> = {};
  private readonly accounts: { seedId: string; role: string; email: string; password: string; note: string }[] = [];
  private readonly notes: string[] = [];
  private readonly D: string;

  constructor(app: App, date?: string) {
    const get = <T>(t: new (...a: never[]) => T) => app.get(t, { strict: false });
    this.conn = app.get<Connection>(getConnectionToken());
    this.users = get(UsersService);
    this.auth = get(AuthService);
    this.airlines = get(AirlinesService);
    this.flights = get(FlightsService);
    this.flightBookings = get(FlightBookingsService);
    this.hotels = get(HotelsService);
    this.rooms = get(RoomsService);
    this.hotelBookings = get(HotelBookingsService);
    this.payments = get(PaymentsService);
    this.policies = get(PoliciesService);
    this.refunds = get(RefundsService);
    this.stripe = get(StripeService);
    this.reviews = get(ReviewsService);
    this.blog = get(BlogService);
    this.itineraries = get(ItinerariesService);
    this.items = get(ItineraryItemsService);
    this.itineraryPublic = get(ItineraryPublicService);
    this.reports = get(ReportsService);
    this.adminAccounts = get(AdminAccountsService);
    this.adminProviders = get(AdminProvidersService);
    this.fx = get(ExchangeRatesService);
    this.config = get(ConfigService);
    this.D = date ?? '';
  }

  // ---------- dates ----------

  /** "YYYY-MM-DD" of D+n */
  day(n: number): string {
    return new Date(Date.parse(`${this.D}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
  }

  /** Local date-time "YYYY-MM-DDTHH:MM" of D+n */
  at(n: number, time: string): string {
    return `${this.day(n)}T${time}`;
  }

  // =============================================================================================
  // SEED
  // =============================================================================================

  async seed() {
    if (!this.stripe.isConfigured || !this.stripe.isTestMode) {
      throw new Error('STRIPE_SECRET_KEY must be a Stripe TEST key (sk_test_...) in backend/.env');
    }
    const db = this.conn.db!;
    console.log(`\nSeeding database "${db.databaseName}" for the evaluation on D = ${this.D}\n`);
    await this.checkReferenceData();

    console.log('1. Clearing old app data (reference data and FX rates are kept)');
    for (const c of await db.listCollections().toArray()) {
      if (!KEEP.has(c.name) && !c.name.startsWith('system.')) await db.collection(c.name).deleteMany({});
    }

    console.log('2. Exchange rates (FX1)');
    try {
      await this.fx.refresh();
      log('rates fetched from FXRatesAPI and cached for today');
    } catch (err) {
      log(`WARNING: could not refresh rates (${(err as Error).message}); the cached ones are kept`);
    }

    console.log('3. Accounts');
    await this.seedAccounts();
    console.log('4. Airlines and flights');
    await this.seedAirlinesAndFlights();
    console.log('5. Hotels and rooms');
    await this.seedHotels();
    console.log('6. Flight bookings (real Stripe test payments)');
    await this.seedFlightBookings();
    console.log('7. Hotel reservations and reviews (real Stripe test payments)');
    await this.seedHotelBookings();
    console.log('8. Itineraries');
    await this.seedItineraries();
    console.log('9. Blog');
    await this.seedBlog();
    console.log('10. Reports and admin history');
    await this.seedAdmin();
    console.log('11. Time-sensitive rows (HOLD-F5, U4 lock, S1)');
    await this.prepTimeSensitive();

    await db.collection('seedmeta').deleteMany({});
    await db.collection('seedmeta').insertOne({ date: this.D, ids: this.ids, createdAt: new Date() });
    this.writeSheet();
    console.log('\nDone. Every Seed List row is in the database.\n');
  }

  private async checkReferenceData() {
    const db = this.conn.db!;
    const need: [string, string][] = [
      ['airports', 'CAI'], ['airports', 'LXR'], ['airports', 'DXB'], ['airports', 'HND'], ['airports', 'FRA'],
      ['airports', 'LHR'], ['airports', 'CDG'], ['airports', 'RUH'], ['cities', 'cairo'], ['cities', 'luxor'],
      ['countries', 'EG'], ['countries', 'US'],
    ];
    for (const [col, id] of need) {
      if (!(await db.collection(col).findOne({ _id: id as never }))) {
        throw new Error(`Reference data is missing ${col} ${id}. Start the backend once so it loads backend/data/*.csv.`);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Accounts
  // ---------------------------------------------------------------------------------------------

  private async account(
    seedId: string,
    email: string,
    firstName: string,
    lastName: string,
    note: string,
    extra: { role?: Role; providerType?: ProviderType; providerId?: string; password?: string } = {},
  ): Promise<AuthUser> {
    const password = extra.password ?? PASSWORD;
    const doc = await this.users.create({
      email,
      password,
      firstName,
      lastName,
      role: extra.role ?? Role.USER,
      providerType: extra.providerType,
      providerId: extra.providerId,
      termsAcceptedAt: new Date(),
    });
    await this.conn.collection('users').updateOne(
      { _id: doc._id },
      { $set: { emailVerified: true, emailVerifiedAt: new Date(), 'preferences.currency': 'EGP' } },
    );
    const au: AuthUser = {
      id: doc._id.toString(),
      email,
      role: extra.role ?? Role.USER,
      providerType: extra.providerType,
      providerId: extra.providerId,
    };
    this.ids[seedId] = au.id;
    this.who[seedId] = au;
    this.accounts.push({ seedId, role: au.role, email, password, note });
    return au;
  }

  private async seedAccounts() {
    const adminEmail = this.config.get<string>('ADMIN_EMAIL');
    const adminPassword = this.config.get<string>('ADMIN_PASSWORD');
    if (!adminEmail || !adminPassword) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env');
    await this.account('A1', adminEmail.toLowerCase(), 'Platform', 'Admin', 'Seeded admin (no admin sign-up exists)', {
      role: Role.ADMIN,
      password: adminPassword,
    });

    await this.account('U1', `u1.traveler@${DOMAIN}`, 'Laila', 'Hassan', 'Main traveler; owns I1-I5, P1, P2, FB1, FB2, FB6, HB1, HB2, HB6');
    await this.account('U2', `u2.traveler@${DOMAIN}`, 'Karim', 'Mostafa', 'Second traveler; owns P3, I3c, I7, FB3, FB5, FB7, HB4, HB5');
    await this.account('U3', `u3.suspended@${DOMAIN}`, 'Salma', 'Fathy', 'Suspended traveler');
    await this.account('U4', `u4.locked@${DOMAIN}`, 'Omar', 'Nabil', 'Locked (5 failed logins) - run eval:prep right before the slot');
    await this.account('U5', `u5.disposable@${DOMAIN}`, 'Hana', 'Adel', 'Disposable: no upcoming bookings; owns P15, I6, a comment on P2, a review');
    await this.account('U6', `u6.suspend@${DOMAIN}`, 'Youssef', 'Samir', 'For suspension: FB4 + a published post');
    await this.account('U7', `u7.reset@${DOMAIN}`, 'Mariam', 'Tarek', 'For the admin password reset; known password');
    // Extra travelers: the 11 reviews on H1 (RV1) and the 11 "Luxor" posts (P4-P14) need different users
    const extra = ['Nour Ali', 'Ahmed Fawzy', 'Dina Samy', 'Tamer Wael', 'Rana Magdy', 'Sherif Kamal', 'Mona Reda'];
    for (const [i, name] of extra.entries()) {
      const [f, l] = name.split(' ');
      await this.account(`X${i + 1}`, `x${i + 1}.traveler@${DOMAIN}`, f, l, 'Extra traveler (reviews, posts, likes)');
    }
    log(`${this.accounts.length} accounts so far`);
  }

  // ---------------------------------------------------------------------------------------------
  // Airlines and flights
  // ---------------------------------------------------------------------------------------------

  private get admin(): AuthUser {
    return this.who.A1;
  }

  private async seedAirlinesAndFlights() {
    const tiers = { rules: [
      { daysBeforeDeparture: 7, refundPercent: 100 },
      { daysBeforeDeparture: 3, refundPercent: 50 },
      { daysBeforeDeparture: 1, refundPercent: 20 },
      { daysBeforeDeparture: 0, refundPercent: 0 },
    ] };
    const make = async (seedId: string, name: string, iataCode: string, seed: number) => {
      const a = await this.airlines.create(this.admin, {
        name,
        iataCode,
        country: 'EG',
        description: `${name} is a synthetic airline used for the evaluation.`,
        contactEmail: `ops@${iataCode.toLowerCase()}.${DOMAIN}`,
        baggagePolicy: { extraBagPrice: 200, maxExtraBags: 2 },
        cancellationPolicy: tiers,
      } as never);
      this.ids[seedId] = a.id;
      await this.airlines.uploadLogo(this.admin, a.id, image(`${iataCode}-logo`, seed, 240, 240) as never);
      return a.id;
    };
    const al1 = await make('AL1', 'Nile Sky Airways', 'N5', 0);
    const al2 = await make('AL2', 'Desert Wings', 'D7', 1);
    const al4 = await make('AL4', 'Oasis Air', 'O4', 2);

    const mod = async (seedId: string, email: string, first: string, last: string, airline: string, label: string) =>
      this.account(seedId, email, first, last, `Airline moderator for ${label} only`, {
        role: Role.AIRLINE_MODERATOR,
        providerType: ProviderType.AIRLINE,
        providerId: airline,
      });
    const m1 = await mod('M1', `m1.airline@${DOMAIN}`, 'Adel', 'Shawky', al1, 'AL1 (Nile Sky Airways)');
    const m2 = await mod('M2', `m2.airline@${DOMAIN}`, 'Hoda', 'Saleh', al2, 'AL2 (Desert Wings)');
    const m5 = await mod('M5', `m5.airline@${DOMAIN}`, 'Ramy', 'Gaber', al4, 'AL4 (Oasis Air) - for suspension');

    const cabins = (eco: number, ecoSeats: number, bus?: number, busSeats = 12) => [
      { cabinClass: CabinClass.ECONOMY, totalSeats: ecoSeats, price: eco, freeBags: 1, maxBagWeightKg: 23 },
      ...(bus ? [{ cabinClass: CabinClass.BUSINESS, totalSeats: busSeats, price: bus, freeBags: 2, maxBagWeightKg: 32 }] : []),
    ];
    const flight = async (seedId: string, by: AuthUser, flightNumber: string, origin: string, destination: string,
      dep: string, arr: string, cab: ReturnType<typeof cabins>) => {
      const f = await this.flights.create(by, { flightNumber, origin, destination, departureLocal: dep, arrivalLocal: arr, cabins: cab } as never);
      this.ids[seedId] = f.id;
      return f.id;
    };

    await flight('F1', m1, 'N5101', 'CAI', 'LXR', this.at(5, '09:00'), this.at(5, '10:05'), cabins(1000, 60, 2000));
    await flight('F2', m1, 'N5102', 'LXR', 'CAI', this.at(9, '18:00'), this.at(9, '19:05'), cabins(1000, 60, 2000));
    await flight('F3', m1, 'N5201', 'CAI', 'DXB', this.at(6, '10:00'), this.at(6, '15:00'), cabins(1500, 1));
    await flight('F4', m1, 'N5301', 'CAI', 'FRA', this.at(5, '08:00'), this.at(5, '11:15'), cabins(1000, 40, 2500));
    await flight('F5', m1, 'N5401', 'CAI', 'LHR', this.at(12, '09:00'), this.at(12, '12:00'), cabins(1200, 40, 3000));
    // F6 is created in the future, booked and paid, then moved into the past (status Departed)
    await flight('F6', m1, 'N5501', 'CAI', 'CDG', this.at(3, '07:00'), this.at(3, '10:40'), cabins(1100, 40));
    await flight('F7', m1, 'N5601', 'CAI', 'HND', this.at(10, '22:00'), this.at(11, '18:00'), cabins(4000, 40, 9000));
    await flight('F8', m2, 'D7101', 'CAI', 'DXB', this.at(7, '13:00'), this.at(7, '18:00'), cabins(1300, 40));
    await flight('F9', m5, 'O4101', 'CAI', 'RUH', this.at(8, '12:00'), this.at(8, '15:30'), cabins(1400, 40));
    await flight('F10', m2, 'D7201', 'DXB', 'CAI', this.at(5, '08:00'), this.at(5, '09:30'), cabins(1300, 40));
    await flight('F11', m2, 'D7202', 'CAI', 'DXB', this.at(8, '20:00'), this.at(9, '01:00'), cabins(1300, 40));
    log('AL1, AL2, AL4 with M1, M2, M5; flights F1-F11');
  }

  // ---------------------------------------------------------------------------------------------
  // Hotels and rooms
  // ---------------------------------------------------------------------------------------------

  private async seedHotels() {
    const tiers = [
      { daysBeforeCheckIn: 7, refundPercent: 100 },
      { daysBeforeCheckIn: 3, refundPercent: 50 },
      { daysBeforeCheckIn: 1, refundPercent: 20 },
      { daysBeforeCheckIn: 0, refundPercent: 0 },
    ];
    const hotel = async (seedId: string, name: string, city: string, stars: number, photos: number, seed: number) => {
      const h = await this.hotels.create(this.admin, {
        name,
        address: city === 'luxor' ? 'Corniche El Nile, Luxor' : '12 Nile Corniche, Garden City, Cairo',
        city,
        starRating: stars,
        description: `${name} is a synthetic hotel used for the evaluation.`,
        amenities: ['Free Wi-Fi', 'Pool', 'Breakfast', 'Airport shuttle', 'Gym'],
        policies: { checkInTime: '14:00', checkOutTime: '12:00', cancellationTiers: tiers },
      } as never);
      this.ids[seedId] = h.id;
      if (photos) {
        await this.hotels.addPhotos(this.admin, h.id,
          Array.from({ length: photos }, (_, i) => image(`${seedId}-photo-${i + 1}`, seed + i)) as never);
      }
      return h.id;
    };
    const h1 = await hotel('H1', 'Nile Garden Hotel', 'cairo', 5, 3, 0);
    const h2 = await hotel('H2', 'Zamalek View Inn', 'cairo', 3, 1, 3);
    const h4 = await hotel('H4', 'Luxor Riverside Lodge', 'luxor', 4, 1, 5);

    const mod = (seedId: string, email: string, first: string, last: string, h: string, label: string) =>
      this.account(seedId, email, first, last, `Hotel moderator for ${label} only`, {
        role: Role.HOTEL_MODERATOR,
        providerType: ProviderType.HOTEL,
        providerId: h,
      });
    await mod('M3', `m3.hotel@${DOMAIN}`, 'Ayman', 'Fouad', h1, 'H1 (Nile Garden Hotel)');
    await mod('M4', `m4.hotel@${DOMAIN}`, 'Reem', 'Ezzat', h2, 'H2 (Zamalek View Inn)');

    const room = async (seedId: string, hotelId: string, roomNumber: string, price: number, type = RoomType.DOUBLE) => {
      const r = await this.rooms.create(this.admin, hotelId, {
        roomNumber, type, beds: 1, maxOccupancy: 2, pricePerNight: price,
        description: `Room ${roomNumber}`, amenities: ['Air conditioning', 'TV'],
      } as never);
      this.ids[seedId] = r.id;
      // Bookable D+1 to D+30 (the "to" date is the morning after the last night)
      await this.rooms.addRange(this.admin, hotelId, r.id, { from: this.day(1), to: this.day(31) });
      return r.id;
    };
    await room('R1', h1, '101', 1000);
    await room('R2', h1, '102', 1500);
    await room('R3', h1, '103', 1200);
    await room('R4', h1, '104', 1100);
    const r5 = await room('R5', h1, '105', 1000);
    await room('R6', h1, '106', 2000, RoomType.SUITE);
    await room('R7', h1, '107', 2000, RoomType.SUITE);
    await room('R8', h1, '108', 900);
    await this.rooms.createBlock(this.admin, h1, r5, { from: this.day(5), to: this.day(9), reason: 'Maintenance' });

    await room('H2R1', h2, '201', 800);
    await room('H2R2', h2, '202', 800);
    await room('H4R1', h4, '301', 1300);
    await room('H4R2', h4, '302', 1300);
    log('H1 (R1-R8, R5 blocked D+5..D+8), H2 (2 rooms, 800), H4 Luxor (2 rooms); M3, M4');
  }

  // ---------------------------------------------------------------------------------------------
  // Paying with a real Stripe test PaymentIntent
  // ---------------------------------------------------------------------------------------------

  /**
   * Accepts the policies, pays with the Stripe test card pm_card_visa (a real PaymentIntent), then
   * runs the same handler as the payment_intent.succeeded webhook so the booking is Confirmed now.
   * (When the real webhook arrives later it finds the booking already confirmed and does nothing.)
   */
  private async pay(user: AuthUser, type: BookingType, bookingId: string): Promise<string> {
    await this.policies.accept(user, type, bookingId);
    const res = await this.payments.create(user, { bookingType: type, bookingId, testPaymentMethod: 'pm_card_visa' } as never);
    if (res.status !== 'succeeded') throw new Error(`Stripe test payment for ${type} ${bookingId} is ${res.status}`);
    const intent = await this.stripe.stripe.paymentIntents.retrieve(res.stripePaymentId);
    await (this.payments as unknown as { onSucceeded(i: unknown): Promise<void> }).onSucceeded(intent);
    return res.stripePaymentId;
  }

  /** Starts a payment that is never paid (for expired holds): the PaymentIntent is later cancelled */
  private async startUnpaid(user: AuthUser, type: BookingType, bookingId: string) {
    await this.policies.accept(user, type, bookingId);
    await this.payments.create(user, { bookingType: type, bookingId } as never);
  }

  // ---------------------------------------------------------------------------------------------
  // Flight bookings
  // ---------------------------------------------------------------------------------------------

  private passenger(user: AuthUser, i = 0) {
    const [first, last] = [user.email.split('.')[0], 'Traveler'];
    return {
      firstName: first.charAt(0).toUpperCase() + first.slice(1),
      lastName: last,
      dateOfBirth: '1995-05-17',
      passportNumber: `A${(user.id.slice(-6) + i).toUpperCase()}`,
      extraBags: 0,
    };
  }

  /** Hold + passenger details. Returns the booking id (status Pending). */
  private async holdFlight(user: AuthUser, flightKey: string, adults = 1) {
    const hold = await this.flightBookings.hold(user, {
      outbound: { flightId: this.ids[flightKey], cabinClass: CabinClass.ECONOMY },
      adults,
    } as never);
    await this.flightBookings.addPassengerDetails(user, {
      holdId: hold.id,
      passengers: Array.from({ length: adults }, (_, i) => this.passenger(user, i)),
    } as never);
    return hold.id as string;
  }

  private async bookFlight(seedId: string, user: AuthUser, flightKey: string) {
    const id = await this.holdFlight(user, flightKey);
    await this.pay(user, BookingType.FLIGHT, id);
    this.ids[seedId] = id;
    return id;
  }

  private async seedFlightBookings() {
    const { U1, U2, U6 } = this.who;
    await this.bookFlight('FB1', U1, 'F4');
    await this.bookFlight('FB3', U2, 'F4');
    await this.bookFlight('FB5', U2, 'F5');
    await this.bookFlight('FB4', U6, 'F9');
    const fb6 = await this.bookFlight('FB6', U1, 'F6');

    // FB2: U1 cancelled booking (history) with a real Stripe refund (STR: "an earlier refund")
    const fb2 = await this.bookFlight('FB2', U1, 'F1');
    await this.flightBookings.cancel(U1, fb2, { reason: 'Plans changed' } as never);
    await this.refunds.refundBooking(BookingType.FLIGHT, fb2);

    // FB7: U2 hold older than 10 minutes on the last-seat flight F3 -> Expired, seat released, PaymentIntent cancelled
    const fb7 = await this.holdFlight(U2, 'F3');
    await this.startUnpaid(U2, BookingType.FLIGHT, fb7);
    await this.expireFlightHold(fb7);
    this.ids.FB7 = fb7;

    // Schedule change on F4 (FB1 + FB3): notifies U1 (NOT1) and U2
    await this.flights.update(this.who.M1, this.ids.F4, { departureLocal: this.at(5, '08:30'), arrivalLocal: this.at(5, '11:45') } as never);

    // Give the real webhooks a moment (Stripe also sends them to the deployed backend), then move F6 into the past
    await sleep(4000);
    await this.moveFlightToPast('F6', fb6, -5);
    log('FB1, FB3 on F4; FB4 on F9; FB5 on F5; FB6 past on departed F6; FB2 cancelled + refunded; FB7 expired on F3');
  }

  private async expireFlightHold(bookingId: string) {
    const past = new Date(Date.now() - 11 * MIN_MS);
    const _id = new Types.ObjectId(bookingId);
    await this.conn.collection('flightbookings').updateOne({ _id }, { $set: { holdExpiresAt: past, createdAt: new Date(Date.now() - 12 * MIN_MS) } });
    await this.conn.collection('payments').updateMany({ booking: _id }, { $set: { holdExpiresAt: past } });
    await this.flightBookings.expireOverdue({ _id } as never);
    await this.payments.cancelExpiredAttempts();
  }

  /** Moves a flight and its paid booking `days` days earlier: the flight becomes Departed, the booking Completed (Past) */
  private async moveFlightToPast(flightKey: string, bookingId: string, days: number) {
    const shift = days * DAY_MS;
    const fid = new Types.ObjectId(this.ids[flightKey]);
    const f = await this.conn.collection('flights').findOne({ _id: fid });
    if (!f) throw new Error(`Flight ${flightKey} not found`);
    const dep = new Date((f.departureTime as Date).getTime() + shift);
    const arr = new Date((f.arrivalTime as Date).getTime() + shift);
    await this.conn.collection('flights').updateOne({ _id: fid }, { $set: { departureTime: dep, arrivalTime: arr, status: 'departed', departedAt: dep } });
    const b = await this.conn.collection('flightbookings').findOne({ _id: new Types.ObjectId(bookingId) });
    if (!b) throw new Error(`Booking for ${flightKey} not found`);
    const legs = (b.legs as Record<string, unknown>[]).map((l) => ({
      ...l,
      departureTime: new Date((l.departureTime as Date).getTime() + shift),
      ...(l.arrivalTime instanceof Date && { arrivalTime: new Date((l.arrivalTime as Date).getTime() + shift) }),
    }));
    await this.conn.collection('flightbookings').updateOne(
      { _id: b._id },
      { $set: { legs, status: 'completed', completedAt: arr, createdAt: new Date(dep.getTime() - 20 * DAY_MS) } },
    );
  }

  // ---------------------------------------------------------------------------------------------
  // Hotel reservations and reviews
  // ---------------------------------------------------------------------------------------------

  private async holdHotel(user: AuthUser, hotelKey: string, roomKey: string, from: number, to: number) {
    const b = await this.hotelBookings.create(user, {
      hotelId: this.ids[hotelKey],
      checkIn: this.day(from),
      checkOut: this.day(to),
      rooms: [{ roomId: this.ids[roomKey], adults: 2 }],
    } as never);
    return b.id as string;
  }

  private async bookHotel(seedId: string, user: AuthUser, roomKey: string, from: number, to: number, hotelKey = 'H1') {
    const id = await this.holdHotel(user, hotelKey, roomKey, from, to);
    await this.pay(user, BookingType.HOTEL, id);
    this.ids[seedId] = id;
    return id;
  }

  /** Moves a paid reservation (and its room nights) `days` days earlier and marks it Completed */
  private async moveStayToPast(bookingId: string, days: number) {
    const shift = days * DAY_MS;
    const _id = new Types.ObjectId(bookingId);
    const b = await this.conn.collection('hotelbookings').findOne({ _id });
    if (!b) throw new Error('Reservation not found');
    const iso = (s: string) => new Date(Date.parse(`${s}T00:00:00Z`) + shift).toISOString().slice(0, 10);
    const checkOut = new Date((b.checkOut as Date).getTime() + shift);
    await this.conn.collection('hotelbookings').updateOne({ _id }, { $set: {
      checkIn: new Date((b.checkIn as Date).getTime() + shift),
      checkOut,
      checkInDate: iso(b.checkInDate as string),
      checkOutDate: iso(b.checkOutDate as string),
      status: 'completed',
      completedAt: checkOut,
      createdAt: new Date(checkOut.getTime() - 30 * DAY_MS),
    } });
    const nights = await this.conn.collection('roomnights').find({ booking: _id }).toArray();
    for (const n of nights) {
      await this.conn.collection('roomnights').updateOne({ _id: n._id }, { $set: { date: iso(n.date as string) } });
    }
  }

  private async seedHotelBookings() {
    const w = this.who;
    await this.bookHotel('HB2', w.U1, 'R1', 20, 22);
    await this.bookHotel('HB4', w.U2, 'R8', 5, 6);
    await this.bookHotel('HB5', w.U2, 'R4', 6, 7);

    // HB6: U1 cancelled reservation (history), refunded on Stripe
    const hb6 = await this.bookHotel('HB6', w.U1, 'R2', 10, 11);
    await this.hotelBookings.cancel(w.U1, hb6, { reason: 'Plans changed' } as never);
    await this.refunds.refundBooking(BookingType.HOTEL, hb6);

    // HB3: expired hold (U2), rooms released, PaymentIntent cancelled
    const hb3 = await this.holdHotel(w.U2, 'H1', 'R3', 12, 13);
    await this.startUnpaid(w.U2, BookingType.HOTEL, hb3);
    const past = new Date(Date.now() - 11 * MIN_MS);
    const _id = new Types.ObjectId(hb3);
    await this.conn.collection('hotelbookings').updateOne({ _id }, { $set: { holdExpiresAt: past, createdAt: new Date(Date.now() - 12 * MIN_MS) } });
    await this.conn.collection('payments').updateMany({ booking: _id }, { $set: { holdExpiresAt: past } });
    await this.hotelBookings.expireOverdue({ _id } as never);
    await this.payments.cancelExpiredAttempts();
    this.ids.HB3 = hb3;

    // HB1: U1 completed stay in R7 (check-out before D), no review yet.
    // Booked on free future nights, paid, then moved into the past.
    const hb1 = await this.bookHotel('HB1', w.U1, 'R7', 24, 26);
    // RV1: 11 completed stays on H1 by different users (incl. U5), each with a review
    const reviewers = ['U5', 'U2', 'U6', 'U7', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7'];
    const stays: { key: string; id: string; shift: number }[] = [];
    for (const [i, key] of reviewers.entries()) {
      const roomKey = i < 6 ? 'R2' : 'R3';
      const n = 23 + (i % 6); // one night each, D+23 .. D+28
      const id = await this.bookHotel(`RV1-stay-${key}`, w[key], roomKey, n, n + 1);
      stays.push({ key, id, shift: -(n + 10 + i * 4) }); // lands between D-10 and D-90, all different dates
    }
    await sleep(4000); // let the real webhooks land before the stays change status
    await this.moveStayToPast(hb1, -30); // D-6 .. D-4
    const comments = [
      'Lovely Nile view and very friendly staff.', 'Clean rooms, great breakfast.', 'Good location, a bit noisy at night.',
      'Perfect for a short city break.', 'The pool was wonderful.', 'Average stay, the room was small.',
      'Excellent service at the front desk.', 'Would stay again.', 'Comfortable beds and quiet rooms.',
      'Airport shuttle was very convenient.', 'Great value for the price.',
    ];
    const ratings = [5, 4, 3, 5, 4, 2, 5, 4, 4, 5, 3];
    for (const [i, s] of stays.entries()) {
      await this.moveStayToPast(s.id, s.shift);
      const r = await this.reviews.create(w[s.key], s.id, { rating: ratings[i], comment: comments[i] } as never);
      this.ids[`RV1-${s.key}`] = r.id;
    }
    this.ids.RV1_U5 = this.ids['RV1-U5'];
    log('HB2, HB4, HB5 confirmed; HB6 cancelled + refunded; HB3 expired; HB1 completed (no review); 11 reviews on H1');
  }

  // ---------------------------------------------------------------------------------------------
  // Itineraries
  // ---------------------------------------------------------------------------------------------

  private async itinerary(seedId: string, user: AuthUser, title: string, start: number, cities: string[],
    notes: (i: number) => string = (i) => `Day ${i + 1} plan`) {
    const it = await this.itineraries.create(user, { title, countries: ['EG'], startDate: this.day(start) });
    for (const [i, city] of cities.entries()) {
      await this.itineraries.addDay(user, it.id, { city, notes: notes(i) } as never);
    }
    this.ids[seedId] = it.id;
    return it.id as string;
  }

  private async dayIds(itineraryId: string): Promise<string[]> {
    const doc = await this.conn.collection('itineraries').findOne({ _id: new Types.ObjectId(itineraryId) });
    return ((doc?.days ?? []) as { _id: Types.ObjectId }[]).map((d) => d._id.toString());
  }

  private async activityIds(itineraryId: string): Promise<string[]> {
    const doc = await this.conn.collection('itineraries').findOne({ _id: new Types.ObjectId(itineraryId) });
    return ((doc?.days ?? []) as { activities: { _id: Types.ObjectId }[] }[]).flatMap((d) => d.activities.map((a) => a._id.toString()));
  }

  private async makePublic(user: AuthUser, id: string) {
    await this.itineraries.update(user, id, { visibility: Visibility.PUBLIC } as never);
  }

  private async seedItineraries() {
    const { U1, U2, U5 } = this.who;

    // I1: private, Egypt, D+5, 4 days Cairo, Cairo, Luxor, Luxor; notes and an activity every day
    const i1 = await this.itinerary('I1', U1, 'Cairo and Luxor in four days', 5, ['cairo', 'cairo', 'luxor', 'luxor'],
      (i) => ['Arrive in Cairo, check in and walk the Corniche.', 'Pyramids and the Egyptian Museum.', 'Fly to Luxor, Karnak in the afternoon.', 'Valley of the Kings, then fly home.'][i]);
    const acts1 = ['Corniche evening walk', 'Giza Pyramids and Sphinx', 'Karnak Temple', 'Valley of the Kings'];
    for (const [i, dayId] of (await this.dayIds(i1)).entries()) {
      await this.items.addActivity(U1, i1, dayId, { name: acts1[i], time: '10:00' } as never);
    }

    // I2: public, title contains "Nile", 5 days; activities with images, budget and transport entries
    const i2 = await this.itinerary('I2', U1, 'Nile cruise and temples', 6, ['cairo', 'cairo', 'luxor', 'luxor', 'luxor']);
    const d2 = await this.dayIds(i2);
    const acts2 = ['Egyptian Museum', 'Khan el-Khalili bazaar', 'Luxor Temple at night', 'Nile felucca ride', 'Hot-air balloon at sunrise'];
    for (const [i, dayId] of d2.entries()) {
      await this.items.addActivity(U1, i2, dayId, { name: acts2[i], time: '09:30', cost: 300 + i * 100, currency: 'EGP' } as never);
    }
    const a2 = await this.activityIds(i2);
    for (const [i, aid] of a2.slice(0, 3).entries()) {
      await this.items.addImages(U1, aid, [image(`I2-activity-${i + 1}`, i + 1)] as never);
    }
    await this.items.addBudget(U1, i2, d2[0], { category: BudgetCategory.FOOD, amount: 600, currency: 'EGP', note: 'Meals' } as never);
    await this.items.addBudget(U1, i2, d2[0], { category: BudgetCategory.ACCOMMODATION, amount: 3000, currency: 'EGP' } as never);
    await this.items.addTransport(U1, i2, { mode: TransportMode.TRAIN, fromCity: 'cairo', toCity: 'luxor', amount: 900, currency: 'EGP', dayId: d2[2] } as never);
    await this.makePublic(U1, i2);

    // I3: public, exactly 60 days (disposable); I3c: U2's clone of it
    const i3 = await this.itinerary('I3', U1, 'Sixty days around Egypt', 10, Array.from({ length: 60 }, (_, i) => (i < 30 ? 'cairo' : 'luxor')));
    await this.makePublic(U1, i3);
    const clone = await this.itineraryPublic.clone(U2, i3);
    this.ids.I3c = (clone as { id: string }).id;

    // I4: private, everything in EGP: food 500 + accommodation 2,000 + local transport 300 + activity 700 + intercity 1,000 = 4,500
    const i4 = await this.itinerary('I4', U1, 'Budget trip', 14, ['cairo', 'luxor']);
    const d4 = await this.dayIds(i4);
    await this.items.addBudget(U1, i4, d4[0], { category: BudgetCategory.FOOD, amount: 500, currency: 'EGP' } as never);
    await this.items.addBudget(U1, i4, d4[0], { category: BudgetCategory.ACCOMMODATION, amount: 2000, currency: 'EGP' } as never);
    await this.items.addBudget(U1, i4, d4[0], { category: BudgetCategory.IN_CITY_TRANSPORT, amount: 300, currency: 'EGP' } as never);
    await this.items.addActivity(U1, i4, d4[0], { name: 'Pyramids entry ticket', cost: 700, currency: 'EGP' } as never);
    await this.items.addTransport(U1, i4, { mode: TransportMode.TRAIN, fromCity: 'cairo', toCity: 'luxor', amount: 1000, currency: 'EGP', dayId: d4[1] } as never);

    // I5: private, food 1,000 EGP + one activity costing 50 USD
    const i5 = await this.itinerary('I5', U1, 'Mixed currency weekend', 16, ['cairo']);
    const d5 = await this.dayIds(i5);
    await this.items.addBudget(U1, i5, d5[0], { category: BudgetCategory.FOOD, amount: 1000, currency: 'EGP' } as never);
    await this.items.addActivity(U1, i5, d5[0], { name: 'Sound and light show', cost: 50, currency: 'USD' } as never);

    // I6: U5 public (hidden once U5 deactivates); I7: U2 public (reported in REP4)
    const i6 = await this.itinerary('I6', U5, 'Weekend in Cairo', 12, ['cairo', 'cairo']);
    for (const [i, dayId] of (await this.dayIds(i6)).entries()) await this.items.addActivity(U5, i6, dayId, { name: ['Citadel', 'Al-Azhar Park'][i] } as never);
    await this.makePublic(U5, i6);
    const i7 = await this.itinerary('I7', U2, 'Luxor highlights', 15, ['luxor', 'luxor']);
    for (const [i, dayId] of (await this.dayIds(i7)).entries()) await this.items.addActivity(U2, i7, dayId, { name: ['Karnak', 'West Bank'][i] } as never);
    await this.makePublic(U2, i7);
    log('I1-I7 and I3c');
  }

  // ---------------------------------------------------------------------------------------------
  // Blog
  // ---------------------------------------------------------------------------------------------

  private async post(seedId: string, user: AuthUser, title: string, body: string, tags: string[], status = PostStatus.PUBLISHED) {
    const p = await this.blog.createPost(user, { title, body, tags, status } as never);
    this.ids[seedId] = p.id;
    return p.id as string;
  }

  private async seedBlog() {
    const w = this.who;
    const p1 = await this.post('P1', w.U1, 'Draft: packing list for Egypt', 'Still writing this one: what to pack for a week in Egypt.', ['egypt', 'packing'], PostStatus.DRAFT);
    await this.blog.addImages(w.U1, p1, [image('P1-image', 2)] as never);

    const p2 = await this.post('P2', w.U1, 'Sailing the Nile', 'Three days on a felucca between Luxor and Aswan, with temples every morning.', ['egypt', 'nile']);
    await this.blog.addImages(w.U1, p2, [image('P2-image-1', 0), image('P2-image-2', 4)] as never);
    const c1 = await this.blog.addComment(w.U2, p2, { body: 'Great post, the photos are amazing!' } as never);
    this.ids.C1 = c1.id;
    await this.blog.like(w.U2, p2);
    this.ids.L1 = `${w.U2.id} likes ${p2}`;
    const c2 = await this.blog.addComment(w.X1, p2, { body: 'Buy cheap tours at my website!!!' } as never);
    this.ids.C2 = c2.id;
    const cu5 = await this.blog.addComment(w.U5, p2, { body: 'I did the same trip last year, loved it.' } as never);
    this.ids['U5-comment-on-P2'] = cu5.id;

    await this.post('P3', w.U2, 'Street food in Cairo', 'Koshary, ful and taameya: where to eat like a local.', ['cairo', 'food']);
    const c3 = await this.blog.addComment(w.X3, this.ids.P3, { body: 'This place is a scam, avoid it.' } as never);
    this.ids.C3 = c3.id;
    await this.post('P15', w.U5, 'My first trip abroad', 'A short story about my first solo trip.', ['travel']);
    await this.post('P16', w.U6, 'Riyadh in winter', 'Why winter is the best time to visit Riyadh.', ['riyadh']);

    // P4-P14: 11 published "Luxor" posts by different users, distinct likes + comments scores; P13 and P14 tie
    const authors = ['U1', 'U2', 'U5', 'U6', 'U7', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6'];
    const scores = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 1];
    const pool = ['U1', 'U2', 'U5', 'U6', 'U7', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7'];
    for (let i = 0; i < 11; i++) {
      const seedId = `P${i + 4}`;
      const author = w[authors[i]];
      const id = await this.post(seedId, author, `Luxor diary ${i + 1}: ${['temples', 'the West Bank', 'Karnak', 'balloons', 'the souk', 'Nile sunsets', 'museums', 'food', 'hotels', 'day trips', 'the Corniche'][i]}`,
        `Notes from Luxor, part ${i + 1}.`, ['luxor', 'egypt']);
      const likers = pool.filter((k) => k !== authors[i]).slice(0, Math.min(scores[i], 6));
      for (const k of likers) await this.blog.like(w[k], id);
      for (let c = likers.length; c < scores[i]; c++) {
        await this.blog.addComment(w[pool[(i + c) % pool.length]], id, { body: `Comment ${c + 1} on Luxor diary ${i + 1}` } as never);
      }
    }
    // Same score, different dates: P13 older than P14
    const daysAgo = (n: number) => new Date(Date.now() - n * DAY_MS);
    for (let i = 0; i < 11; i++) {
      await this.conn.collection('posts').updateOne({ _id: new Types.ObjectId(this.ids[`P${i + 4}`]) },
        { $set: { publishedAt: daysAgo(30 - i * 2), createdAt: daysAgo(30 - i * 2) } });
    }
    log('P1 draft, P2 (C1, L1, C2), P3 (C3), P4-P14 Luxor set, P15 (U5), P16 (U6)');
  }

  // ---------------------------------------------------------------------------------------------
  // Reports, admin history, suspended account
  // ---------------------------------------------------------------------------------------------

  private async seedAdmin() {
    const w = this.who;
    const report = async (seedId: string, by: AuthUser, targetType: ReportTargetType, targetId: string, reason: ReportReason) => {
      const r = await this.reports.create(by, { targetType, targetId, reason, details: 'Seeded report for the evaluation' } as never);
      this.ids[seedId] = r.id;
    };
    await report('REP1', w.U7, ReportTargetType.POST, this.ids.P5, ReportReason.SPAM);
    await report('REP2', w.X2, ReportTargetType.COMMENT, this.ids.C2, ReportReason.SPAM);
    await report('REP3', w.X6, ReportTargetType.REVIEW, this.ids['RV1-X3'], ReportReason.OFFENSIVE);
    await report('REP4', w.U5, ReportTargetType.ITINERARY, this.ids.I7, ReportReason.FALSE_INFORMATION);

    // U3 suspended by the admin; H2 deactivated and reactivated: real audit-log entries (LOG1)
    await this.adminAccounts.suspend(this.admin, this.ids.U3, 'Seeded: suspended traveler');
    await this.adminProviders.setHotelActive(this.admin, this.ids.H2, false, 'Seeded: temporary closure');
    await this.adminProviders.setHotelActive(this.admin, this.ids.H2, true, 'Seeded: reopened');
    log('REP1-REP4 open; U3 suspended; audit log has the admin actions');
  }

  // =============================================================================================
  // PREP (right before the slot)
  // =============================================================================================

  async prep() {
    const meta = await this.conn.collection('seedmeta').findOne({});
    if (!meta) throw new Error('Run eval:seed first');
    Object.assign(this.ids, meta.ids);
    const users = await this.conn.collection('users').find({ _id: { $in: ['U1', 'U2', 'U4'].map((k) => new Types.ObjectId(this.ids[k])) } }).toArray();
    for (const u of users) {
      const key = Object.keys(this.ids).find((k) => this.ids[k] === u._id.toString())!;
      this.who[key] = { id: u._id.toString(), email: u.email as string, role: u.role as Role };
    }
    console.log('\nRe-applying the time-sensitive rows (do this right before the slot)\n');
    await this.prepTimeSensitive();
    await this.conn.collection('seedmeta').updateOne({ _id: meta._id }, { $set: { ids: this.ids } });
    console.log('\nDone. HOLD-F5 lasts 10 minutes, the U4 lock 15 minutes.\n');
  }

  private async prepTimeSensitive() {
    // HOLD-F5: a fresh Pending Payment hold on F5 (U1). Older seeded holds are expired first.
    const old = this.ids['HOLD-F5'];
    if (old) {
      const _id = new Types.ObjectId(old);
      await this.conn.collection('flightbookings').updateOne({ _id, status: 'pending' }, { $set: { holdExpiresAt: new Date(Date.now() - MIN_MS) } });
      await this.flightBookings.expireOverdue({ _id } as never);
    }
    this.ids['HOLD-F5'] = await this.holdFlight(this.who.U1, 'F5');
    log(`HOLD-F5: pending hold on F5 for U1, expires at ${new Date(Date.now() + 10 * MIN_MS).toLocaleTimeString()}`);

    // U4: 5 failed logins, locked for 15 minutes
    await this.conn.collection('users').updateOne({ _id: new Types.ObjectId(this.ids.U4) },
      { $set: { failedLoginAttempts: 5, lockUntil: new Date(Date.now() + 15 * MIN_MS) } });
    log(`U4: locked until ${new Date(Date.now() + 15 * MIN_MS).toLocaleTimeString()}`);

    // S1: every open U2 session has been idle for 31 minutes (log in as U2 in a browser BEFORE running this)
    const idle = new Date(Date.now() - 31 * MIN_MS);
    const res = await this.conn.collection('sessions').updateMany(
      { user: new Types.ObjectId(this.ids.U2), revokedAt: { $exists: false } },
      { $set: { lastActivityAt: idle } },
    );
    log(`S1: ${res.modifiedCount} U2 session(s) now idle for 31 minutes` +
      (res.modifiedCount ? '' : ' (none open: log in as U2 in a browser, then run eval:prep again)'));
  }

  // =============================================================================================
  // Evaluation sheet
  // =============================================================================================

  private writeSheet() {
    const dir = join(process.cwd(), 'eval-output');
    mkdirSync(dir, { recursive: true });
    const lines: string[] = [];
    lines.push(`# Evaluation data sheet (D = ${this.D})`, '');
    lines.push('Generated by `npm run eval:seed`. Not committed (it is in .gitignore).', '');
    lines.push('## Test accounts', '', '| Seed ID | Role | Email | Password | Notes |', '| --- | --- | --- | --- | --- |');
    for (const a of this.accounts) lines.push(`| ${a.seedId} | ${a.role} | ${a.email} | ${a.seedId === 'A1' ? '(ADMIN_PASSWORD from .env)' : a.password} | ${a.note} |`);
    lines.push('', '## Live-only rows (not seeded)', '');
    lines.push('- NEW-MOD: use an unused email such as `new.moderator@travel.test` and a temporary password such as `TempPass2026`.');
    lines.push('- ACC-S01 live registration: an unused email such as `new.traveler@travel.test` (or a real inbox for the email bonus).');
    lines.push('- AL3 / H3: name "Red Sea Air" (code R8) / "Aswan Palm Hotel" (address Corniche, Aswan) and a logo/photo from eval-files/.');
    lines.push('', '## Values to tell the evaluator', '');
    lines.push(`- EMPTY search: CAI -> JFK on ${this.day(5)} has no flights.`);
    lines.push(`- F7 time zones: N5601 CAI (Africa/Cairo) ${this.at(10, '22:00')} local -> HND (Asia/Tokyo) ${this.at(11, '18:00')} local. Swagger GET /api/flights/${this.ids.F7} shows the UTC values.`);
    lines.push(`- F3 (last seat): N5201 CAI -> DXB on ${this.day(6)}, exactly 1 Economy seat.`);
    lines.push(`- FB3 cancellation on D (5 days before F4) -> AL1 tier 3 days = 50% -> refund 500 EGP. HB4 cancellation -> 50% of 900 = 450 EGP.`);
    lines.push('- FXF: set FXRATES_API_URL=https://invalid.example.test in backend/.env and restart to make the FX call fail (remove it after).');
    lines.push('- Card for live payments: 4242 4242 4242 4242, any future date, any CVC. Declined: 4000 0000 0000 0002.');
    lines.push('', '## Seed IDs -> database ids', '', '| Seed ID | Id |', '| --- | --- |');
    for (const [k, v] of Object.entries(this.ids)) lines.push(`| ${k} | ${v} |`);
    writeFileSync(join(dir, 'EVALUATION_DATA.md'), lines.join('\n'));
    // IMG: big.jpg (> 5 MB) for the upload-limit test. A real JPG padded after its end marker, so it still opens.
    const valid = join(process.cwd(), '..', 'eval-files', 'valid.jpg');
    if (existsSync(valid)) {
      const jpg = readFileSync(valid);
      writeFileSync(join(dir, 'big.jpg'), Buffer.concat([jpg, Buffer.alloc(6 * 1024 * 1024 - jpg.length)]));
      console.log('Upload test file written to backend/eval-output/big.jpg (6 MB); the others are in eval-files/');
    }
    console.log(`\nAccounts and ids written to backend/eval-output/EVALUATION_DATA.md`);
  }
}

main().catch((err) => {
  console.error(`\nSEED FAILED: ${(err as Error).stack ?? err}\n`);
  process.exit(1);
});
