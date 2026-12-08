'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { Money } from '@/components/ui/Money';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { formatDate, formatDateTime } from '@/lib/format';
import { BOOKING_STATUS_LABELS, type Reservation } from '@/lib/hotels';

/**
 * HTL-22: the hotel's reservations (guest, dates, status). Open one to see it in full; a
 * confirmed stay that is not over can be cancelled for the guest (full refund, PAY-03)
 * with POST /api/hotels/:id/bookings/:bookingId/cancel, after a confirmation.
 */
export function ReservationsTable({ hotelId, rows, today, empty }: { hotelId: string; rows: Reservation[]; today: string; empty: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState<Reservation | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const cancel = async () => {
    if (!open) return;
    setBusy(true);
    try {
      await apiClient(`/hotels/${hotelId}/bookings/${open.id}/cancel`, {
        method: 'POST',
        json: reason.trim() ? { reason: reason.trim() } : {},
      });
      toast.success(`Reservation ${open.reference} cancelled. The guest gets a full refund.`);
      setConfirming(false);
      setOpen(null);
      setReason('');
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  const canCancel = (r: Reservation) => r.status === 'confirmed' && r.checkOut > today;

  return (
    <>
      <DataTable<Reservation>
        rows={rows}
        rowKey={(r) => r.id}
        empty={empty}
        columns={[
          {
            key: 'ref',
            header: 'Reference',
            cell: (r) => (
              <button type="button" suppressHydrationWarning onClick={() => setOpen(r)} className="font-mono font-semibold text-brand-700 hover:underline">
                {r.reference}
              </button>
            ),
          },
          {
            key: 'guest',
            header: 'Guest',
            cell: (r) => (
              <div>
                <p className="font-medium text-ink-900">{r.guest.name}</p>
                <p className="text-xs text-ink-500">{r.guest.email}</p>
              </div>
            ),
          },
          {
            key: 'dates',
            header: 'Stay',
            cell: (r) => (
              <span className="whitespace-nowrap">
                {formatDate(r.checkIn)} – {formatDate(r.checkOut)}
                <span className="block text-xs text-ink-500">
                  {r.nights} night{r.nights === 1 ? '' : 's'}
                </span>
              </span>
            ),
          },
          { key: 'rooms', header: 'Rooms', cell: (r) => r.rooms.map((x) => x.roomNumber).join(', ') },
          { key: 'st', header: 'Status', cell: (r) => <StatusBadge status={r.status} label={BOOKING_STATUS_LABELS[r.status]} /> },
          { key: 'tot', header: 'Total', className: 'text-right', cell: (r) => <Money amount={r.totalAmount} /> },
          {
            key: 'open',
            header: <span className="sr-only">Open</span>,
            cell: (r) => (
              <Button size="sm" variant="ghost" onClick={() => setOpen(r)}>
                Open
              </Button>
            ),
          },
        ]}
      />

      {open && (
        <Modal
          open
          onClose={() => setOpen(null)}
          title={`Reservation ${open.reference}`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(null)}>
                Close
              </Button>
              {canCancel(open) && (
                <Button variant="danger" onClick={() => setConfirming(true)}>
                  Cancel for the guest
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={open.status} label={BOOKING_STATUS_LABELS[open.status]} />
              <span className="text-ink-500">Booked {formatDateTime(open.createdAt)}</span>
            </div>
            <dl className="grid grid-cols-2 gap-3">
              <Item label="Guest" value={open.guest.name} />
              <Item label="Email" value={open.guest.email} />
              <Item label="Check-in" value={formatDate(open.checkIn)} />
              <Item label="Check-out" value={formatDate(open.checkOut)} />
              <Item label="Guests" value={`${open.totalAdults} adult${open.totalAdults === 1 ? '' : 's'}${open.totalChildren ? `, ${open.totalChildren} child${open.totalChildren === 1 ? '' : 'ren'}` : ''}`} />
              <div>
                <dt className="text-xs text-ink-500">Total</dt>
                <dd className="font-semibold text-ink-900">
                  <Money amount={open.totalAmount} />
                </dd>
              </div>
            </dl>
            <div>
              <p className="mb-1 text-xs text-ink-500">Rooms</p>
              <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100">
                {open.rooms.map((x) => (
                  <li key={x.roomId} className="flex justify-between px-3 py-2">
                    <span className="font-medium text-ink-900">Room {x.roomNumber}</span>
                    <span className="text-ink-500">
                      {x.adults} adult{x.adults === 1 ? '' : 's'}
                      {x.children > 0 && `, ${x.children} child${x.children === 1 ? '' : 'ren'}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            {open.status === 'pending' && <p className="text-amber-800">Waiting for the guest’s payment. Unpaid holds are released after 10 minutes.</p>}
          </div>
        </Modal>
      )}

      <ConfirmDialog
        open={confirming && open !== null}
        danger
        loading={busy}
        title="Cancel this reservation for the guest?"
        confirmLabel="Cancel reservation"
        cancelLabel="Keep it"
        onConfirm={cancel}
        onCancel={() => setConfirming(false)}
        message={
          open && (
            <div className="space-y-3">
              <p>
                Reservation {open.reference} of {open.guest.name} is cancelled and its rooms are released. Because the hotel cancels, the guest
                gets a <strong>full refund</strong> of <Money amount={open.totalAmount} /> and is notified. This cannot be undone.
              </p>
              <label className="block space-y-1">
                <span className="text-sm font-medium text-ink-700">Reason for the guest (optional)</span>
                <input
                  suppressHydrationWarning
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                  className="block w-full rounded-lg border border-ink-200 px-3 py-2 text-sm"
                  placeholder="e.g. Water damage in the room"
                />
              </label>
            </div>
          )
        }
      />
    </>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="font-semibold break-words text-ink-900">{value}</dd>
    </div>
  );
}
