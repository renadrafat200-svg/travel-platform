'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api/client';
import { ApiError, messageOf } from '@/lib/api/types';
import { useUser } from '@/lib/auth/AuthProvider';
import { cn } from '@/lib/cn';
import { useToast } from '@/components/ui/Toast';
import type { FavouriteType } from './types';

/**
 * ♥ Save / Saved toggle (optional bonus). Place it on a hotel page (Member 4), a public itinerary
 * (Member 7) or a published blog post (Member 5):
 *   <FavouriteButton type="hotel" id={hotel.id} />
 * Guests are sent to /login and come back. Works in server and client pages (it is a client component).
 */
export function FavouriteButton({
  type,
  id,
  compact,
  className,
}: {
  type: FavouriteType;
  id: string;
  /** Icon only (for cards) */
  compact?: boolean;
  className?: string;
}) {
  const { user, loading } = useUser();
  const pathname = usePathname();
  const toast = useToast();
  const [saved, setSaved] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user || user.mustChangePassword) {
      setSaved(user === null ? false : null);
      return;
    }
    let live = true;
    apiClient<{ isFavourite: boolean }>(`/favourites/${type}/${id}`, { noRedirect: true })
      .then((r) => live && setSaved(r.isFavourite))
      .catch(() => live && setSaved(false));
    return () => {
      live = false;
    };
  }, [user, type, id]);

  const toggle = async () => {
    if (!user) {
      window.location.href = `/login?next=${encodeURIComponent(pathname)}`;
      return;
    }
    setBusy(true);
    try {
      if (saved) {
        await apiClient(`/favourites/${type}/${id}`, { method: 'DELETE' });
        setSaved(false);
        toast.info('Removed from your favourites');
      } else {
        await apiClient('/favourites', { method: 'POST', json: { type, id } });
        setSaved(true);
        toast.success('Saved to your favourites');
      }
    } catch (err) {
      // 409 = already saved, 404 on delete = already removed: the state was just stale
      if (err instanceof ApiError && (err.status === 409 || err.status === 404)) setSaved(err.status === 409);
      else toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const label = saved ? 'Saved' : 'Save';
  return (
    <button suppressHydrationWarning
      type="button"
      onClick={toggle}
      disabled={busy || loading || (user !== null && saved === null)}
      aria-pressed={!!saved}
      aria-label={saved ? 'Remove from favourites' : 'Save to favourites'}
      title={saved ? 'Remove from favourites' : 'Save to favourites'}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border text-sm font-medium transition disabled:opacity-60',
        compact ? 'h-9 w-9 justify-center' : 'px-3 py-1.5',
        saved ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
        className,
      )}
    >
      <span aria-hidden className="text-base leading-none">{saved ? '♥' : '♡'}</span>
      {!compact && label}
    </button>
  );
}
