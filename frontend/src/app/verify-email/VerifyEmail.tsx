'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { PageSpinner } from '@/components/ui/Spinner';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { useUser } from '@/lib/auth/AuthProvider';

export function VerifyEmail() {
  const token = useSearchParams().get('token') ?? '';
  const { user, refresh } = useUser();
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // the link works once: do not call it twice in dev (StrictMode)
    started.current = true;
    if (!token) {
      setState({ ok: false, text: 'This link has no confirmation code. Open the link from the email again.' });
      return;
    }
    apiClient<{ message: string }>('/auth/verify-email', { query: { token }, noRedirect: true })
      .then((r) => {
        setState({ ok: true, text: r.message });
        void refresh();
      })
      .catch((err) => setState({ ok: false, text: messageOf(err) }));
  }, [token, refresh]);

  if (!state) return <PageSpinner />;
  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">{state.ok ? 'Email confirmed' : 'Link not valid'}</h1>
      <Alert kind={state.ok ? 'success' : 'error'}>{state.text}</Alert>
      {!state.ok && (
        <p className="text-sm text-slate-600">
          Links work for 24 hours and only once. Log in and use <strong>Resend confirmation email</strong> on your profile to get a new one.
        </p>
      )}
      <ButtonLink href={user ? '/account/profile' : '/login'}>{user ? 'Go to my profile' : 'Log in'}</ButtonLink>
    </div>
  );
}
