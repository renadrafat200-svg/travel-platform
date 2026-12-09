'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { refreshItineraryPages } from '@/app/itineraries/actions';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { apiClient, type ApiClientOptions } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { Itinerary } from '@/lib/itineraries';

interface ConfirmRequest {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  action: () => Promise<unknown>;
}

interface EditorApi {
  itinerary: Itinerary;
  /** Currency proposed for new amounts (the owner's preferred currency) */
  defaultCurrency: string;
  /**
   * Calls an endpoint that answers with the updated itinerary, shows it, shows a toast and,
   * for a public itinerary, rebuilds the public ISR page. Returns false (and shows the
   * backend's message) when it failed.
   */
  save: (path: string, options: ApiClientOptions, success?: string) => Promise<boolean>;
  /** Replace the itinerary in place (e.g. after an image upload that answers with images only) */
  patchLocal: (update: (current: Itinerary) => Itinerary) => void;
  /** Ask before anything that cannot be undone */
  confirm: (request: ConfirmRequest) => void;
  /** Rebuild the public page if the itinerary is public */
  refreshPublic: () => Promise<void>;
}

const EditorContext = createContext<EditorApi | null>(null);

export function useEditor(): EditorApi {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error('useEditor must be used inside <EditorProvider>');
  return ctx;
}

export function EditorProvider({ initial, children }: { initial: Itinerary; children: ReactNode }) {
  const toast = useToast();
  const [itinerary, setItinerary] = useState(initial);
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const [confirming, setConfirming] = useState(false);

  const refreshFor = useCallback(async (it: Itinerary) => {
    // The public ISR page only shows public itineraries; a private one is already a 404 there
    if (it.visibility !== 'public') return;
    await refreshItineraryPages(it.id, it.owner).catch(() => undefined);
  }, []);

  const save = useCallback<EditorApi['save']>(
    async (path, options, success) => {
      try {
        const updated = await apiClient<Itinerary>(path, options);
        setItinerary(updated);
        if (success) toast.success(success);
        await refreshFor(updated);
        return true;
      } catch (err) {
        toast.error(messageOf(err));
        return false;
      }
    },
    [toast, refreshFor],
  );

  const patchLocal = useCallback((update: (current: Itinerary) => Itinerary) => setItinerary(update), []);

  const refreshPublic = useCallback(() => refreshFor(itinerary), [refreshFor, itinerary]);

  const api = useMemo<EditorApi>(
    () => ({
      itinerary,
      defaultCurrency: itinerary.budget.currency,
      save,
      patchLocal,
      confirm: setRequest,
      refreshPublic,
    }),
    [itinerary, save, patchLocal, refreshPublic],
  );

  return (
    <EditorContext.Provider value={api}>
      {children}
      <ConfirmDialog
        open={request !== null}
        danger
        title={request?.title ?? ''}
        message={request?.message ?? ''}
        confirmLabel={request?.confirmLabel ?? 'Delete'}
        loading={confirming}
        onCancel={() => setRequest(null)}
        onConfirm={async () => {
          if (!request) return;
          setConfirming(true);
          try {
            await request.action();
          } finally {
            setConfirming(false);
            setRequest(null);
          }
        }}
      />
    </EditorContext.Provider>
  );
}
