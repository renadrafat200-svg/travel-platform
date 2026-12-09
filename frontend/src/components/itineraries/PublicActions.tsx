'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FavouriteButton } from '@/components/favourites/FavouriteButton';
import { ReportButton } from '@/components/reports/ReportButton';
import { Button, ButtonLink } from '@/components/ui/Button';
import { FileDownloadButton } from '@/components/ui/FileDownloadButton';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { useUser } from '@/lib/auth/AuthProvider';
import type { Itinerary } from '@/lib/itineraries';

/**
 * The buttons of the public (ISR) itinerary page. They depend on who is looking, so they are a
 * Client Component and the static page stays the same for everyone (ITN-21, GEN-09, bonuses).
 * - Clone: a guest logs in first and comes back with ?clone=1, which finishes the clone.
 * - The owner sees "Manage" instead of Clone and Report.
 */
export function PublicActions({ itineraryId, authorId, title }: { itineraryId: string; authorId: string; title: string }) {
  const { user, loading } = useUser();
  const router = useRouter();
  const toast = useToast();
  const [cloning, setCloning] = useState(false);
  const started = useRef(false);

  const clone = useCallback(async () => {
    setCloning(true);
    try {
      const copy = await apiClient<Itinerary>(`/itineraries/${itineraryId}/clone`, { method: 'POST' });
      toast.success(`“${title}” was copied to your itineraries`);
      router.push(`/account/itineraries/${copy.id}`);
    } catch (err) {
      toast.error(messageOf(err));
      setCloning(false);
    }
  }, [itineraryId, title, toast, router]);

  const startClone = () => {
    if (!user) {
      const next = `/itineraries/${itineraryId}?clone=1`;
      window.location.href = `/login?next=${encodeURIComponent(next)}`;
      return;
    }
    void clone();
  };

  // Back from the login page with ?clone=1: finish what the guest started
  useEffect(() => {
    if (loading || !user || started.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('clone') !== '1') return;
    started.current = true;
    window.history.replaceState(null, '', window.location.pathname);
    if (user.id !== authorId) void clone();
  }, [loading, user, authorId, clone]);

  const isOwner = !!user && user.id === authorId;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {isOwner ? (
        <ButtonLink href={`/account/itineraries/${itineraryId}`} size="sm">Manage my itinerary</ButtonLink>
      ) : (
        <Button size="sm" loading={cloning} disabled={loading} onClick={startClone}>
          Copy to my itineraries
        </Button>
      )}
      <FileDownloadButton path={`/itineraries/${itineraryId}/pdf`}>Download PDF</FileDownloadButton>
      <FavouriteButton type="itinerary" id={itineraryId} />
      {!isOwner && <ReportButton type="itinerary" id={itineraryId} className="ml-1" />}
    </div>
  );
}
