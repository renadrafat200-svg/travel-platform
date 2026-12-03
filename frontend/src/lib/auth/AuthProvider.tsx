'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, type Profile, type SessionUser } from '@/lib/api/types';

interface AuthState {
  /** undefined while loading, null for a guest */
  user: SessionUser | null | undefined;
  profile: Profile | null;
  loading: boolean;
  /** Reload after login, logout, profile or password change */
  refresh: () => Promise<void>;
  /** POST /api/auth/logout, then go to `to` (default the home page) */
  logout: (to?: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`, { credentials: 'include', cache: 'no-store' });
  if (!res.ok) throw new ApiError(res.status, res.statusText);
  return res.json() as Promise<T>;
}

async function loadMe(): Promise<SessionUser | null> {
  try {
    return await getJson<SessionUser>('/auth/me');
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 401) return null;
  }
  // The 15-minute access token ran out: try the refresh cookie once
  const r = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' }).catch(() => null);
  if (!r?.ok) return null;
  return getJson<SessionUser>('/auth/me').catch(() => null);
}

/**
 * Who is logged in, for CLIENT components (header, buttons that need a login).
 * Pages rendered on the server should use getSession()/requireSession() instead.
 * Already placed in the root layout.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  const [profile, setProfile] = useState<Profile | null>(null);

  const refresh = useCallback(async () => {
    const me = await loadMe();
    setUser(me);
    setProfile(me && !me.mustChangePassword ? await getJson<Profile>('/users/me').catch(() => null) : null);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logout = useCallback(async (to = '/') => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => undefined);
    setUser(null);
    setProfile(null);
    window.location.href = to;
  }, []);

  const value = useMemo<AuthState>(
    () => ({ user, profile, loading: user === undefined, refresh, logout }),
    [user, profile, refresh, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** const { user, profile, loading, logout } = useUser(); */
export function useUser(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useUser must be used inside <AuthProvider>');
  return ctx;
}
