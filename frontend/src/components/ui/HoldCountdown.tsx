'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

/** Time left on a 15-minute hold: <HoldCountdown expiresAt={booking.holdExpiresAt} onExpire={() => router.refresh()} /> */
export function HoldCountdown({ expiresAt, onExpire }: { expiresAt: string | Date; onExpire?: () => void }) {
  const end = new Date(expiresAt).getTime();
  const [left, setLeft] = useState(() => Math.max(0, end - Date.now()));
  useEffect(() => {
    const t = setInterval(() => {
      const ms = Math.max(0, end - Date.now());
      setLeft(ms);
      if (ms === 0) {
        clearInterval(t);
        onExpire?.();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [end, onExpire]);
  const min = Math.floor(left / 60000);
  const sec = Math.floor((left % 60000) / 1000);
  return (
    <span
      role="timer"
      className={cn(
        'inline-flex items-center rounded-full px-3 py-1 text-sm font-medium tabular-nums',
        left === 0 ? 'bg-red-100 text-red-800' : left < 120000 ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800',
      )}
    >
      {left === 0 ? 'Hold expired' : `Held for ${min}:${String(sec).padStart(2, '0')}`}
    </span>
  );
}
