import { cn } from '@/lib/cn';

/** The Travel Platform mark: a dashed flight path landing on a destination dot */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('h-8 w-8', className)}>
      <rect width="32" height="32" rx="9" className="fill-ink-900" />
      <path d="M7 24 C 9 12, 18 7, 25 9" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="0.1 4.2" className="stroke-brand-300" />
      <circle cx="7" cy="24" r="2.4" className="fill-white" />
      <circle cx="25" cy="9" r="3.2" className="fill-airmail" />
    </svg>
  );
}

export function Logo({ inverted }: { inverted?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark className={inverted ? '[&_rect]:fill-white/10' : undefined} />
      <span className={cn('font-display text-lg font-bold tracking-tight', inverted ? 'text-white' : 'text-ink-900')}>Travel Platform</span>
    </span>
  );
}
