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
            'rounded-md text-sm font-medium whitespace-nowrap',
            vertical ? 'block px-3 py-2' : 'px-3 py-2',
            isActive(l.href) ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900',
          )}
        >
          {l.label}
        </Link>
      ))}
    </>
  );
}
