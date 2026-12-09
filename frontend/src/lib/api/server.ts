import 'server-only';
import { cookies } from 'next/headers';
import { BACKEND_URL } from '@/lib/config';
import { ApiError, errorMessage } from './types';

type Query = Record<string, string | number | boolean | undefined | null>;

export interface ApiServerOptions extends Omit<RequestInit, 'body'> {
  /** Query string values; undefined / null / '' are left out */
  query?: Query;
  /** A JSON body (sent with content-type application/json) */
  json?: unknown;
  /**
   * Send the visitor's login cookies (default true). Set false for public data on ISR / static
   * pages: reading cookies makes a page dynamic.
   */
  auth?: boolean;
}

export function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${path}${path.includes('?') ? '&' : '?'}${qs}` : path;
}

/**
 * Calls the backend from a SERVER component, server action or route handler.
 * `path` starts after /api, e.g. apiServer<Paginated<Post>>('/posts', { query: { page: 2 } }).
 * Forwards the visitor's cookies, never caches (unless you pass `next: { revalidate }` with auth: false),
 * and throws ApiError on any non-2xx answer with the backend's message.
 */
export async function apiServer<T>(path: string, options: ApiServerOptions = {}): Promise<T> {
  const { query, json, auth = true, headers, ...init } = options;
  const h = new Headers(headers);
  if (auth) {
    const store = await cookies();
    const cookieHeader = store
      .getAll()
      .map((c) => `${c.name}=${c.value}`)
      .join('; ');
    if (cookieHeader) h.set('cookie', cookieHeader);
  }
  if (json !== undefined) h.set('content-type', 'application/json');

  const res = await fetch(`${BACKEND_URL}/api${withQuery(path, query)}`, {
    ...init,
    headers: h,
    body: json !== undefined ? JSON.stringify(json) : undefined,
    cache: init.cache ?? (init.next ? undefined : 'no-store'),
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const body = text ? safeJson(text) : undefined;
  if (!res.ok) throw new ApiError(res.status, errorMessage(body), body as never);
  return body as T;
}

/** Same as apiServer, but answers null instead of throwing (e.g. "not logged in" or "not found") */
export async function apiServerOrNull<T>(path: string, options?: ApiServerOptions): Promise<T | null> {
  try {
    return await apiServer<T>(path, options);
  } catch {
    return null;
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
