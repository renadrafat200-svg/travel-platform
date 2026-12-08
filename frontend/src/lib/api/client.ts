'use client';

import { ApiError, errorMessage } from './types';

type Query = Record<string, string | number | boolean | undefined | null>;

export interface ApiClientOptions extends Omit<RequestInit, 'body'> {
  query?: Query;
  /** A JSON body */
  json?: unknown;
  /** A multipart body for uploads (images); do not set content-type yourself */
  form?: FormData;
  /** Do not send the user to /login on 401 (e.g. on the login page itself) */
  noRedirect?: boolean;
}

let refreshing: Promise<boolean> | null = null;

/** One refresh at a time, shared by every request that got a 401 meanwhile */
function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      setTimeout(() => (refreshing = null), 0);
    });
  return refreshing;
}

function buildUrl(path: string, query?: Query) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  const qs = params.toString();
  return `/api${path}${qs ? `${path.includes('?') ? '&' : '?'}${qs}` : ''}`;
}

/**
 * Calls the backend from a CLIENT component ('use client').
 * `path` starts after /api, e.g. await apiClient('/posts/123/like', { method: 'POST' }).
 * Sends the login cookies, refreshes the session once on a 401, and if that fails sends the
 * user to /login?next=<this page>. Throws ApiError with the backend's message otherwise.
 */
export async function apiClient<T>(path: string, options: ApiClientOptions = {}): Promise<T> {
  const { query, json, form, noRedirect, headers, ...init } = options;
  const h = new Headers(headers);
  if (json !== undefined) h.set('content-type', 'application/json');
  const request = () =>
    fetch(buildUrl(path, query), {
      ...init,
      headers: h,
      credentials: 'include',
      body: form ?? (json !== undefined ? JSON.stringify(json) : undefined),
    });

  let res = await request();
  if (res.status === 401 && !path.startsWith('/auth/')) {
    if (await refreshSession()) res = await request();
  }
  if (res.status === 401 && !noRedirect && !path.startsWith('/auth/login')) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.href = `/login?next=${next}&expired=1`;
    throw new ApiError(401, 'Your session ended. Please log in again.');
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = text;
  }
  if (!res.ok) {
    // An admin-set temporary password must be changed before anything else
    if (res.status === 403 && /change your (temporary )?password/i.test(errorMessage(body, ''))) {
      window.location.href = '/change-password';
    }
    // No JSON error body: the Next.js proxy could not reach the backend (not started, crashed, wrong BACKEND_URL)
    const fallback =
      res.status >= 500 && typeof body !== 'object'
        ? 'The server is not reachable right now. Please try again in a moment.'
        : undefined;
    throw new ApiError(res.status, errorMessage(body, fallback), body as never);
  }
  return body as T;
}

/**
 * Downloads a file the backend generates (PDF e-ticket, itinerary PDF, CSV) with the login
 * cookies and saves it under `fileName` (or the name the server sends).
 */
export async function downloadFile(path: string, fileName?: string): Promise<void> {
  let res = await fetch(buildUrl(path), { credentials: 'include' });
  if (res.status === 401 && (await refreshSession())) {
    res = await fetch(buildUrl(path), { credentials: 'include' });
  }
  if (!res.ok) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = undefined;
    }
    throw new ApiError(res.status, errorMessage(body, 'The file could not be downloaded.'));
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const name = fileName ?? /filename="?([^"]+)"?/.exec(disposition)?.[1] ?? 'download';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
