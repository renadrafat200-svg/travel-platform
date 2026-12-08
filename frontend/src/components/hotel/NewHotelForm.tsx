'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { City, Hotel } from '@/lib/hotels';
import { STAR_OPTIONS, parseAmenities } from './HotelProfileForm';

/**
 * HTL-01: an administrator creates a hotel (POST /api/hotels). City and country come from the
 * reference data. Default policies are check-in 15:00, check-out 12:00 and refunds of 100% (7+ days)
 * / 50% (2+ days); the hotel's moderator can change them. Next step: create its moderator.
 */
export function NewHotelForm({ cities }: { cities: City[] }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [starRating, setStarRating] = useState('3');
  const [description, setDescription] = useState('');
  const [amenities, setAmenities] = useState('');
  const [checkInTime, setCheckIn] = useState('15:00');
  const [checkOutTime, setCheckOut] = useState('12:00');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Hotel | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('The name needs at least 2 characters');
    if (address.trim().length < 3) return setError('Enter the hotel’s address');
    if (!city) return setError('Choose the city');
    setError(null);
    setBusy(true);
    try {
      const hotel = await apiClient<Hotel>('/hotels', {
        method: 'POST',
        json: {
          name: name.trim(),
          address: address.trim(),
          city,
          starRating: Number(starRating),
          ...(description.trim() ? { description: description.trim() } : {}),
          amenities: parseAmenities(amenities),
          policies: {
            checkInTime,
            checkOutTime,
            cancellationTiers: [
              { daysBeforeCheckIn: 7, refundPercent: 100 },
              { daysBeforeCheckIn: 2, refundPercent: 50 },
              { daysBeforeCheckIn: 0, refundPercent: 0 },
            ],
          },
        },
      });
      toast.success(`${hotel.name} created`);
      setCreated(hotel);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <Card>
        <Alert kind="success">
          <strong>{created.name}</strong> was created in {cities.find((c) => c.id === created.city)?.name ?? created.city}. It has no rooms yet:
          create its hotel moderator, who adds the rooms, photos and bookable dates.
        </Alert>
        <div className="mt-4 flex flex-wrap gap-2">
          <ButtonLink href="/admin/moderators/new">Create its moderator</ButtonLink>
          <ButtonLink href={`/hotels/${created.id}`} variant="secondary">
            View hotel page
          </ButtonLink>
          <ButtonLink href="/admin/providers?type=hotel" variant="secondary">
            All hotels
          </ButtonLink>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hotel name" htmlFor="nh-name" required>
            <Input id="nh-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Star class" htmlFor="nh-stars" required>
            <Select id="nh-stars" value={starRating} onChange={(e) => setStarRating(e.target.value)} options={STAR_OPTIONS} />
          </Field>
          <Field label="City" htmlFor="nh-city" required hint="The country is taken from the city">
            <Select
              id="nh-city"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              options={[...cities].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ value: c.id, label: `${c.name}, ${c.countryCode}` }))}
              placeholder="Choose a city"
            />
          </Field>
          <Field label="Address" htmlFor="nh-address" required>
            <Input id="nh-address" required maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
        </div>
        <Field label="Description" htmlFor="nh-desc">
          <Textarea id="nh-desc" rows={4} maxLength={3000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Amenities" htmlFor="nh-amen" hint="Separate with commas, e.g. wifi, pool, parking">
          <Input id="nh-amen" value={amenities} onChange={(e) => setAmenities(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Check-in from" htmlFor="nh-in" required>
            <Input id="nh-in" type="time" required value={checkInTime} onChange={(e) => setCheckIn(e.target.value)} />
          </Field>
          <Field label="Check-out until" htmlFor="nh-out" required>
            <Input id="nh-out" type="time" required value={checkOutTime} onChange={(e) => setCheckOut(e.target.value)} />
          </Field>
        </div>
        <p className="text-sm text-ink-500">
          Refunds start as 100% (7+ days before check-in), 50% (2+ days), then none. Photos, rooms and refund rules are managed by the
          hotel’s moderator. Prices are in USD.
        </p>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Link href="/admin/providers?type=hotel" className="text-sm font-medium text-ink-700 hover:underline">
            Cancel
          </Link>
          <Button type="submit" loading={busy}>
            Create hotel
          </Button>
        </div>
      </form>
    </Card>
  );
}
