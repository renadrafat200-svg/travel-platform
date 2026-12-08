'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import type { Hotel } from '@/lib/hotels';

export const STAR_OPTIONS = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} star${n === 1 ? '' : 's'}` }));

/** "wifi, Pool ,  parking" -> ["wifi", "pool", "parking"] (the backend stores amenities lowercase) */
export function parseAmenities(text: string): string[] {
  return [...new Set(text.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean))];
}

/** HTL-01 / HTL-02: the hotel profile its moderator can edit (PATCH /api/hotels/:id). The city is fixed. */
export function HotelProfileForm({ hotel, cityName }: { hotel: Hotel; cityName: string }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(hotel.name);
  const [address, setAddress] = useState(hotel.address);
  const [description, setDescription] = useState(hotel.description ?? '');
  const [starRating, setStarRating] = useState(String(hotel.starRating));
  const [amenities, setAmenities] = useState(hotel.amenities.join(', '));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('The name needs at least 2 characters');
    if (address.trim().length < 3) return setError('Enter the hotel’s address');
    const list = parseAmenities(amenities);
    if (list.length > 30) return setError('At most 30 amenities');
    if (list.some((a) => a.length > 40)) return setError('Each amenity can be at most 40 characters');
    setError(null);
    setBusy(true);
    try {
      await apiClient(`/hotels/${hotel.id}`, {
        method: 'PATCH',
        json: { name: name.trim(), address: address.trim(), description: description.trim(), starRating: Number(starRating), amenities: list },
      });
      toast.success('Hotel profile saved');
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="mb-4 font-semibold text-ink-900">Details</h2>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hotel name" htmlFor="hp-name" required>
            <Input id="hp-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Star class" htmlFor="hp-stars" required>
            <Select id="hp-stars" value={starRating} onChange={(e) => setStarRating(e.target.value)} options={STAR_OPTIONS} />
          </Field>
        </div>
        <Field label="Address" htmlFor="hp-address" required hint={`City: ${cityName}, ${hotel.country} (only an administrator can change it)`}>
          <Input id="hp-address" required maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        <Field label="Description" htmlFor="hp-desc">
          <Textarea id="hp-desc" rows={5} maxLength={3000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Amenities" htmlFor="hp-amen" hint="Separate with commas, e.g. wifi, pool, parking, breakfast">
          <Input id="hp-amen" value={amenities} onChange={(e) => setAmenities(e.target.value)} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={busy}>
            Save profile
          </Button>
        </div>
      </form>
    </Card>
  );
}
