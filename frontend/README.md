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

| Page | Rendering |
|---|---|
| `/` home | Static + ISR (5 min), public data only |
| `/terms`, `/privacy` | Static |
| `/account/*`, `/airline/*`, `/hotel/*`, `/admin/*` | Dynamic SSR (layouts check the role) |
| `/account/favourites` | Dynamic SSR, remove button is a Client Component |
| `/hotels` | Static + ISR (1 h), search form is a Client Component |
| `/hotels/search`, `/hotels/[id]` | Dynamic SSR (depend on the search and dates); room picker is a Client Component |
| `/hotels/book` | Dynamic SSR, travellers only; hold and countdown are Client Components |

Never store tokens in localStorage; login is the backend's httpOnly cookies only.
