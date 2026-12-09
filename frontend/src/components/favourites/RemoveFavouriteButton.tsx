'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { FavouriteType } from './types';

/** "Remove" on the favourites page; reloads the server list afterwards */
export function RemoveFavouriteButton({ type, id }: { type: FavouriteType; id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await apiClient(`/favourites/${type}/${id}`, { method: 'DELETE' });
          toast.info('Removed from your favourites');
          router.refresh();
        } catch (err) {
          toast.error(messageOf(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      Remove
    </Button>
  );
}
