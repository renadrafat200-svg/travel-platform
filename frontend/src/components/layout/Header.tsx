import Link from 'next/link';
import { PUBLIC_NAV } from '@/lib/auth/roles';
import { MobileMenu } from './MobileMenu';
import { NavLinks } from './NavLinks';
import { UserMenu } from './UserMenu';

/**
 * Site header. It does not read the session on the server, so static and ISR pages stay static;
 * the user part (UserMenu, MobileMenu) loads in the browser through useUser().
 */
export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="relative mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">✈</span>
            Travel Platform
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            <NavLinks items={PUBLIC_NAV} />
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <UserMenu />
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}
