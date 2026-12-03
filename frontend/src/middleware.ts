import { NextResponse, type NextRequest } from 'next/server';
import { ACCESS_COOKIE } from '@/lib/config';
import { isProtected } from '@/lib/auth/roles';

/**
 * Route protection for a nicer experience only: the backend still checks every request.
 * - Passes the current path to server components (header x-pathname) for "?next=" links.
 * - A protected page without the 15-minute access cookie goes through /api/auth/renew, which
 *   uses the refresh cookie (only sent to /api/auth/...) to start a new access token and comes
 *   back, or sends the visitor to /login. Role checks happen in each area's layout.
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-pathname', pathname + search);

  if (isProtected(pathname) && !req.cookies.get(ACCESS_COOKIE)) {
    const url = req.nextUrl.clone();
    url.pathname = '/api/auth/renew';
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  // Everything except API calls, Next.js internals and static files
  matcher: ['/((?!api/|_next/|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)'],
};
