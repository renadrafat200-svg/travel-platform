/** Types shared by every page. They mirror the backend responses (see Swagger at http://localhost:3000/api/docs). */

export type Role = 'user' | 'admin' | 'airline_moderator' | 'hotel_moderator';

/** GET /api/auth/me */
export interface SessionUser {
  id: string;
  email: string;
  role: Role;
  providerType?: 'airline' | 'hotel';
  providerId?: string;
  mustChangePassword?: boolean;
}

/** GET /api/users/me */
export interface Profile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  nationality?: string;
  dateOfBirth?: string;
  preferences: { currency: string; emailNotifications: boolean };
  emailVerified: boolean;
  role: Role;
  status: string;
  mustChangePassword: boolean;
  providerType?: 'airline' | 'hotel';
  providerId?: string;
  createdAt: string;
}

/** Every list endpoint answers in this shape (page size 10 by default) */
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** The backend's error body: { statusCode, error, message, path, timestamp } */
export interface ApiErrorBody {
  statusCode: number;
  error?: string;
  message: string | string[];
}

/** Thrown by apiServer() and apiClient() for every non-2xx answer */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: ApiErrorBody,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Turns a backend error body into one readable sentence (validation errors come as a list) */
export function errorMessage(body: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const msg = (body as ApiErrorBody | undefined)?.message;
  if (Array.isArray(msg)) return msg.join('. ');
  if (typeof msg === 'string' && msg) return msg;
  return fallback;
}

/** Use in catch blocks: `toast.error(messageOf(err))` */
export function messageOf(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Please try again.';
}
