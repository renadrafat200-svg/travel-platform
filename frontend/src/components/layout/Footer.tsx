import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© {new Date().getFullYear()} Travel Platform · GIU Software Project I</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-4">
          <Link href="/flights" className="hover:text-slate-900">Flights</Link>
          <Link href="/hotels" className="hover:text-slate-900">Hotels</Link>
          <Link href="/blog" className="hover:text-slate-900">Blog</Link>
          <Link href="/terms" className="hover:text-slate-900">Terms</Link>
          <Link href="/privacy" className="hover:text-slate-900">Privacy</Link>
        </nav>
      </div>
    </footer>
  );
}
