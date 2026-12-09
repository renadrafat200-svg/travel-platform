'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useUser } from '@/lib/auth/AuthProvider';
import { AREA_NAV, PUBLIC_NAV, ROLE_LABELS } from '@/lib/auth/roles';

const AREA_OF = { user: 'account', admin: 'admin', airline_moderator: 'airline', hotel_moderator: 'hotel' } as const;

/** The ☰ menu on phones: public links, the area links of the role, log in / log out */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { user, logout } = useUser();
  useEffect(() => setOpen(false), [pathname]);

  const area = user && !user.mustChangePassword ? AREA_NAV[AREA_OF[user.role]] : [];
  return (
    <div className="md:hidden">
      <button suppressHydrationWarning onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Menu" className="rounded-md p-2 text-xl text-slate-700 hover:bg-slate-100">
        {open ? '✕' : '☰'}
      </button>
      {open && (
        <nav className="absolute inset-x-0 top-16 z-40 max-h-[80vh] overflow-y-auto border-b border-slate-200 bg-white px-4 py-3 shadow-lg">
          {PUBLIC_NAV.map((l) => (
            <Link key={l.href} href={l.href} className="block rounded-md px-3 py-2 text-base text-slate-800 hover:bg-slate-50">{l.label}</Link>
          ))}
          {user ? (
            <>
              <p className="mt-3 border-t border-slate-100 px-3 pt-3 text-xs font-semibold text-slate-500 uppercase">
                {ROLE_LABELS[user.role]} · {user.email}
              </p>
              {user.mustChangePassword && (
                <Link href="/change-password" className="block rounded-md px-3 py-2 text-base text-slate-800 hover:bg-slate-50">Change password</Link>
              )}
              {area.map((l) => (
                <Link key={l.href} href={l.href} className="block rounded-md px-3 py-2 text-base text-slate-800 hover:bg-slate-50">{l.label}</Link>
              ))}
              <button suppressHydrationWarning onClick={() => logout()} className="mt-2 block w-full rounded-md px-3 py-2 text-left text-base text-red-700 hover:bg-red-50">Log out</button>
            </>
          ) : (
            <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
              <Link href="/login" className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-center text-sm font-medium">Log in</Link>
              <Link href="/register" className="flex-1 rounded-md bg-brand-600 px-3 py-2 text-center text-sm font-medium text-white">Sign up</Link>
            </div>
          )}
        </nav>
      )}
    </div>
  );
}
