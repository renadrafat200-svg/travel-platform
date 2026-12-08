'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Alert } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { ROOM_TYPES, ROOM_TYPE_LABELS, type Room, type RoomType } from '@/lib/hotels';
import { parseAmenities } from './HotelProfileForm';

/**
 * HTL-03 / HTL-05: add or edit a room in a dialog. Number or name unique in the hotel, beds,
 * max occupancy ≥ 1, price per night > 0 (USD). A new price only applies to new reservations.
 */
export function RoomFormModal({
  hotelId,
  room,
  open,
  onClose,
  onSaved,
}: {
  hotelId: string;
  /** Leave out to add a new room */
  room?: Room;
  open: boolean;
  onClose: () => void;
  onSaved: (room: Room) => void;
}) {
  const [roomNumber, setRoomNumber] = useState(room?.roomNumber ?? '');
  const [type, setType] = useState<RoomType>(room?.type ?? 'double');
  const [beds, setBeds] = useState(String(room?.beds ?? 1));
  const [maxOccupancy, setMaxOccupancy] = useState(String(room?.maxOccupancy ?? 2));
  const [price, setPrice] = useState(room ? String(room.pricePerNight) : '');
  const [description, setDescription] = useState(room?.description ?? '');
  const [amenities, setAmenities] = useState(room?.amenities.join(', ') ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const b = Number(beds);
    const occ = Number(maxOccupancy);
    const p = Number(price);
    if (!roomNumber.trim()) return setError('Enter the room number or name');
    if (!Number.isInteger(b) || b < 1 || b > 10) return setError('Beds must be a whole number from 1 to 10');
    if (!Number.isInteger(occ) || occ < 1 || occ > 20) return setError('Max occupancy must be a whole number from 1 to 20');
    if (!(p > 0) || !/^\d+(\.\d{1,2})?$/.test(price.trim())) return setError('The price per night must be more than 0, with at most 2 decimals');
    setError(null);
    setBusy(true);
    const body = {
      roomNumber: roomNumber.trim(),
      type,
      beds: b,
      maxOccupancy: occ,
      pricePerNight: p,
      description: description.trim() || undefined,
      amenities: parseAmenities(amenities),
    };
    try {
      const saved = room
        ? await apiClient<Room>(`/hotels/${hotelId}/rooms/${room.id}`, { method: 'PATCH', json: body })
        : await apiClient<Room>(`/hotels/${hotelId}/rooms`, { method: 'POST', json: body });
      onSaved(saved);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={room ? `Edit room ${room.roomNumber}` : 'Add a room'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="room-form" loading={busy}>
            {room ? 'Save room' : 'Add room'}
          </Button>
        </>
      }
    >
      <form id="room-form" onSubmit={submit} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Room number or name" htmlFor="rf-no" required hint="Unique in your hotel">
            <Input id="rf-no" required maxLength={50} value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} />
          </Field>
          <Field label="Type" htmlFor="rf-type" required>
            <Select id="rf-type" value={type} onChange={(e) => setType(e.target.value as RoomType)} options={ROOM_TYPES.map((t) => ({ value: t, label: ROOM_TYPE_LABELS[t] }))} />
          </Field>
          <Field label="Beds" htmlFor="rf-beds" required>
            <Input id="rf-beds" type="number" inputMode="numeric" min={1} max={10} step={1} required value={beds} onChange={(e) => setBeds(e.target.value)} />
          </Field>
          <Field label="Max occupancy" htmlFor="rf-occ" required hint="Adults + children">
            <Input id="rf-occ" type="number" inputMode="numeric" min={1} max={20} step={1} required value={maxOccupancy} onChange={(e) => setMaxOccupancy(e.target.value)} />
          </Field>
          <Field label="Price per night (USD)" htmlFor="rf-price" required hint={room ? 'Existing reservations keep their price' : undefined}>
            <Input id="rf-price" type="number" inputMode="decimal" min={0.01} step={0.01} required value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
        </div>
        <Field label="Description" htmlFor="rf-desc">
          <Textarea id="rf-desc" rows={2} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Room amenities" htmlFor="rf-amen" hint="Separate with commas, e.g. air conditioning, minibar">
          <Input id="rf-amen" value={amenities} onChange={(e) => setAmenities(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
