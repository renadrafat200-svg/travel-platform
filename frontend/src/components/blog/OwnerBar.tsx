'use client';

import { buttonClasses } from '@/components/ui/Button';
import { useUser } from '@/lib/auth/AuthProvider';

/** "Edit post" for the author (or an admin), shown only to them; the static page is the same for everyone */
export function OwnerBar({ postId, authorId }: { postId: string; authorId: string }) {
  const { user } = useUser();
  if (!user || (user.id !== authorId && user.role !== 'admin')) return null;
  return (
    <div className="mt-5">
      <a href={`/account/posts/${postId}/edit`} className={buttonClasses('secondary', 'sm')}>Edit post</a>
    </div>
  );
}
