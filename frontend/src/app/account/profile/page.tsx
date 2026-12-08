import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/Card';
import { apiServer } from '@/lib/api/server';
import type { Profile } from '@/lib/api/types';
import { ROLE_LABELS } from '@/lib/auth/roles';
import { requireSession } from '@/lib/auth/session';
import { formatDate } from '@/lib/format';
import { ProfileForm } from './ProfileForm';
import { ResendVerification } from './ResendVerification';

export const metadata: Metadata = { title: 'My profile', robots: { index: false } };

/** ACC-04 / ACC-05 (Member 1, Judy): view and edit my profile and preferences. Dynamic SSR. */
export default async function ProfilePage() {
  await requireSession('any');
  // Read fresh (not the cached session) so the page shows what was just saved
  const [profile, currencies] = await Promise.all([
    apiServer<Profile>('/users/me'),
    apiServer<string[]>('/currencies').catch(() => ['USD']),
  ]);

  return (
    <>
      <PageHeader title="My profile" description={`${ROLE_LABELS[profile.role]} · member since ${formatDate(profile.createdAt)}`} />

      <section className="mb-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-slate-500">Email</p>
          <p className="font-medium text-slate-900">
            {profile.email}{' '}
            {profile.emailVerified ? (
              <span className="ml-2 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">Confirmed</span>
            ) : (
              <span className="ml-2 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">Not confirmed</span>
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">The email address cannot be changed.</p>
        </div>
        {!profile.emailVerified && <ResendVerification />}
      </section>

      <ProfileForm profile={profile} currencies={currencies} />

      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Password</h2>
          <p className="mt-1 text-sm text-slate-600">Changing it logs out your other devices.</p>
          <Link href="/change-password" className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline">
            Change password →
          </Link>
        </div>
        {profile.role === 'user' && (
          <div className="rounded-xl border border-red-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-red-800">Delete account</h2>
            <p className="mt-1 text-sm text-slate-600">You will not be able to log in again.</p>
            <Link href="/account/delete" className="mt-3 inline-block text-sm font-medium text-red-700 hover:underline">
              Delete my account →
            </Link>
          </div>
        )}
      </section>
    </>
  );
}
