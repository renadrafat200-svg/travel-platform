/**
 * Where the NestJS backend runs. Only used on the server (server components, middleware,
 * route handlers). Browser code never calls the backend directly: it calls /api/... on this
 * site and next.config.ts forwards it, so the login cookies are sent automatically.
 */
export const BACKEND_URL = (process.env.BACKEND_URL ?? 'http://localhost:3000').replace(/\/$/, '');

/** Cookie names set by the backend (backend/src/config/auth.constants.ts) */
export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
