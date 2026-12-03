import type { ReactNode } from 'react';
import type { NavItem } from '@/lib/auth/roles';
import { NavLinks } from './NavLinks';

/** Layout of the logged-in areas (/account, /airline, /hotel, /admin): side menu + content */
export function AreaShell({ title, subtitle, nav, children }: { title: string; subtitle?: string; nav: NavItem[]; children: ReactNode }) {
  const home = nav[0]?.href;
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:flex lg:gap-8">
      <aside className="mb-6 lg:mb-0 lg:w-56 lg:shrink-0">
        <p className="px-3 text-xs font-semibold text-slate-500 uppercase">{title}</p>
        {subtitle && <p className="truncate px-3 text-sm text-slate-700">{subtitle}</p>}
        <nav aria-label={title} className="mt-2 flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
          <NavLinks items={nav} vertical exact={home ? [home] : []} />
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
