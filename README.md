# Travel Planning and Booking Platform

Software Project I (Winter 2026), GIU. Backend: NestJS + MongoDB Atlas. Frontend (Milestone 2): Next.js.

## Run the backend

1. `cd backend`
2. `npm install`
3. Create `backend/.env` by copying `.env.example` from the repo root and filling in the real values.
   Get the MongoDB link from the team leader privately. Never commit `.env`.
4. `npm run start:dev`
5. Open:
   - API health check: http://localhost:3000/api/health (should say `"database": "connected"`)
   - Swagger docs: http://localhost:3000/api/docs

## Run the frontend (Milestone 2)

1. Start the backend first (above).
2. `cd frontend`
3. Create `frontend/.env.local` from `frontend/.env.example`:
   - `BACKEND_URL=http://localhost:3000`
   - `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...` (the publishable key only; the secret key stays in `backend/.env`)
4. `npm ci` (not `npm install`), then `npm run dev`
5. Open http://localhost:3001

To pay with a test card locally, also run `stripe listen --forward-to localhost:3000/api/payments/webhook`
and put the `whsec_...` it prints in `backend/.env` as `STRIPE_WEBHOOK_SECRET`. Test card: 4242 4242 4242 4242,
any future date, any CVC (4000 0000 0000 0002 shows a decline).

Before a PR: `npm run lint && npm run typecheck && npm run build` in `frontend`.
The rendering strategy of every page and the reason for it are in `frontend/README.md`.

## Environment variables (`backend/.env`)

Copy `.env.example` from the repo root. Real values are shared privately inside the team; never commit them.

| Variable | Needed for |
| --- | --- |
| `MONGODB_URI`, `PORT`, `JWT_SECRET`, `JWT_EXPIRES_IN` | the app itself (required) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | the admin account created on first start |
| `COOKIE_SECURE` | `false` only if a testing tool drops Secure cookies on http://localhost |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | payments and refunds (Stripe test mode; run `stripe listen --forward-to localhost:3000/api/payments/webhook`) |
| `FXRATES_API_KEY` | itinerary currency conversion (free key from fxratesapi.com; rates are cached once a day) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `APP_URL` | optional bonus emails. Without `SMTP_HOST`, emails are printed in the terminal instead of sent |

## Demo login

The admin account is created automatically on the first start from `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `backend/.env`.
Admins cannot register through the API.

## Login and sessions (how auth works)

- `POST /api/auth/register` needs `acceptTerms: true`. Passwords: at least 8 characters with at least one letter and one digit.
- `POST /api/auth/login` sets two httpOnly cookies: `access_token` (15 minutes) and `refresh_token`.
  In Swagger, just log in once; the cookies are sent automatically.
- `POST /api/auth/refresh` gives a new access token. A session with no authenticated request for **30 minutes** ends.
- `POST /api/auth/logout` clears the cookies and revokes the session on the server.
- Moderators created by an admin, and accounts reset by an admin, get `mustChangePassword: true`.
  Until they call `PATCH /api/auth/change-password`, every other logged-in route answers 403.
- `DELETE /api/users/me` is refused (409) while the user has upcoming confirmed bookings.

## Using auth in your module (read this before writing a controller)

Every route **requires login by default**. You do not need to add any guard yourself.

```ts
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/interfaces/auth-user.interface';
import { Role, ProviderType } from '../common/enums/role.enum';
import { assertOwnerOrAdmin, assertManagesProvider } from '../common/utils/ownership';

@Public()                                   // guests allowed (searches, public posts)
@Get('search') search() {}

@Get('mine')                                // any logged-in user
mine(@CurrentUser() user: AuthUser) { /* user.id, user.role */ }

@Roles(Role.ADMIN)                          // admins only
@Get('all') all() {}

@Roles(Role.HOTEL_MODERATOR, Role.ADMIN)    // moderators of THIS hotel, or admins
@Patch(':id') async update(@Param('id') id: string, @CurrentUser() user: AuthUser) {
  assertManagesProvider(user, ProviderType.HOTEL, id);
}

// After loading a user-owned record (booking, itinerary, post, comment):
assertOwnerOrAdmin(user, booking.user);     // 403 if it is not theirs
```

- Use `import type { AuthUser }` (with the word `type`) in controllers, or the build fails.
- Need user data in your service? Import `UsersModule` and inject `UsersService`.
- Add `@ApiCookieAuth('access_token')` on protected controllers so Swagger shows the lock.
- In Swagger: call `POST /api/auth/login` once; the cookie is sent automatically after that.

## Project structure

```
backend/src/
  main.ts                 global setup: /api prefix, cookies, CORS, validation, error filter, Swagger
  app.module.ts           loads .env, connects to MongoDB, registers feature modules
  app.controller.ts       GET /api/health
  config/env.validation.ts   checks required .env values at startup
  common/filters/all-exceptions.filter.ts   one error shape for every error
  common/dto/pagination-query.dto.ts        page/limit/sortBy/order for list endpoints
  common/enums/role.enum.ts                 Role, AccountStatus, ProviderType
  common/decorators/                        @Public(), @Roles(), @CurrentUser()
  common/guards/                            JwtAuthGuard + RolesGuard (applied to every route)
  common/utils/ownership.ts                 assertOwnerOrAdmin(), assertManagesProvider()
  config/auth.constants.ts                  password rules, lockout limits (check against the Excel sheet)
  auth/                                     register, login, logout, me, change-password
  users/                                    User schema, /api/users/me, admin seeding
  hotels/                                   hotels, policies, rooms, blocked dates, availability, hotel search
  hotel-bookings/                           multi-room bookings with holds, cancellation + refunds, reservations
  admin/  reports/  audit/                  admin accounts, providers, bookings, analytics; reports + moderation; audit log
  reference-data/                           countries, cities, airports, attractions, currencies (seeded from data/)
  airlines/  flights/  flight-bookings/     airlines + policies, flights + search, flight bookings, seats, e-ticket PDF
  reviews/  blog/                           hotel reviews (+ replies), blog posts, comments, likes, images
  notifications/  payments/                 in-app (+ email) notifications; Stripe payments, refunds, policies
  itineraries/  exchange-rates/             itineraries, budgets, PDF export, public search + clone; daily FX rates
  favourites/  mail/                        optional bonuses: favourites, email sending
```

## Who built what

| Member | Area | Main paths |
| --- | --- | --- |
| 1 | Accounts, sessions, admin, reports, audit | `/api/auth`, `/api/users`, `/api/admin`, `/api/reports` |
| 2 | Reference data, airlines, flights, flight search | `/api/airports`, `/api/airlines`, `/api/flights` |
| 3 | Flight bookings, e-ticket, cancellations | `/api/flight-bookings` |
| 4 | Hotels, rooms, availability, hotel search, hotel bookings | `/api/hotels`, `/api/hotel-bookings` |
| 5 | Hotel reviews, travel blog | `/api/reviews`, `/api/posts`, `/api/tags`, `/api/authors` |
| 6 | Notifications, policies, payments, refunds | `/api/notifications`, `/api/bookings/.../policies`, `/api/payments`, `/api/refunds` |
| 7 | Itineraries, budgets, exchange rates | `/api/itineraries`, `/api/activities`, `/api/budgets`, `/api/exchange-rates` |
| Leader | Integration, fixes, optional bonuses | see "Optional bonuses" below |

Milestone 2 (frontend): each member built the pages of their own backend module (Member 1 accounts and admin,
2 flight search and the airline area, 3 flight booking, 4 hotels and the hotel area, 5 reviews and blog,
6 policies, payment, refunds and notifications, 7 itineraries); the leader built the shared base (API helpers,
login handling, layout, UI kit, home page, favourites), the flight checkout page and the final integration.

## Optional bonuses (implemented)

Each bonus has a backend endpoint and a frontend page:

- Email verification and forgotten password by email (ACC-02, ACC-07): `/api/auth/verify-email`, `/api/auth/forgot-password`, `/api/auth/reset-password`. Booking is blocked until the email is confirmed whenever emails can be sent (`REQUIRE_EMAIL_VERIFICATION=false` turns this off, e.g. on a host that cannot send email). Pages: `/verify-email`, `/forgot-password`, `/reset-password`, "Resend" on `/account/profile`
- Email copies of notifications and moderator invitations (GEN-01-B): sent through SMTP (Gmail locally), or through Brevo's HTTPS API when `BREVO_API_KEY` is set (hosts that block SMTP)
- Change flight and seat selection (FLT-27, FLT-28): same airline, route and cabin. Same fare: `PATCH /api/flight-bookings/:id/change-flight`. Cheaper: same call, and the fare difference is refunded to the card through Stripe. More expensive: `POST /api/payments/flight-change` holds the seats for 10 minutes and returns a Stripe clientSecret; the change is applied only when the webhook confirms the payment of the difference (otherwise the seats are released, and a late payment is refunded); `DELETE /api/flight-bookings/:id/pending-change` gives it up. A later cancellation refunds from the original payment and the difference payments, never more than was paid. Seats: `/api/flight-bookings/:id/seats`, `/api/flight-bookings/:id/seat`. Pages: "Change flight" on `/account/flights/[id]` (with the card form for a higher fare), `/account/flights/[id]/seats`
- Hotel replies to reviews (HTL-26): `/api/reviews/:id/reply`. Page: `/hotel/reviews`
- Attach confirmed bookings to an itinerary and export it as PDF (ITN-27, ITN-28): `/api/itineraries/:id/bookings`, `/api/itineraries/:id/pdf`. Page: `/account/itineraries/[id]` ("My bookings on this trip", "Download PDF"), PDF also on `/itineraries/[id]`
- Attach a public itinerary to a blog post (BLG-13): `/api/posts/:id/itinerary`. Page: the post editor in `/account/posts`, shown on `/blog/[id]`
- Admin analytics `/api/admin/analytics` and favourites `/api/favourites`. Pages: `/admin`, `/account/favourites` and the Save button on hotels, public itineraries and posts

## Evaluating in Swagger

1. Open http://localhost:3000/api/docs and call `POST /api/auth/login` (the cookie is then sent automatically).
2. Admin: create airlines, hotels and moderators (`POST /api/admin/moderators`). A new moderator must change their password first.
3. Moderators: add flights/cabins or rooms + bookable ranges, then users can search and book.
4. Book (hold) -> accept policies -> `POST /api/payments` -> pay with a Stripe test card -> the webhook confirms the booking.
5. Race-condition proofs: `node scripts/check-room-race.js` and `node scripts/check-seat-race.js` in `backend`.

## Hotels and hotel booking (Member 4)

Dates: `checkIn` is the first night and `checkOut` is the day you leave, both hotel local dates
(`2026-12-01` -> `2026-12-04` = 3 nights). Date ranges (bookable ranges, blocks) work the same way:
`from` = first night, `to` = first night NOT included. All prices are EGP (`config/platform.constants.ts`).
Rules (10-minute hold, default tiers) are in `hotels/hotel.constants.ts`.

**Moderator setup for a bookable room:** `POST /api/hotels/:id/rooms`, then
`POST /api/hotels/:id/rooms/:roomId/availability` with `{ from, to }`. A room without a bookable range
never shows up in search.

**Using it from your module**

| Who | Call | What it does |
| --- | --- | --- |
| Payments (Member 6) | `hotelBookings.getForPayment(user, id)` | `{ bookingType: 'hotel', bookingId, user, amount, currency: 'EGP', holdExpiresAt }` |
| Payments (Member 6) | `hotelBookings.confirm(id, paymentIntentId)` | Webhook only. Pending -> Confirmed. 409 if the 10-minute hold expired (then refund). Safe to retry. |
| Payments (Member 6) | `hotelBookings.markRefunded(id, refundId, failed?)` | After the Stripe refund: `refundStatus` pending -> refunded (or failed) |
| Payments (Member 6) | `GET /api/hotel-bookings/:id/refund-preview` | Refund on the full total from the hotel's tiers (HTL-21) |
| Reviews (Member 5) | `hotelBookings.getCompletedStay(user, bookingId)` | `{ hotelId }` only for the user's own **completed** reservation; 403 / 400 otherwise |
| Reviews (Member 5) | `hotels.setRating(hotelId, average, count)` | Updates the rating used by search and the details page |
| Reviews (Member 5) | collection `reviews` with fields `hotel`, `rating`, `comment`, `isHidden` | The hotel details page shows the 5 newest visible reviews |
| Admin (Member 1) | `hotels.exists(id)`, `hotels.setActive(id, false / true)` | ACC-13 provider check, ACC-15 deactivate / reactivate |
| Admin (Member 1) | `hotelBookings.listAll({ page, limit, skip, status, hotelId, userId, from, to })` | ACC-17 all hotel reservations |

Import `HotelsModule` / `HotelBookingsModule` to inject `HotelsService` / `HotelBookingsService`.

**Why double booking is impossible (HTL-18):** every taken night of a room (a confirmed reservation,
an unexpired hold or a block) is one `RoomNight` document with a unique index on `(room, date)`.
A reservation is saved together with all its nights in one MongoDB transaction, so if any room is
taken on any night the whole request is rolled back and nothing is held. Prove it on Atlas with
`node scripts/check-room-race.js` (20 parallel requests, exactly 1 succeeds).

## Final evaluation data (seed, reset, prep)

The evaluation Seed List is created by one script that takes the evaluation date **D** (dates are relative to it).
It uses the app's own services, so every confirmed booking is a **real Stripe test payment** (test card `pm_card_visa`),
and all prices are in **EGP**. It **wipes the app data** in the database from `MONGODB_URI` (reference data and cached
FX rates are kept) and recreates every row.

```bash
cd backend
npm run build
npm run eval:seed  -- --date 2026-12-16   # before the evaluation: creates every Seed List row
npm run eval:prep                          # right before the slot: HOLD-F5 (10 min), U4 lock (15 min), S1 idle session
npm run eval:reset -- --date 2026-12-16   # after the evaluation: restores everything (same full re-seed)
```

- Needs `backend/.env` with the team's Atlas `MONGODB_URI`, a Stripe **test** key, `ADMIN_EMAIL` / `ADMIN_PASSWORD`
  (account A1) and `FXRATES_API_KEY` (cached rates, FX1). Emails are switched off while seeding.
- For S1, log in as U2 in a browser first, then run `eval:prep`: that session becomes 31 minutes idle.
- The test accounts (email + password), every seed id and the values to tell the evaluator are written to
  `backend/eval-output/EVALUATION_DATA.md` (not committed).
- The official reference datasets are `backend/data/*.csv` (the official Airports file adds LXR, city "Luxor").

## Git workflow

- `main`: graded, stable code. Only updated by PR from `develop`.
- `develop`: integration branch. Every feature is merged here by PR.
- Feature branches: `feature/<REQ-ID>-<short-name>`, e.g. `feature/ACC-01-user-registration`.
- Commits: `feat(auth): implement registration`, `fix(flights): ...`, `chore(core): ...`.

## Demo accounts

Passwords are not stored in this public repository; the team shares them at the demo.

- **Admin**: the `ADMIN_EMAIL` / `ADMIN_PASSWORD` account from `backend/.env`, created on first start.
- **Airline / hotel moderators**: created by the admin with `POST /api/admin/moderators` (one per airline or hotel).
- **Traveller**: any account made with `POST /api/auth/register`. The team's demo traveller also has a real inbox,
  to show the email bonuses (confirmation link, password reset code, notification emails).
