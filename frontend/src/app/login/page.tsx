import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Log in', description: 'Log in to book flights and hotels and plan itineraries.' };

/**
 * ACC-03 login (Member 1, Judy). The backend's messages are shown as they are:
 * wrong password, account locked for 15 minutes after 5 tries, suspended account.
 */
export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">Log in</h1>
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
