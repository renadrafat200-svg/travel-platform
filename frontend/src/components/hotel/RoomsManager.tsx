'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ClientPager, usePaged } from '@/components/ui/ClientPager';
import { DataTable } from '@/components/ui/DataTable';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Money } from '@/components/ui/Money';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { ROOM_TYPE_LABELS, type Room } from '@/lib/hotels';
import { RoomFormModal } from './RoomForm';

type Action = { kind: 'deactivate' | 'reactivate' | 'delete'; room: Room };

/**
 * HTL-03 / HTL-05 / HTL-06: the hotel's rooms with add, edit, deactivate / reactivate and delete.
 * Deactivating is refused while the room has a confirmed or pending reservation; deleting is only
 * possible for a room that was never reserved (the backend says why when it refuses).
 */
export function RoomsManager({ hotelId, rooms }: { hotelId: string; rooms: Room[] }) {
  const roomPage = usePaged(rooms); // GEN-05: 10 rooms per page
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Room | 'new' | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (!action) return;
    setBusy(true);
    const { kind, room } = action;
    try {
      if (kind === 'delete') await apiClient(`/hotels/${hotelId}/rooms/${room.id}`, { method: 'DELETE' });
      else await apiClient(`/hotels/${hotelId}/rooms/${room.id}/${kind}`, { method: 'PATCH' });
      toast.success(
        kind === 'delete' ? `Room ${room.roomNumber} deleted` : kind === 'deactivate' ? `Room ${room.roomNumber} deactivated` : `Room ${room.roomNumber} is active again`,
      );
      setAction(null);
      router.refresh();
    } catch (err) {
      toast.error(messageOf(err));
      setAction(null);
    } finally {
      setBusy(false);
    }
  };

  const dialog = action && {
    deactivate: {
      title: `Deactivate room ${action.room.roomNumber}?`,
      message: 'Travellers will not find or book it until you reactivate it. Rooms with a confirmed or pending reservation cannot be deactivated.',
      confirm: 'Deactivate',
      danger: true,
    },
    reactivate: {
      title: `Reactivate room ${action.room.roomNumber}?`,
      message: 'Travellers can find and book it again on its bookable dates.',
      confirm: 'Reactivate',
      danger: false,
    },
    delete: {
      title: `Delete room ${action.room.roomNumber}?`,
      message: 'The room, its bookable dates and its blocks are deleted for good. Only rooms that were never reserved can be deleted; otherwise deactivate it.',
      confirm: 'Delete room',
      danger: true,
    },
  }[action.kind];

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing('new')}>+ Add room</Button>
      </div>

      <DataTable<Room>
        rows={roomPage.pageItems}
        rowKey={(r) => r.id}
        empty="No rooms yet. Add your first room."
        columns={[
          {
            key: 'no',
            header: 'Room',
            cell: (r) => (
              <Link href={`/hotel/rooms/${r.id}`} className="font-semibold text-brand-700 hover:underline">
                {r.roomNumber}
              </Link>
            ),
          },
          { key: 'type', header: 'Type', cell: (r) => ROOM_TYPE_LABELS[r.type] },
          { key: 'beds', header: 'Beds', cell: (r) => r.beds },
          { key: 'occ', header: 'Max guests', cell: (r) => r.maxOccupancy },
          { key: 'price', header: 'Per night', cell: (r) => <Money amount={r.pricePerNight} /> },
          { key: 'st', header: 'Status', cell: (r) => <StatusBadge status={r.isActive ? 'active' : 'inactive'} /> },
          {
            key: 'act',
            header: <span className="sr-only">Actions</span>,
            cell: (r) => (
              <div className="flex flex-wrap justify-end gap-1">
                <Link href={`/hotel/rooms/${r.id}`} className="rounded-md px-2 py-1 text-sm font-medium text-brand-700 hover:bg-brand-50">
                  Dates
                </Link>
                <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAction({ kind: r.isActive ? 'deactivate' : 'reactivate', room: r })}>
                  {r.isActive ? 'Deactivate' : 'Reactivate'}
                </Button>
                <Button size="sm" variant="ghost" className="text-red-700" onClick={() => setAction({ kind: 'delete', room: r })}>
                  Delete
                </Button>
              </div>
            ),
          },
        ]}
      />
      <ClientPager page={roomPage.page} totalPages={roomPage.totalPages} onChange={roomPage.setPage} />

      {editing && (
        <RoomFormModal
          key={editing === 'new' ? 'new' : editing.id}
          hotelId={hotelId}
          room={editing === 'new' ? undefined : editing}
          open
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            const isNew = editing === 'new';
            setEditing(null);
            if (isNew) {
              toast.success(`Room ${saved.roomNumber} added. Now add the dates it can be booked.`);
              router.push(`/hotel/rooms/${saved.id}`);
            } else {
              toast.success(`Room ${saved.roomNumber} saved`);
              router.refresh();
            }
          }}
        />
      )}

      {dialog && (
        <ConfirmDialog
          open
          title={dialog.title}
          message={dialog.message}
          confirmLabel={dialog.confirm}
          danger={dialog.danger}
          loading={busy}
          onConfirm={run}
          onCancel={() => setAction(null)}
        />
      )}
    </>
  );
}
