import 'server-only';
import { cache } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { apiServer } from '@/lib/api/server';
import { ApiError, type Profile, type Role, type SessionUser } from '@/lib/api/types';

export interface Session {
  user: SessionUser;
  /** null while a temporary password must be changed (the backend refuses /users/me then) */
  profile: Profile | null;
}

/**
 * The logged-in visitor, or null for a guest. Cached per request, so call it as often as you like
 * in server components. Reading it makes the page dynamic: never call it on ISR / static pages.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  try {
    const user = await apiServer<SessionUser>('/auth/me');
    const profile = user.mustChangePassword ? null : await apiServer<Profile>('/users/me').catch(() => null);
    return { user, profile };
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return null;
    throw err;
  }
});

async function currentPath(): Promise<string> {
  const h = await headers();
  return h.get('x-pathname') ?? '/';
}

/**
 * Use at the top of a protected layout or page:
 *   const { user } = await requireSession(['admin']);
 * Guests go to the session renew step (then login); a wrong role sees the 403 page;
 * a user with a temporary password is sent to /change-password first.
 */
export async function requireSession(roles: Role[] | 'any' = 'any'): Promise<Session> {
  const path = await currentPath();
  const session = await getSession();
  if (!session) redirect(`/api/auth/renew?next=${encodeURIComponent(path)}`);
  if (session.user.mustChangePassword && !path.startsWith('/change-password')) redirect('/change-password');
  if (roles !== 'any' && !roles.includes(session.user.role)) redirect('/403');
  return session;
}

/** "Amy Test" or the email when the profile is not available */
export function displayName(session: Session): string {
  const p = session.profile;
  return p ? `${p.firstName} ${p.lastName}`.trim() : session.user.email;
}
