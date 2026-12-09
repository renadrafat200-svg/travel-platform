import { NextResponse, type NextRequest } from 'next/server';
import { BACKEND_URL } from '@/lib/config';

/**
 * GET /api/auth/renew?next=/account/flights
 * The browser sends the refresh_token cookie here (its path is /api/auth). We ask the backend
 * for a new access token, copy its Set-Cookie headers to the browser and go back to `next`.
 * If the session is over, go to /login?next=... instead. This file wins over the /api rewrite.
 */
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('next') ?? '/';
  // Only same-site paths, never an open redirect
  const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
  const cookie = req.headers.get('cookie') ?? '';

  if (cookie.includes('refresh_token=')) {
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: { cookie },
        cache: 'no-store',
      });
      if (res.ok) {
        const out = NextResponse.redirect(new URL(next, req.url));
        for (const c of res.headers.getSetCookie()) out.headers.append('set-cookie', c);
        return out;
      }
    } catch {
      // backend down: fall through to the login page, which shows the error
    }
  }
  const login = new URL('/login', req.url);
  login.searchParams.set('next', next);
  if (cookie.includes('refresh_token=')) login.searchParams.set('expired', '1');
  return NextResponse.redirect(login);
}
