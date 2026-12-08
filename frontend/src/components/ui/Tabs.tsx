'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

const tabClass = (active: boolean) =>
  cn(
    '-mb-px border-b-2 px-4 py-2 text-sm font-medium whitespace-nowrap',
    active ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-600 hover:text-slate-900',
  );

/** Tabs that switch content on the page: <Tabs tabs={[{ id: 'upcoming', label: 'Upcoming', content: … }]} /> */
export function Tabs({ tabs, initial }: { tabs: { id: string; label: ReactNode; content: ReactNode }[]; initial?: string }) {
  const [active, setActive] = useState(initial ?? tabs[0]?.id);
  return (
    <div>
      <div role="tablist" className="mb-4 flex overflow-x-auto border-b border-slate-200">
        {tabs.map((t) => (
          <button suppressHydrationWarning key={t.id} role="tab" aria-selected={t.id === active} onClick={() => setActive(t.id)} className={tabClass(t.id === active)}>
            {t.label}
          </button>
        ))}
      </div>
      {tabs.find((t) => t.id === active)?.content}
    </div>
  );
}

/** Tabs that are links (keeps the state in the URL): <LinkTabs tabs={[{ href: '/account/bookings?status=upcoming', label: 'Upcoming' }]} /> */
export function LinkTabs({ tabs, current }: { tabs: { href: string; label: ReactNode; id?: string }[]; current?: string }) {
  const pathname = usePathname();
  return (
    <div className="mb-4 flex overflow-x-auto border-b border-slate-200">
      {tabs.map((t) => {
        const active = current !== undefined ? t.id === current : t.href === pathname;
        return (
          <Link key={t.href} href={t.href} aria-current={active ? 'page' : undefined} className={tabClass(active)}>
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
