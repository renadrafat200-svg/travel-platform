# Travel Platform – frontend (Milestone 2)

Next.js 15 (App Router) + TypeScript + Tailwind CSS v4. Runs on **http://localhost:3001** and talks to the
NestJS backend on http://localhost:3000.

## Run

```bash
# 1. backend (from the repo root, in another terminal)
cd backend && npm run start:dev

# 2. frontend
cd frontend
cp .env.example .env.local   # then fill NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
npm install
npm run dev                  # http://localhost:3001
```

Before opening a PR: `npm run lint && npm run typecheck && npm run build`.

## How it fits together

| Piece | Where | Use it for |
|---|---|---|
| `/api/*` rewrite | `next.config.ts` | The browser calls `/api/...` on port 3001; Next.js forwards it to `BACKEND_URL`. Same site, so the httpOnly login cookies just work. |
| `apiServer()` | `src/lib/api/server.ts` | Server components / route handlers. Forwards the visitor's cookies. `auth: false` + `next: { revalidate }` for public ISR data. |
| `apiClient()` | `src/lib/api/client.ts` | Client components. Refreshes the session once on 401, then sends to `/login?next=`. Throws `ApiError` with the backend's message. |
| `downloadFile()` | `src/lib/api/client.ts` | PDF e-tickets, itinerary PDF, CSV exports. |
| `getSession()` / `requireSession(roles)` | `src/lib/auth/session.ts` | Server side "who is logged in". The area layouts already call `requireSession`. |
| `useUser()` | `src/lib/auth/AuthProvider.tsx` | Client side `{ user, profile, loading, refresh, logout }`. |
| `middleware.ts` | `src/middleware.ts` | Protected paths without the access cookie go through `/api/auth/renew` (uses the refresh cookie) or to `/login`. |
| Roles and menus | `src/lib/auth/roles.ts` | `AREA_NAV` (side menus), `PROTECTED` prefixes, `ROLE_HOME`. Add your page's link there. |
| UI kit | `src/components/ui` (`import { … } from '@/components/ui'`) | Button, ButtonLink, Field/Input/Select/Textarea/Checkbox, DatePicker, DateRangePicker, Modal, ConfirmDialog, useToast, Spinner, Skeleton, EmptyState, ErrorState, Alert, Pagination, DataTable, StatusBadge, Tabs, LinkTabs, ImageUpload, Money, FileDownloadButton, HoldCountdown, Card, PageHeader |
| Favourites | `src/components/favourites` | `<FavouriteButton type="hotel" id={…} />` for hotels, public itineraries and posts |

## Rendering (PDF section 9)

Every choice below can be checked in the `npm run build` output (○ static, ● ISR with `generateStaticParams`, ƒ dynamic).

| Page | Rendering | Why |
|---|---|---|
| `/` home | Static + ISR (5 min) | Same for everyone, public data only (latest posts and public itineraries) |
| `/terms`, `/privacy`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` | Static; forms are Client Components | Nothing to fetch on the server |
| `/flights`, `/hotels` (search forms) | Static + ISR (1 h) | Only the reference data (airports, cities) changes, rarely |
| `/flights/search`, `/flights/[id]` | Dynamic SSR | Seats and prices change all the time and depend on the query |
| `/airlines/[id]` | ISR (5 min) | Public airline profile, the same for everyone, changes rarely |
| `/hotels/search`, `/hotels/[id]`, `/hotels/[id]/reviews` | Dynamic SSR; room picker is a Client Component | Free rooms depend on the dates; ratings change with every review |
| `/flights/book`, `/flights/book/[id]`, `/hotels/book`, `/checkout/flight/[id]` | Dynamic SSR + Client Components (hold timer, passenger form, policies, Stripe card form) | Private, live 10-minute holds |
| `/checkout/result` | Dynamic SSR, refreshes itself while Stripe is processing | Private, waits for the webhook |
| `/blog`, `/blog/tags/[tag]` | Dynamic SSR | Search and tag filters change with every request |
| `/blog/[id]`, `/authors/[id]` | ISR (5 min) + `revalidatePath` / `revalidateTag` after every change; likes and comments are Client Components | Same for every reader, good for SEO, never stale after an edit |
| `/itineraries` | Dynamic SSR | Search with filters |
| `/itineraries/[id]` | ISR (5 min) + `revalidatePath` when it is made public/private, edited or deleted; clone, PDF, report and favourite are Client Components | Same for every reader, good for SEO |
| `/account/*` (bookings, itineraries and editor, posts and editor, reviews, refunds, notifications, favourites, profile) | Dynamic SSR + Client Components for forms and buttons | Private to the logged-in user |
| `/airline/*`, `/hotel/*`, `/admin/*` | Dynamic SSR (role checked in the layout) | Live dashboards for one role |

Every public page sets its title and description (`metadata` or `generateMetadata`).

Never store tokens in localStorage; login is the backend's httpOnly cookies only.
