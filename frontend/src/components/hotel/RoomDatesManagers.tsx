'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { addDays } from '@/components/ui/DatePicker';
import { Field, Input } from '@/components/ui/Field';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { Alert } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import type { RoomBlock, RoomRange } from '@/lib/hotels';

/** "1 Dec 2026 – 3 Dec 2026 (2 nights)" for a range whose `to` is the first night NOT included */
function rangeText(r: { from: string; to: string; nights: number }) {
  return `${formatDate(r.from)} – ${formatDate(addDays(r.to, -1))} · ${r.nights} night${r.nights === 1 ? '' : 's'}`;
}

/** Two date fields for a range of nights: first night and last night (inclusive) */
function NightRangeFields({
  idPrefix,
  first,
  last,
  setFirst,
  setLast,
  today,
}: {
  idPrefix: string;
  first: string;
  last: string;
  setFirst: (v: string) => void;
  setLast: (v: string) => void;
  today: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="First night" htmlFor={`${idPrefix}-from`} required>
        <Input
          id={`${idPrefix}-from`}
          type="date"
          required
          min={today}
          value={first}
          onChange={(e) => {
            setFirst(e.target.value);
            if (e.target.value && (!last || last < e.target.value)) setLast(e.target.value);
          }}
        />
      </Field>
      <Field label="Last night" htmlFor={`${idPrefix}-to`} required>
        <Input id={`${idPrefix}-to`} type="date" required min={first || today} value={last} onChange={(e) => setLast(e.target.value)} />
      </Field>
    </div>
  );
}

/**
 * HTL-04 / HTL-05: the date ranges when a room can be booked. Ranges cannot overlap; changing or
 * removing one is refused for nights that already have a confirmed or pending reservation.
 * The API uses from = first night and to = the day after the last night.
 */
export function BookableRangesManager({ hotelId, roomId, ranges, today }: { hotelId: string; roomId: string; ranges: RoomRange[]; today: string }) {
  const router = useRouter();
  const toast = useToast();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<RoomRange | null>(null);
  const [removing, setRemoving] = useState<RoomRange | null>(null);
  const base = `/hotels/${hotelId}/rooms/${roomId}/availability`;

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!first || !last) return setError('Choose the first and last night');
    if (last < first) return setError('The last night cannot be before the first');
    setError(null);
    setBusy(true);
    try {
      await apiClient(base, { method: 'POST', json: { from: first, to: addDays(last, 1) } });
      toast.success('Bookable dates added');
      setFirst('');
      setLast('');
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await apiClient(`${base}/${removing.id}`, { method: 'DELETE' });
      toast.success('Bookable dates removed');
      setRemoving(null);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="font-semibold text-ink-900">Bookable dates</h2>
      <p className="mb-4 text-sm text-ink-500">Travellers can only book this room on nights inside one of these ranges.</p>

      {ranges.length === 0 ? (
        <Alert kind="warning">No bookable dates yet, so nobody can book this room. Add a range below.</Alert>
      ) : (
        <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100">
          {ranges.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm text-ink-900">{rangeText(r)}</span>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                  Change
                </Button>
                <Button size="sm" variant="ghost" className="text-red-700" onClick={() => setRemoving(r)}>
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="mt-4 space-y-3 border-t border-ink-100 pt-4">
        <p className="text-sm font-medium text-ink-900">Add bookable dates</p>
        <NightRangeFields idPrefix="br" first={first} last={last} setFirst={setFirst} setLast={setLast} today={today} />
        {error && <Alert kind="error">{error}</Alert>}
        <Button type="submit" loading={busy && !removing}>
          Add dates
        </Button>
      </form>

      {editing && (
        <EditRangeModal
          base={base}
          range={editing}
          today={today}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            toast.success('Bookable dates changed');
            router.refresh();
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        danger
        loading={busy}
        title="Remove these bookable dates?"
        message={removing && <>Travellers will not be able to book {rangeText(removing)}. Nights that are already reserved cannot be removed.</>}
        confirmLabel="Remove dates"
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </Card>
  );
}

function EditRangeModal({
  base,
  range,
  today,
  onClose,
  onSaved,
}: {
  base: string;
  range: RoomRange;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [first, setFirst] = useState(range.from < today ? today : range.from);
  const [last, setLast] = useState(addDays(range.to, -1));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (last < first) return setError('The last night cannot be before the first');
    setError(null);
    setBusy(true);
    try {
      await apiClient(`${base}/${range.id}`, { method: 'PATCH', json: { from: first, to: addDays(last, 1) } });
      onSaved();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={busy ? () => undefined : onClose}
      title="Change bookable dates"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="edit-range" loading={busy}>
            Save dates
          </Button>
        </>
      }
    >
      <form id="edit-range" onSubmit={save} className="space-y-3">
        <p className="text-sm text-ink-500">Now: {rangeText(range)}. Nights with a reservation must stay inside the range.</p>
        <NightRangeFields idPrefix="er" first={first} last={last} setFirst={setFirst} setLast={setLast} today={today} />
        {error && <Alert kind="error">{error}</Alert>}
      </form>
    </Modal>
  );
}

/**
 * HTL-06: blocked dates (maintenance, private use …). Blocking is refused if any of those nights
 * has a confirmed or pending reservation. Removing a block makes the nights bookable again.
 */
export function BlocksManager({ hotelId, roomId, blocks, today }: { hotelId: string; roomId: string; blocks: RoomBlock[]; today: string }) {
  const router = useRouter();
  const toast = useToast();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<RoomBlock | null>(null);
  const base = `/hotels/${hotelId}/rooms/${roomId}/blocks`;

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!first || !last) return setError('Choose the first and last night to block');
    if (last < first) return setError('The last night cannot be before the first');
    setError(null);
    setBusy(true);
    try {
      await apiClient(base, { method: 'POST', json: { from: first, to: addDays(last, 1), ...(reason.trim() ? { reason: reason.trim() } : {}) } });
      toast.success('Nights blocked');
      setFirst('');
      setLast('');
      setReason('');
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await apiClient(`${base}/${removing.id}`, { method: 'DELETE' });
      toast.success('Block removed');
      setRemoving(null);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="font-semibold text-ink-900">Blocked dates</h2>
      <p className="mb-4 text-sm text-ink-500">Take the room off sale for some nights, for example for repairs.</p>

      {blocks.length === 0 ? (
        <p className="text-sm text-ink-500">No current or upcoming blocks.</p>
      ) : (
        <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100">
          {blocks.map((b) => (
            <li key={b.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm text-ink-900">
                {rangeText(b)}
                {b.reason && <span className="block text-ink-500">{b.reason}</span>}
              </span>
              <Button size="sm" variant="ghost" className="text-red-700" onClick={() => setRemoving(b)}>
                Remove block
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="mt-4 space-y-3 border-t border-ink-100 pt-4">
        <p className="text-sm font-medium text-ink-900">Block nights</p>
        <NightRangeFields idPrefix="bl" first={first} last={last} setFirst={setFirst} setLast={setLast} today={today} />
        <Field label="Reason (optional)" htmlFor="bl-reason">
          <Input id="bl-reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Bathroom renovation" />
        </Field>
        {error && <Alert kind="error">{error}</Alert>}
        <Button type="submit" variant="secondary" loading={busy && !removing}>
          Block these nights
        </Button>
      </form>

      <ConfirmDialog
        open={removing !== null}
        loading={busy}
        title="Remove this block?"
        message={removing && <>The nights {rangeText(removing)} become bookable again (if they are inside the room’s bookable dates).</>}
        confirmLabel="Remove block"
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </Card>
  );
}
