'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useUser } from '@/lib/auth/AuthProvider';
import { AREA_NAV, ROLE_HOME, ROLE_LABELS } from '@/lib/auth/roles';
import { NotificationBellSlot } from './NotificationBellSlot';

const AREA_OF = { user: 'account', admin: 'admin', airline_moderator: 'airline', hotel_moderator: 'hotel' } as const;

/** Right side of the header: Log in / Sign up for guests, the account menu for users */
export function UserMenu() {
  const { user, profile, loading, logout } = useUser();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  if (loading) return <div className="h-9 w-24 animate-pulse rounded-md bg-slate-100" aria-hidden />;
  if (!user) {
    return (
      <div className="hidden items-center gap-2 md:flex">
        <Link href="/login" className="rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Log in</Link>
        <Link href="/register" className="rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700">Sign up</Link>
      </div>
    );
  }

  const name = profile ? profile.firstName : user.email.split('@')[0];
  const links = user.mustChangePassword ? [] : AREA_NAV[AREA_OF[user.role]].slice(0, 6);
  return (
    <div className="flex items-center gap-1">
      {!user.mustChangePassword && <NotificationBellSlot />}
      <div ref={box} className="relative hidden md:block">
        <button suppressHydrationWarning
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-haspopup="menu"
          className="flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-700 uppercase">
            {name.slice(0, 1)}
          </span>
          {name}
          <span aria-hidden>▾</span>
        </button>
        {open && (
          <div role="menu" className="absolute right-0 z-40 mt-2 w-60 rounded-xl border border-slate-200 bg-white py-2 shadow-lg">
            <div className="border-b border-slate-100 px-4 pb-2">
              <p className="truncate text-sm font-semibold text-slate-900">{user.email}</p>
              <p className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
            </div>
            {user.mustChangePassword ? (
              <Link role="menuitem" href="/change-password" className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50" onClick={() => setOpen(false)}>
                Change password
              </Link>
            ) : (
              links.map((l) => (
                <Link key={l.href} role="menuitem" href={l.href} className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50" onClick={() => setOpen(false)}>
                  {l.href === ROLE_HOME[user.role] ? 'Dashboard' : l.label}
                </Link>
              ))
            )}
            <button suppressHydrationWarning role="menuitem" onClick={() => logout()} className="mt-1 block w-full border-t border-slate-100 px-4 py-2 text-left text-sm text-red-700 hover:bg-red-50">
              Log out
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
