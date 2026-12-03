import type { Metadata } from 'next';
import { requireSession } from '@/lib/auth/session';
import { ChangePasswordForm } from './ChangePasswordForm';

export const metadata: Metadata = { title: 'Change password', robots: { index: false } };

/**
 * Minimal version from the base (the mustChangePassword redirect lands here).
 * Member 1 (Judy) owns this page: extend THIS file and ChangePasswordForm.tsx.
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
