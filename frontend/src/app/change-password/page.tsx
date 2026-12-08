import type { Metadata } from 'next';
import { requireSession } from '@/lib/auth/session';
import { ChangePasswordForm } from './ChangePasswordForm';

export const metadata: Metadata = { title: 'Change password', robots: { index: false } };

/**
 * ACC-07a / ACC-08 (Member 1, Judy): forced after an admin gave a temporary password
 * (the mustChangePassword redirect lands here), also reachable from the profile.
 */
export default async function ChangePasswordPage() {
  const { user } = await requireSession('any');
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">Change password</h1>
      {user.mustChangePassword && (
        <p className="mt-2 text-sm text-slate-600">An administrator gave you a temporary password. Choose your own password to continue.</p>
      )}
      <ChangePasswordForm forced={!!user.mustChangePassword} />
    </div>
  );
}
