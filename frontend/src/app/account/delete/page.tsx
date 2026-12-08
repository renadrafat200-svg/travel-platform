import type { Metadata } from 'next';
import { PageHeader } from '@/components/ui/Card';
import { requireSession } from '@/lib/auth/session';
import { DeleteAccount } from './DeleteAccount';

export const metadata: Metadata = { title: 'Delete account', robots: { index: false } };

/** ACC-12 (Member 1, Judy): delete (deactivate) my own account */
export default async function DeleteAccountPage() {
  const { user } = await requireSession('any');
  return (
    <>
      <PageHeader title="Delete my account" />
      <div className="max-w-xl space-y-4 rounded-xl border border-red-200 bg-white p-5 shadow-sm">
        <p className="text-sm text-slate-700">If you delete your account:</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          <li>you are logged out everywhere and cannot log in again with <strong>{user.email}</strong>;</li>
          <li>your past bookings stay in our records for the airlines and hotels;</li>
          <li>it is not possible while you have upcoming confirmed bookings. Cancel them first.</li>
        </ul>
        <DeleteAccount email={user.email} />
      </div>
    </>
  );
}
