'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { refreshBlogPages } from '@/app/blog/actions';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { ImageUpload } from '@/components/ui/ImageUpload';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { BLOG_LIMITS, type Post } from '@/lib/blog';

type Status = 'draft' | 'published';

/**
 * BLG-03 / BLG-04 (Member 5, Omar): write or edit a post.
 * Title, body, up to 5 tags, up to 5 images (JPG/PNG, 5 MB), save as draft or publish, delete.
 * Bonus BLG-13: attach one of my public itineraries.
 */
export function PostEditor({ post, itineraries }: { post?: Post; itineraries: { id: string; title: string }[] }) {
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState(post?.title ?? '');
  const [body, setBody] = useState(post?.body ?? '');
  const [tags, setTags] = useState<string[]>(post?.tags ?? []);
  const [tagInput, setTagInput] = useState('');
  const [images, setImages] = useState(post?.images ?? []);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [uploadKey, setUploadKey] = useState(0);
  const [itineraryId, setItineraryId] = useState(post?.itinerary?.id ?? '');
  const [busy, setBusy] = useState<Status | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const status: Status = post?.status ?? 'draft';

  const addTag = (raw: string) => {
    const t = raw.trim().replace(/^#+/, '').toLowerCase();
    if (!t) return;
    if (t.length > BLOG_LIMITS.tag) return setError(`Each tag can be at most ${BLOG_LIMITS.tag} characters`);
    if (tags.length >= BLOG_LIMITS.tags) return setError(`A post can have at most ${BLOG_LIMITS.tags} tags`);
    if (!tags.includes(t)) setTags([...tags, t]);
    setTagInput('');
    setError(null);
  };
  const onTagKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagInput);
    } else if (e.key === 'Backspace' && !tagInput && tags.length) {
      setTags(tags.slice(0, -1));
    }
  };

  const save = async (target: Status, e?: FormEvent) => {
    e?.preventDefault();
    if (!title.trim()) return setError('Give your post a title');
    if (!body.trim()) return setError('Write something in the post');
    const pendingTag = tagInput.trim() ? [tagInput.trim().replace(/^#+/, '').toLowerCase()] : [];
    const allTags = [...new Set([...tags, ...pendingTag])].slice(0, BLOG_LIMITS.tags);
    setBusy(target);
    setError(null);
    try {
      const payload = { title: title.trim(), body: body.trim(), tags: allTags, status: target };
      const saved = post
        ? await apiClient<Post>(`/posts/${post.id}`, { method: 'PATCH', json: payload })
        : await apiClient<Post>('/posts', { method: 'POST', json: payload });

      if (newFiles.length) {
        const form = new FormData();
        newFiles.forEach((f) => form.append('images', f));
        await apiClient(`/posts/${saved.id}/images`, { method: 'POST', form });
      }
      if ((post?.itinerary?.id ?? '') !== itineraryId) {
        await apiClient(`/posts/${saved.id}/itinerary`, { method: 'PATCH', json: { itineraryId: itineraryId || null } });
      }
      await refreshBlogPages(saved.id, saved.author.id);
      toast.success(target === 'published' ? 'Post published' : 'Draft saved');
      router.push(target === 'published' ? `/blog/${saved.id}` : '/account/posts');
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
      setBusy(null);
    }
  };

  const removeImage = async (imageId: string) => {
    if (!post) return;
    try {
      await apiClient(`/posts/${post.id}/images/${imageId}`, { method: 'DELETE' });
      setImages((list) => list.filter((i) => i.id !== imageId));
      void refreshBlogPages(post.id, post.author.id);
    } catch (err) {
      toast.error(messageOf(err));
    }
  };

  const remove = async () => {
    if (!post) return;
    setBusy('delete');
    try {
      await apiClient(`/posts/${post.id}`, { method: 'DELETE' });
      await refreshBlogPages(post.id, post.author.id);
      toast.info('Post deleted');
      router.push('/account/posts');
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
      setBusy(null);
      setConfirmDelete(false);
    }
  };

  const freeSlots = BLOG_LIMITS.images - images.length;

  return (
    <form onSubmit={(e) => save(status, e)} className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="space-y-5 rounded-xl border border-ink-100 bg-white p-5 sm:p-6">
        {error && <Alert kind="error">{error}</Alert>}
        <Field label="Title" htmlFor="post-title" required>
          <Input id="post-title" maxLength={BLOG_LIMITS.title} value={title} onChange={(e) => setTitle(e.target.value)} className="text-lg font-semibold" />
        </Field>
        <Field label="Your story" htmlFor="post-body" required hint="Leave an empty line between paragraphs.">
          <Textarea id="post-body" rows={16} maxLength={BLOG_LIMITS.body} value={body} onChange={(e) => setBody(e.target.value)} className="leading-relaxed" />
        </Field>
        <div>
          <p className="mb-1 text-sm font-medium text-ink-700">Images</p>
          {images.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-3">
              {images.map((img) => (
                <div key={img.id} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt="" className="h-24 w-24 rounded-lg border border-ink-100 object-cover" />
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => removeImage(img.id)}
                    aria-label="Remove image"
                    className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-ink-900 text-xs text-white"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
          {freeSlots > 0 ? (
            <ImageUpload key={uploadKey} label="Add images" multiple max={freeSlots} onChange={setNewFiles} />
          ) : (
            <p className="text-sm text-ink-500">A post can have {BLOG_LIMITS.images} images. Remove one to add another.</p>
          )}
          {newFiles.length > 0 && (
            <p className="mt-1 text-xs text-ink-500">
              {newFiles.length} new image{newFiles.length === 1 ? '' : 's'} will be uploaded when you save.{' '}
              <button suppressHydrationWarning type="button" className="underline" onClick={() => { setNewFiles([]); setUploadKey((k) => k + 1); }}>
                Clear
              </button>
            </p>
          )}
        </div>
      </div>

      <aside className="space-y-5">
        <div className="space-y-3 rounded-xl border border-ink-100 bg-white p-5">
          <p className="text-sm text-ink-500">
            Status: <strong className="text-ink-900">{status === 'published' ? 'Published' : 'Draft'}</strong>
          </p>
          <Button type="button" className="w-full" loading={busy === 'published'} disabled={busy !== null} onClick={() => save('published')}>
            {status === 'published' ? 'Save and keep published' : 'Publish'}
          </Button>
          <Button type="button" variant="secondary" className="w-full" loading={busy === 'draft'} disabled={busy !== null} onClick={() => save('draft')}>
            {status === 'published' ? 'Unpublish (back to draft)' : 'Save draft'}
          </Button>
          {post && (
            <Button type="button" variant="ghost" className="w-full text-red-700" disabled={busy !== null} onClick={() => setConfirmDelete(true)}>
              Delete post
            </Button>
          )}
        </div>

        <div className="space-y-3 rounded-xl border border-ink-100 bg-white p-5">
          <Field label="Tags" htmlFor="post-tags" hint={`Press Enter after each tag, up to ${BLOG_LIMITS.tags}`}>
            <Input
              id="post-tags"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={onTagKey}
              onBlur={() => tagInput && addTag(tagInput)}
              placeholder="e.g. egypt"
              disabled={tags.length >= BLOG_LIMITS.tags}
            />
          </Field>
          {tags.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <li key={t} className="flex items-center gap-1 rounded-full bg-brand-50 py-0.5 pr-1 pl-2.5 text-xs font-medium text-brand-700">
                  #{t}
                  <button suppressHydrationWarning type="button" aria-label={`Remove tag ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))} className="rounded-full px-1 hover:bg-brand-100">
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-ink-100 bg-white p-5">
          <Field
            label="Attach an itinerary"
            htmlFor="post-itinerary"
            hint={itineraries.length ? 'Readers can open and copy it.' : 'Make one of your itineraries public to attach it here.'}
          >
            <Select
              id="post-itinerary"
              value={itineraryId}
              onChange={(e) => setItineraryId(e.target.value)}
              placeholder="No itinerary"
              options={itineraries.map((i) => ({ value: i.id, label: i.title }))}
            />
          </Field>
        </div>
      </aside>

      <ConfirmDialog
        open={confirmDelete}
        danger
        title="Delete this post?"
        message="The post, its comments, likes and images are deleted for good."
        confirmLabel="Delete post"
        loading={busy === 'delete'}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </form>
  );
}
