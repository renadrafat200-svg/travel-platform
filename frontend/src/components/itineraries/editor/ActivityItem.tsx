'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ImageUpload } from '@/components/ui/ImageUpload';
import { Money } from '@/components/ui/Money';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { LIMITS, type Activity, type ActivityImage, type Itinerary } from '@/lib/itineraries';
import { ActivityForm } from './ActivityForm';
import { useEditor } from './EditorContext';

/** Puts the new image list of one activity into the itinerary */
function withImages(it: Itinerary, activityId: string, images: ActivityImage[]): Itinerary {
  return {
    ...it,
    days: it.days.map((d) => ({
      ...d,
      activities: d.activities.map((a) => (a.id === activityId ? { ...a, images } : a)),
    })),
  };
}

/** One activity in the editor: view, edit, delete (confirmed), and its images (ITN-10, ITN-12) */
export function ActivityItem({ activity, dayId, city, cityName }: { activity: Activity; dayId: string; city: string; cityName: string }) {
  const { save, confirm, patchLocal, refreshPublic } = useEditor();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  // changing the key empties the ImageUpload after an upload
  const [uploadKey, setUploadKey] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [removingImage, setRemovingImage] = useState<string | null>(null);

  const free = LIMITS.activityImages - activity.images.length;

  const upload = async () => {
    if (files.length === 0) return;
    const form = new FormData();
    for (const f of files) form.append('images', f);
    setUploading(true);
    try {
      const images = await apiClient<ActivityImage[]>(`/activities/${activity.id}/images`, { method: 'POST', form });
      patchLocal((it) => withImages(it, activity.id, images));
      setFiles([]);
      setUploadKey((k) => k + 1);
      toast.success(files.length === 1 ? 'Image added' : 'Images added');
      await refreshPublic();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setUploading(false);
    }
  };

  const removeImage = async (imageId: string) => {
    setRemovingImage(imageId);
    try {
      const images = await apiClient<ActivityImage[]>(`/activities/${activity.id}/images/${imageId}`, { method: 'DELETE' });
      patchLocal((it) => withImages(it, activity.id, images));
      toast.info('Image removed');
      await refreshPublic();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setRemovingImage(null);
    }
  };

  if (editing) {
    return <ActivityForm dayId={dayId} city={city} cityName={cityName} activity={activity} onDone={() => setEditing(false)} />;
  }

  return (
    <div className="rounded-lg border border-ink-100 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-3">
          <span className="w-12 shrink-0 pt-0.5 text-sm font-semibold text-brand-700 tabular-nums">{activity.time ?? '—'}</span>
          <div className="min-w-0">
            <p className="font-medium break-words text-ink-900">{activity.name}</p>
            {activity.cost !== null && activity.currency && <Money amount={activity.cost} currency={activity.currency} className="text-sm text-ink-700" />}
            {activity.description && <p className="mt-0.5 text-sm whitespace-pre-line break-words text-ink-500">{activity.description}</p>}
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit</Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-red-700 hover:bg-red-50"
            onClick={() =>
              confirm({
                title: 'Delete this activity?',
                message: <>“{activity.name}” and its images will be deleted. This cannot be undone.</>,
                confirmLabel: 'Delete activity',
                action: () => save(`/activities/${activity.id}`, { method: 'DELETE' }, 'Activity deleted'),
              })
            }
          >
            Delete
          </Button>
        </div>
      </div>

      <div className="mt-3 space-y-2 sm:pl-15">
        {activity.images.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Images">
            {activity.images.map((img) => (
              <li key={img.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt={activity.name} className="h-20 w-20 rounded-lg border border-ink-100 object-cover" />
                <button
                  type="button"
                  suppressHydrationWarning
                  disabled={removingImage === img.id}
                  onClick={() => void removeImage(img.id)}
                  aria-label="Remove image"
                  className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-ink-900 text-xs text-white disabled:opacity-50"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        {free > 0 ? (
          <div className="space-y-2">
            <ImageUpload key={uploadKey} label={`Add images (up to ${free} more)`} multiple max={free} onChange={setFiles} />
            {files.length > 0 && (
              <Button size="sm" variant="secondary" loading={uploading} onClick={() => void upload()}>
                Upload {files.length} image{files.length === 1 ? '' : 's'}
              </Button>
            )}
          </div>
        ) : (
          <p className="text-xs text-ink-500">This activity has the maximum of {LIMITS.activityImages} images.</p>
        )}
      </div>
    </div>
  );
}
