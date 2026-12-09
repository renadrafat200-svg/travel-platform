import type { Metadata } from 'next';
import { ForgotPasswordForm } from './ForgotPasswordForm';

export const metadata: Metadata = { title: 'Forgot password' };

/** ACC-07 (bonus, Member 1): ask for a reset link by email */
export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">Forgot your password?</h1>
      <p className="mt-1 text-sm text-slate-600">Enter your email and we will send you a link to choose a new password.</p>
      <ForgotPasswordForm />
    </div>
  );
}
