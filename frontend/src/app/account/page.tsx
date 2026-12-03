import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert } from '@/components/ui/States';
import { PageHeader } from '@/components/ui/Card';
import { AREA_NAV, ROLE_HOME, ROLE_LABELS } from '@/lib/auth/roles';
import { requireSession } from '@/lib/auth/session';

export const metadata: Metadata = { title: 'My account' };

/** /account overview: shortcuts to every account page (Dynamic SSR) */
export default async function AccountPage() {
  const { user, profile } = await requireSession('any');
  const links = AREA_NAV.account.filter((l) => l.href !== '/account');
  return (
    <>
      <PageHeader
        title={`Hello${profile ? `, ${profile.firstName}` : ''}`}
        description={`${user.email} · ${ROLE_LABELS[user.role]}`}
      />
      {profile && !profile.emailVerified && (
        <div className="mb-6">
          <Alert kind="warning">
            Your email address is not confirmed yet. Open the link we emailed you, or resend it from your{' '}
            <Link href="/account/profile" className="font-medium underline">profile</Link>.
          </Alert>
        </div>
      )}
      {user.role !== 'user' && (
        <div className="mb-6">
          <Alert>
            Your work area is <Link href={ROLE_HOME[user.role]} className="font-medium underline">{ROLE_HOME[user.role]}</Link>.
          </Alert>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="rounded-xl border border-slate-200 bg-white p-4 font-medium text-slate-800 shadow-sm hover:border-brand-300">
            {l.label} →
          </Link>
        ))}
      </div>
    </>
  );
}
