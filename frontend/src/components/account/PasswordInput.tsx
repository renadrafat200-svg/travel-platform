'use client';

import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Input } from '@/components/ui/Field';

/** Password box with a Show / Hide toggle */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { invalid?: boolean }>(
  function PasswordInput(props, ref) {
    const [show, setShow] = useState(false);
    return (
      <div className="relative">
        <Input ref={ref} type={show ? 'text' : 'password'} className="pr-16" {...props} />
        <button suppressHydrationWarning
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-slate-500 hover:text-slate-800"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
    );
  },
);

/** Same rule as the backend: 8+ characters with at least one letter and one digit */
export const PASSWORD_RULE = 'At least 8 characters, with at least one letter and one digit';
export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return 'The password must be at least 8 characters';
  if (pw.length > 64) return 'The password must be at most 64 characters';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'The password needs at least one letter and one digit';
  return null;
}
