import { AreaShell } from '@/components/layout/AreaShell';
import { AREA_NAV } from '@/lib/auth/roles';
import { displayName, requireSession } from '@/lib/auth/session';

/** Every /account page: any logged-in role (Dynamic SSR) */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession('any');
  return (
    <AreaShell title="My account" subtitle={displayName(session)} nav={AREA_NAV.account}>
      {children}
    </AreaShell>
  );
}
