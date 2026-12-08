import type { Metadata } from 'next';
import { Suspense } from 'react';
import { VerifyEmail } from './VerifyEmail';

export const metadata: Metadata = { title: 'Confirm your email', robots: { index: false } };

/** ACC-02 (bonus, Member 1): the link in the confirmation email opens this page */
export default function VerifyEmailPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Suspense>
        <VerifyEmail />
      </Suspense>
    </div>
  );
}
