import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/Button';

export const metadata: Metadata = { title: 'No access', robots: { index: false } };

export default function ForbiddenPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="text-5xl font-bold text-brand-600">403</p>
      <h1 className="mt-3 text-2xl font-bold text-slate-900">You do not have access to this page</h1>
      <p className="mt-2 text-slate-600">This part of the site is for another type of account.</p>
      <ButtonLink href="/" className="mt-6">Back to the home page</ButtonLink>
    </div>
  );
}
