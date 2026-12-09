'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import type { NavItem } from '@/lib/auth/roles';

/** Links that highlight the current section */
export function NavLinks({ items, vertical, exact = [] }: { items: NavItem[]; vertical?: boolean; exact?: string[] }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    exact.includes(href) ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <>
      {items.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={isActive(l.href) ? 'page' : undefined}
          className={cn(
            'text-sm font-medium whitespace-nowrap transition-colors',
            vertical ? 'block rounded-lg px-3 py-2' : 'relative rounded-md px-3 py-2',
            isActive(l.href)
              ? vertical
                ? 'bg-brand-50 text-brand-700'
                : 'text-brand-700 after:absolute after:inset-x-3 after:-bottom-[14px] after:h-0.5 after:rounded-full after:bg-brand-600'
              : 'text-ink-700 hover:bg-ink-50 hover:text-ink-900',
          )}
        >
          {l.label}
        </Link>
      ))}
    </>
  );
}
