import { AreaShell } from '@/components/layout/AreaShell';
import { AREA_NAV } from '@/lib/auth/roles';
import { displayName, requireSession } from '@/lib/auth/session';

/** Every /hotel page (not /hotels): hotel moderators only (Dynamic SSR). Member 4 builds the pages. */
export default async function HotelLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession(['hotel_moderator']);
  return (
    <AreaShell title="Hotel" subtitle={displayName(session)} nav={AREA_NAV.hotel}>
      {children}
    </AreaShell>
  );
}
