'use client';

import { usePathname } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { refreshBlogPages } from '@/app/blog/actions';
import { ReportButton } from '@/components/reports/ReportButton';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Field';
import { ClientPager, PAGE_SIZE, usePaged } from '@/components/ui/ClientPager';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { useUser } from '@/lib/auth/AuthProvider';
import { BLOG_LIMITS, type Comment } from '@/lib/blog';
import { formatDateTime } from '@/lib/format';

/**
 * BLG-06 / BLG-07: comments under a post. The list comes with the static page;
 * adding, editing and deleting my own comments happens here (Client Component).
 */
export function Comments({ postId, authorId, initial }: { postId: string; authorId: string; initial: Comment[] }) {
  const { user } = useUser();
  const pathname = usePathname();
  const toast = useToast();
  const [comments, setComments] = useState(initial);
  // GEN-05: 10 comments per page (oldest first, BLG-05)
  const { page, setPage, totalPages, pageItems } = usePaged(comments);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      const c = await apiClient<Comment>(`/posts/${postId}/comments`, { method: 'POST', json: { body: body.trim() } });
      setComments((list) => [...list, c]);
      setPage(Math.floor(comments.length / PAGE_SIZE) + 1); // show the page with my new comment
      setBody('');
      void refreshBlogPages(postId, authorId);
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async (id: string) => {
    if (!editText.trim()) return;
    setBusy(true);
    try {
      const c = await apiClient<Comment>(`/comments/${id}`, { method: 'PATCH', json: { body: editText.trim() } });
      setComments((list) => list.map((x) => (x.id === id ? c : x)));
      setEditing(null);
      void refreshBlogPages(postId, authorId);
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiClient(`/comments/${deleting}`, { method: 'DELETE' });
      setComments((list) => list.filter((x) => x.id !== deleting));
      setDeleting(null);
      toast.info('Comment deleted');
      void refreshBlogPages(postId, authorId);
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-8" aria-labelledby="comments-heading">
      <h2 id="comments-heading" className="text-2xl font-bold text-ink-900">
        {comments.length} comment{comments.length === 1 ? '' : 's'}
      </h2>

      {user ? (
        <form onSubmit={add} className="mt-4 space-y-2">
          <label htmlFor="new-comment" className="sr-only">Write a comment</label>
          <Textarea
            id="new-comment"
            rows={3}
            maxLength={BLOG_LIMITS.comment}
            placeholder="Write a comment"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-500">{body.length}/{BLOG_LIMITS.comment}</span>
            <Button type="submit" size="sm" loading={busy && !editing} disabled={!body.trim()}>Post comment</Button>
          </div>
        </form>
      ) : (
        <p className="mt-4 rounded-lg bg-white p-4 text-sm text-ink-700">
          <a href={`/login?next=${encodeURIComponent(pathname)}`} className="font-semibold text-brand-700 hover:underline">Log in</a> to like and comment.
        </p>
      )}

      <ul className="mt-6 space-y-4">
        {pageItems.map((c) => {
          const mine = user?.id === c.author.id;
          return (
            <li key={c.id} className="rounded-xl border border-ink-100 bg-white p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <a href={`/authors/${c.author.id}`} className="font-semibold text-ink-900 hover:underline">{c.author.name}</a>
                <span className="text-xs text-ink-500">
                  {formatDateTime(c.createdAt)}
                  {c.editedAt && ', edited'}
                </span>
              </div>
              {editing === c.id ? (
                <div className="mt-2 space-y-2">
                  <Textarea rows={3} maxLength={BLOG_LIMITS.comment} value={editText} onChange={(e) => setEditText(e.target.value)} aria-label="Edit comment" />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => saveEdit(c.id)} loading={busy}>Save</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <p className="mt-1 whitespace-pre-line text-ink-800">{c.body}</p>
              )}
              <div className="mt-2 flex gap-3">
                {mine && editing !== c.id && (
                  <>
                    <button
                      suppressHydrationWarning
                      type="button"
                      className="text-xs font-medium text-ink-700 hover:text-brand-700"
                      onClick={() => {
                        setEditing(c.id);
                        setEditText(c.body);
                      }}
                    >
                      Edit
                    </button>
                    <button suppressHydrationWarning type="button" className="text-xs font-medium text-ink-700 hover:text-red-700" onClick={() => setDeleting(c.id)}>
                      Delete
                    </button>
                  </>
                )}
                {(mine || user?.role === 'admin') && !mine && (
                  <button suppressHydrationWarning type="button" className="text-xs font-medium text-ink-700 hover:text-red-700" onClick={() => setDeleting(c.id)}>
                    Delete
                  </button>
                )}
                {!mine && <ReportButton type="comment" id={c.id} />}
              </div>
            </li>
          );
        })}
      </ul>
      <ClientPager page={page} totalPages={totalPages} onChange={setPage} />

      <ConfirmDialog
        open={deleting !== null}
        danger
        title="Delete this comment?"
        message="It is removed for good."
        confirmLabel="Delete comment"
        loading={busy}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
