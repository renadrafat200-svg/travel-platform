import type { Metadata } from 'next';
import { HotelPoliciesForm } from '@/components/hotel/HotelPoliciesForm';
import { PageHeader } from '@/components/ui/Card';
import { myHotel } from '@/lib/hotel-moderator';

export const metadata: Metadata = { title: 'Hotel policies', robots: { index: false } };

/** HTL-09 / HTL-10: check-in/out times and cancellation tiers (Dynamic SSR, hotel moderators only) */
export default async function HotelPoliciesPage() {
  const hotel = await myHotel();
  return (
    <>
      <PageHeader title="Policies" description="Changes apply to new reservations; existing ones keep the rules they were booked with." />
      <HotelPoliciesForm hotelId={hotel.id} policies={hotel.policies} />
    </>
  );
}
