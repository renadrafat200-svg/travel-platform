'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { refreshItineraryPages } from '@/app/itineraries/actions';
import { Button, ButtonLink } from '@/components/ui/Button';
import { FileDownloadButton } from '@/components/ui/FileDownloadButton';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { cn } from '@/lib/cn';
import type { Itinerary, Visibility } from '@/lib/itineraries';

/**
 * ITN-01, ITN-20: the owner's buttons on /account/itineraries/[id]: public/private switch,
 * edit, PDF and delete (with a confirm dialog). After every change the public ISR page is
 * rebuilt with refreshItineraryPages (revalidatePath), so it never shows stale content.
 */
export function OwnerActions({
  itineraryId,
  ownerId,
  title,
  initialVisibility,
  isHidden,
}: {
  itineraryId: string;
  ownerId: string;
  title: string;
  initialVisibility: Visibility;
  isHidden: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [visibility, setVisibility] = useState<Visibility>(initialVisibility);
  const [switching, setSwitching] = useState(false);
  const [confirmPublic, setConfirmPublic] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const setTo = async (next: Visibility) => {
    setSwitching(true);
    try {
      const updated = await apiClient<Itinerary>(`/itineraries/${itineraryId}`, { method: 'PATCH', json: { visibility: next } });
      setVisibility(updated.visibility);
      await refreshItineraryPages(itineraryId, ownerId);
      toast.success(updated.visibility === 'public' ? 'Your itinerary is public now' : 'Your itinerary is private now');
      setConfirmPublic(false);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setSwitching(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await apiClient(`/itineraries/${itineraryId}`, { method: 'DELETE' });
      await refreshItineraryPages(itineraryId, ownerId);
      toast.success('Itinerary deleted');
      router.push('/account/itineraries');
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
      setDeleting(false);
    }
  };

  const isPublic = visibility === 'public';

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-ink-100 bg-white p-4 shadow-[0_1px_2px_rgb(16_24_56/0.04)] sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="switch"
          suppressHydrationWarning
          aria-checked={isPublic}
          aria-label="Public itinerary"
          disabled={switching}
          onClick={() => (isPublic ? void setTo('private') : setConfirmPublic(true))}
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60',
            isPublic ? 'bg-brand-600' : 'bg-ink-200',
          )}
        >
          <span className={cn('inline-block h-5 w-5 rounded-full bg-white shadow transition-transform', isPublic ? 'translate-x-5' : 'translate-x-0.5')} />
        </button>
        <div className="text-sm">
          <p className="font-semibold text-ink-900">{isPublic ? 'Public' : 'Private'}</p>
          <p className="text-ink-500">
            {isPublic ? (
              isHidden ? (
                'Hidden by an administrator, so nobody else can see it.'
              ) : (
                <>
                  Anyone can find, read and copy it.{' '}
                  <Link href={`/itineraries/${itineraryId}`} className="font-medium text-brand-700 hover:underline">View public page</Link>
                </>
              )
            ) : (
              'Only you can see it.'
            )}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href={`/account/itineraries/${itineraryId}/edit`} size="sm">Edit</ButtonLink>
        <FileDownloadButton path={`/itineraries/${itineraryId}/pdf`}>Download PDF</FileDownloadButton>
        <Button variant="ghost" size="sm" className="text-red-700 hover:bg-red-50" onClick={() => setConfirmDelete(true)}>
          Delete
        </Button>
      </div>

      <ConfirmDialog
        open={confirmPublic}
        title="Make this itinerary public?"
        message="Anyone will be able to find it, read it and copy it. Your attached bookings stay private. You can make it private again at any time."
        confirmLabel="Make public"
        loading={switching}
        onConfirm={() => void setTo('public')}
        onCancel={() => setConfirmPublic(false)}
      />
      <ConfirmDialog
        open={confirmDelete}
        danger
        title="Delete this itinerary?"
        message={
          <>
            “{title}” and all its days, activities, images and budget entries will be deleted. This cannot be undone.
            Copies other travellers already made are not affected.
          </>
        }
        confirmLabel="Delete itinerary"
        loading={deleting}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
