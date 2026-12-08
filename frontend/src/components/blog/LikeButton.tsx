'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { refreshBlogPages } from '@/app/blog/actions';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { useUser } from '@/lib/auth/AuthProvider';
import type { Post } from '@/lib/blog';
import { cn } from '@/lib/cn';

/** BLG-05: like / unlike with the count. "Liked by me" is loaded here, so the post page can stay static. */
export function LikeButton({ postId, authorId, initialCount }: { postId: string; authorId: string; initialCount: number }) {
  const { user } = useUser();
  const pathname = usePathname();
  const toast = useToast();
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    apiClient<Post>(`/posts/${postId}`, { noRedirect: true })
      .then((p) => {
        setLiked(p.likedByMe);
        setCount(p.likeCount);
      })
      .catch(() => undefined);
  }, [user, postId]);

  const toggle = async () => {
    if (!user) {
      window.location.href = `/login?next=${encodeURIComponent(pathname)}`;
      return;
    }
    setBusy(true);
    try {
      const r = await apiClient<{ liked: boolean; likeCount: number }>(`/posts/${postId}/like`, { method: liked ? 'DELETE' : 'POST' });
      setLiked(r.liked);
      setCount(r.likeCount);
      void refreshBlogPages(postId, authorId);
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      suppressHydrationWarning
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={liked}
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold transition disabled:opacity-60',
        liked ? 'border-airmail/30 bg-airmail/10 text-airmail' : 'border-ink-200 bg-white text-ink-700 hover:bg-ink-50',
      )}
    >
      <span aria-hidden>{liked ? '♥' : '♡'}</span>
      {liked ? 'Liked' : 'Like'}
      <span className="tabular-nums text-ink-500">{count}</span>
    </button>
  );
}
