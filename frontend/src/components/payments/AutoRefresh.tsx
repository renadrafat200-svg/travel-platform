'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Re-renders a dynamic SSR page every few seconds (e.g. while waiting for the Stripe webhook) */
export function AutoRefresh({ everyMs = 4000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(t);
  }, [router, everyMs]);
  return null;
}
