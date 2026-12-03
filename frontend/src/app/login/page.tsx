import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Log in', description: 'Log in to book flights and hotels and plan itineraries.' };

/**
 * Minimal login from the base so everyone can test their pages.
 * Member 1 (Judy) owns /login: extend THIS file and LoginForm.tsx (do not create a second login page).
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
