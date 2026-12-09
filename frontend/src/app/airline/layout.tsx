import { AreaShell } from '@/components/layout/AreaShell';
import { AREA_NAV } from '@/lib/auth/roles';
import { displayName, requireSession } from '@/lib/auth/session';

/** Every /airline page: airline moderators only (Dynamic SSR). Member 2 builds the pages. */
export default async function AirlineLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession(['airline_moderator']);
  return (
    <AreaShell title="Airline" subtitle={displayName(session)} nav={AREA_NAV.airline}>
      {children}
    </AreaShell>
  );
}
