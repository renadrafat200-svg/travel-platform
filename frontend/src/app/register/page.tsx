import type { Metadata } from 'next';
import { RegisterForm } from './RegisterForm';

export const metadata: Metadata = {
  title: 'Create an account',
  description: 'Create a free Travel Platform account to book flights and hotels, plan itineraries and write travel stories.',
};

/** ACC-01: registration (Member 1, Judy) */
export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">Create an account</h1>
      <p className="mt-1 text-sm text-slate-600">Book flights and hotels, plan itineraries and share your trips.</p>
      <RegisterForm />
    </div>
  );
}
