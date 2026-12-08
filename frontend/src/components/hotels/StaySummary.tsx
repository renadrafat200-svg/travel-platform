import { Money } from '@/components/ui/Money';
import { formatDate } from '@/lib/format';
import { ROOM_TYPE_LABELS, type RoomType } from '@/lib/hotels';

export interface SummaryRoom {
  roomNumber: string;
  type: RoomType;
  adults: number;
  children: number;
  pricePerNight: number;
  amount: number;
}

/** "nights × price per room" and the total, used on the booking page and reservation details */
export function StaySummary({
  hotelName,
  checkIn,
  checkOut,
  checkInTime,
  checkOutTime,
  nights,
  rooms,
  total,
}: {
  hotelName: string;
  checkIn: string;
  checkOut: string;
  checkInTime?: string;
  checkOutTime?: string;
  nights: number;
  rooms: SummaryRoom[];
  total: number;
}) {
  return (
    <div className="space-y-4">
      <div>
        <p className="font-display text-xl font-bold text-ink-900">{hotelName}</p>
        <dl className="mt-2 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-ink-500">Check-in</dt>
            <dd className="font-semibold text-ink-900">
              {formatDate(checkIn)}
              {checkInTime && <span className="font-normal text-ink-500"> from {checkInTime}</span>}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Check-out</dt>
            <dd className="font-semibold text-ink-900">
              {formatDate(checkOut)}
              {checkOutTime && <span className="font-normal text-ink-500"> until {checkOutTime}</span>}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Nights</dt>
            <dd className="font-semibold text-ink-900">{nights}</dd>
          </div>
        </dl>
      </div>

      <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100">
        {rooms.map((r) => (
          <li key={r.roomNumber} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium text-ink-900">
                {ROOM_TYPE_LABELS[r.type]} room {r.roomNumber}
              </p>
              <p className="text-sm text-ink-500">
                {r.adults} adult{r.adults === 1 ? '' : 's'}
                {r.children > 0 && `, ${r.children} child${r.children === 1 ? '' : 'ren'}`}
              </p>
            </div>
            <p className="text-sm text-ink-700 sm:text-right">
              {nights} × <Money amount={r.pricePerNight} /> = <Money amount={r.amount} className="font-semibold text-ink-900" />
            </p>
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between rounded-lg bg-ink-50 px-4 py-3">
        <span className="font-medium text-ink-900">Total</span>
        <Money amount={total} className="font-display text-2xl font-bold text-ink-900" />
      </div>
    </div>
  );
}
