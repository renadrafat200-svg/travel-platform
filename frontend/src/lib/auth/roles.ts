import type { Role } from '@/lib/api/types';

export const ROLE_LABELS: Record<Role, string> = {
  user: 'Traveller',
  admin: 'Administrator',
  airline_moderator: 'Airline moderator',
  hotel_moderator: 'Hotel moderator',
};

/** Where each role lands after login, and the "home" link in their menu */
export const ROLE_HOME: Record<Role, string> = {
  user: '/account',
  admin: '/admin',
  airline_moderator: '/airline',
  hotel_moderator: '/hotel',
};

export interface NavItem {
  href: string;
  label: string;
}

/** Top navigation for everyone (guests too) */
export const PUBLIC_NAV: NavItem[] = [
  { href: '/flights', label: 'Flights' },
  { href: '/hotels', label: 'Hotels' },
  { href: '/itineraries', label: 'Itineraries' },
  { href: '/blog', label: 'Blog' },
];

/**
 * Side navigation of each area. Each link is owned by the member who builds that page
 * (see "Milestone 2 – Frontend work split"). Add your page here when it is ready.
 */
export const AREA_NAV: Record<'account' | 'airline' | 'hotel' | 'admin', NavItem[]> = {
  account: [
    { href: '/account', label: 'Overview' },
    { href: '/account/flights', label: 'My flights' }, // Member 3
    { href: '/account/hotels', label: 'My hotel stays' }, // Member 4
    { href: '/account/itineraries', label: 'My itineraries' }, // Member 7
    { href: '/account/posts', label: 'My blog posts' }, // Member 5
    { href: '/account/reviews', label: 'My reviews' }, // Member 5
    { href: '/account/favourites', label: 'Favourites' }, // Renad
    { href: '/account/refunds', label: 'Refunds' }, // Member 6
    { href: '/account/notifications', label: 'Notifications' }, // Member 6
    { href: '/account/profile', label: 'Profile' }, // Member 1
  ],
  airline: [
    { href: '/airline', label: 'Dashboard' }, // Member 2
    { href: '/airline/flights/new', label: 'New flight' }, // Member 2
    { href: '/airline/profile', label: 'Airline profile' }, // Member 2
    { href: '/airline/policies', label: 'Policies' }, // Member 2
  ],
  hotel: [
    { href: '/hotel', label: 'Dashboard' }, // Member 4
    { href: '/hotel/reservations', label: 'Reservations' }, // Member 4
    { href: '/hotel/calendar', label: 'Calendar' }, // Member 4
    { href: '/hotel/rooms', label: 'Rooms' }, // Member 4
    { href: '/hotel/reviews', label: 'Reviews' }, // Member 5
    { href: '/hotel/profile', label: 'Hotel profile' }, // Member 4
    { href: '/hotel/policies', label: 'Policies' }, // Member 4
  ],
  admin: [
    { href: '/admin', label: 'Analytics' }, // Member 1
    { href: '/admin/accounts', label: 'Accounts' }, // Member 1
    { href: '/admin/moderators/new', label: 'New moderator' }, // Member 1
    { href: '/admin/providers', label: 'Airlines & hotels' }, // Member 1
    { href: '/admin/bookings', label: 'Bookings' }, // Member 1
    { href: '/admin/reports', label: 'Reports' }, // Member 1
    { href: '/admin/audit-logs', label: 'Audit log' }, // Member 1
  ],
};

/** Path prefixes that need a login, and which roles may open them (middleware + layouts) */
export const PROTECTED: { prefix: string; roles: Role[] | 'any' }[] = [
  { prefix: '/account', roles: 'any' },
  { prefix: '/checkout', roles: 'any' },
  { prefix: '/flights/book', roles: ['user'] },
  { prefix: '/hotels/book', roles: ['user'] },
  { prefix: '/change-password', roles: 'any' },
  { prefix: '/airline', roles: ['airline_moderator'] },
  { prefix: '/hotel/', roles: ['hotel_moderator'] },
  { prefix: '/admin', roles: ['admin'] },
];

export function isProtected(pathname: string): boolean {
  return PROTECTED.some(
    (p) => pathname === p.prefix.replace(/\/$/, '') || pathname.startsWith(p.prefix.endsWith('/') ? p.prefix : `${p.prefix}/`),
  );
}
