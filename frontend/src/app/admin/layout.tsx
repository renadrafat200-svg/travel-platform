import { AreaShell } from '@/components/layout/AreaShell';
import { AREA_NAV } from '@/lib/auth/roles';
import { displayName, requireSession } from '@/lib/auth/session';

/** Every /admin page: administrators only (Dynamic SSR). Member 1 builds the pages. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession(['admin']);
  return (
    <AreaShell title="Administration" subtitle={displayName(session)} nav={AREA_NAV.admin}>
      {children}
    </AreaShell>
  );
}
