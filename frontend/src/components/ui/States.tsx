import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Shown when a list or search has no results */
export function EmptyState({
  title,
  message,
  action,
  className,
}: {
  title: string;
  message?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center', className)}>
      <p className="text-base font-semibold text-slate-800">{title}</p>
      {message && <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{message}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** Shown when loading failed. `message` = the backend's message (ApiError.message) */
export function ErrorState({
  title = 'Something went wrong',
  message,
  action,
}: {
  title?: string;
  message?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-6 py-8 text-center">
      <p className="text-base font-semibold text-red-800">{title}</p>
      {message && <p className="mx-auto mt-1 max-w-md text-sm text-red-700">{message}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** A small coloured note inside a page (info / success / warning / error) */
export function Alert({ kind = 'info', children }: { kind?: 'info' | 'success' | 'warning' | 'error'; children: ReactNode }) {
  const style = {
    info: 'border-sky-200 bg-sky-50 text-sky-900',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
    error: 'border-red-200 bg-red-50 text-red-900',
  }[kind];
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={cn('rounded-lg border px-4 py-3 text-sm', style)}>
      {children}
    </div>
  );
}
