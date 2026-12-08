import type { ReactNode } from 'react';
import type { NavItem } from '@/lib/auth/roles';
import { NavLinks } from './NavLinks';

/** Layout of the logged-in areas (/account, /airline, /hotel, /admin): side menu + content */
export function AreaShell({ title, subtitle, nav, children }: { title: string; subtitle?: string; nav: NavItem[]; children: ReactNode }) {
  const home = nav[0]?.href;
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:flex lg:gap-10">
      <aside className="mb-6 lg:mb-0 lg:w-60 lg:shrink-0">
        <div className="lg:sticky lg:top-24">
          <div className="px-3">
            <p className="font-display text-base font-semibold text-ink-900">{title}</p>
            {subtitle && <p className="truncate text-sm text-ink-500">{subtitle}</p>}
          </div>
          <nav aria-label={title} className="mt-3 flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:border-l lg:border-ink-100 lg:pl-2">
            <NavLinks items={nav} vertical exact={home ? [home] : []} />
          </nav>
        </div>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
