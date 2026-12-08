'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ImageUpload } from '@/components/ui/ImageUpload';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';

const MAX_PHOTOS = 5;

/**
 * GEN-08 hotel photos: JPG/PNG, at most 5 MB each and 5 per hotel.
 * Upload = POST /api/hotels/:id/photos (field "photos"), delete = DELETE /api/hotels/:id/photos/:photoId.
 */
export function PhotoManager({ hotelId, photos }: { hotelId: string; photos: { id: string; url: string }[] }) {
  const router = useRouter();
  const toast = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [uploadKey, setUploadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const room = MAX_PHOTOS - photos.length;

  const upload = async () => {
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      files.forEach((f) => form.append('photos', f));
      await apiClient(`/hotels/${hotelId}/photos`, { method: 'POST', form });
      toast.success(files.length === 1 ? 'Photo added' : `${files.length} photos added`);
      setFiles([]);
      setUploadKey((k) => k + 1);
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setDeleting(true);
    try {
      await apiClient(`/hotels/${hotelId}/photos/${removing}`, { method: 'DELETE' });
      toast.success('Photo deleted');
      setRemoving(null);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Card>
      <h2 className="font-semibold text-ink-900">Photos</h2>
      <p className="mb-4 text-sm text-ink-500">
        {photos.length} of {MAX_PHOTOS}. The first photo is shown in search results. JPG or PNG, up to 5 MB each.
      </p>

      {photos.length > 0 && (
        <ul className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {photos.map((p, i) => (
            <li key={p.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={`Photo ${i + 1}`} className="aspect-[4/3] w-full rounded-lg border border-ink-100 object-cover" />
              {i === 0 && <span className="absolute top-2 left-2 rounded bg-ink-900/80 px-1.5 py-0.5 text-xs text-white">Cover</span>}
              <Button size="sm" variant="secondary" className="mt-2 w-full" onClick={() => setRemoving(p.id)}>
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}

      {room > 0 ? (
        <div className="space-y-3">
          <ImageUpload key={uploadKey} label={`Add photos (up to ${room} more)`} multiple max={room} onChange={setFiles} />
          {error && <Alert kind="error">{error}</Alert>}
          <Button onClick={upload} loading={busy} disabled={files.length === 0}>
            Upload {files.length > 0 ? `${files.length} photo${files.length === 1 ? '' : 's'}` : 'photos'}
          </Button>
        </div>
      ) : (
        <Alert kind="info">This hotel has the maximum of {MAX_PHOTOS} photos. Delete one to add another.</Alert>
      )}

      <ConfirmDialog
        open={removing !== null}
        danger
        loading={deleting}
        title="Delete this photo?"
        message="Travellers will no longer see it. This cannot be undone."
        confirmLabel="Delete photo"
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </Card>
  );
}
