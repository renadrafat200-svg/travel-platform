import type { Metadata } from 'next';
import Link from 'next/link';
import { NewItineraryForm } from '@/components/itineraries/NewItineraryForm';
import { PageHeader } from '@/components/ui/Card';

export const metadata: Metadata = { title: 'New itinerary', robots: { index: false } };

/** ITN-01 (Member 7): start an itinerary. Dynamic SSR (the account layout checks the login); the form is a Client Component. */
export default function NewItineraryPage() {
  return (
    <>
      <Link href="/account/itineraries" className="text-sm font-medium text-brand-700 hover:underline">← My itineraries</Link>
      <div className="mt-2">
        <PageHeader title="New itinerary" description="It starts private. You add days, activities and a budget next." />
      </div>
      <NewItineraryForm />
    </>
  );
}
