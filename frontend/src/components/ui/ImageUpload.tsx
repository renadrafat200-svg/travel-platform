'use client';

import { useEffect, useId, useState } from 'react';
import { cn } from '@/lib/cn';

export const IMAGE_TYPES = ['image/jpeg', 'image/png'];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Returns an error message, or null if the file is a JPG/PNG up to 5 MB (same rule as the backend) */
export function checkImage(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return 'Only JPG and PNG images are allowed';
  if (file.size > MAX_IMAGE_BYTES) return 'The image must be 5 MB or smaller';
  return null;
}

/**
 * Pick one or more images with a preview. Checks type and size before upload.
 * Send the files with apiClient(path, { method: 'POST', form }) where form.append('file', f).
 */
export function ImageUpload({
  label = 'Images',
  multiple,
  max = 10,
  existing = [],
  onChange,
  error,
}: {
  label?: string;
  multiple?: boolean;
  max?: number;
  /** URLs already saved, shown before the new ones */
  existing?: string[];
  onChange: (files: File[]) => void;
  error?: string;
}) {
  const id = useId();
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  const pick = (list: FileList | null) => {
    if (!list) return;
    const chosen = Array.from(list);
    const bad = chosen.map(checkImage).find(Boolean);
    if (bad) {
      setProblem(bad);
      return;
    }
    const next = (multiple ? [...files, ...chosen] : chosen.slice(0, 1)).slice(0, Math.max(0, max - existing.length));
    setProblem(null);
    setFiles(next);
    onChange(next);
  };
  const remove = (i: number) => {
    const next = files.filter((_, j) => j !== i);
    setFiles(next);
    onChange(next);
  };

  const message = problem ?? error;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      <div className="flex flex-wrap gap-3">
        {existing.map((src) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src} src={src} alt="" className="h-24 w-24 rounded-lg border border-slate-200 object-cover" />
        ))}
        {previews.map((src, i) => (
          <div key={src} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={files[i]?.name ?? ''} className="h-24 w-24 rounded-lg border border-slate-200 object-cover" />
            <button suppressHydrationWarning
              type="button"
              onClick={() => remove(i)}
              aria-label={`Remove ${files[i]?.name ?? 'image'}`}
              className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-slate-800 text-xs text-white"
            >
              ✕
            </button>
          </div>
        ))}
        <label
          htmlFor={id}
          className={cn(
            'flex h-24 w-24 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed text-center text-xs text-slate-500 hover:border-brand-600 hover:text-brand-700',
            message ? 'border-red-400' : 'border-slate-300',
          )}
        >
          <span className="text-xl">+</span>
          JPG/PNG
          <br />
          max 5 MB
        </label>
      </div>
      <input suppressHydrationWarning
        id={id}
        type="file"
        accept="image/jpeg,image/png"
        multiple={multiple}
        className="sr-only"
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = '';
        }}
      />
      {message && <p className="mt-1 text-sm text-red-600">{message}</p>}
    </div>
  );
}
