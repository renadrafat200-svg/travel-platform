import Link from 'next/link';
import { Logo } from '@/components/brand/Logo';

const GROUPS = [
  { title: 'Plan', links: [['/flights', 'Flights'], ['/hotels', 'Hotels'], ['/itineraries', 'Itineraries']] },
  { title: 'Read', links: [['/blog', 'Travel blog']] },
  { title: 'About', links: [['/terms', 'Terms of use'], ['/privacy', 'Privacy policy']] },
];

export function Footer() {
  return (
    <footer className="mt-20 bg-ink-900 text-ink-200">
      <div className="airmail h-1.5" aria-hidden />
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo inverted />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-ink-300">
            Flights, hotels and day-by-day itineraries with a budget, in one place.
          </p>
        </div>
        {GROUPS.map((g) => (
          <nav key={g.title} aria-label={g.title}>
            <h2 className="text-sm font-semibold text-white">{g.title}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {g.links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="hover:text-white">{label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-ink-300 sm:px-6">
          © {new Date().getFullYear()} Travel Platform, a GIU Software Project I team project
        </p>
      </div>
    </footer>
  );
}
