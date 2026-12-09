import { Money } from '@/components/ui/Money';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatDate } from '@/lib/format';
import { cityLabel } from '@/lib/hotels';
import {
  CATEGORY_LABELS,
  TRANSPORT_LABELS,
  dayAmountsByCurrency,
  type AttachedBooking,
  type CityGroup,
  type Itinerary,
  type ItineraryDay,
} from '@/lib/itineraries';

/**
 * Read-only days of an itinerary: date, city, notes, activities, budget entries, transport
 * between cities and (owner only) the attached bookings that cover the day.
 * No hooks, so it renders in server pages (the ISR public page and the private view).
 */
export function DaysView({ itinerary, bookings = [] }: { itinerary: Itinerary; bookings?: AttachedBooking[] }) {
  if (itinerary.days.length === 0) {
    return <p className="rounded-xl border border-dashed border-ink-200 bg-white px-5 py-8 text-center text-sm text-ink-500">No days yet.</p>;
  }
  return (
    <ol className="space-y-4">
      {itinerary.days.map((day) => (
        <li key={day.id}>
          <DayCard
            day={day}
            currency={itinerary.budget.currency}
            transport={itinerary.transportCosts.filter((t) => t.dayId === day.id)}
            bookings={bookings.filter((b) => b.dayNumbers.includes(day.dayNumber))}
          />
        </li>
      ))}
    </ol>
  );
}

function DayCard({
  day,
  currency,
  transport,
  bookings,
}: {
  day: ItineraryDay;
  currency: string;
  transport: Itinerary['transportCosts'];
  bookings: AttachedBooking[];
}) {
  const raw = dayAmountsByCurrency(day, transport);
  return (
    <article className="overflow-hidden rounded-xl border border-ink-100 bg-white shadow-[0_1px_2px_rgb(16_24_56/0.04)]">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-ink-100 bg-ink-50/60 px-4 py-3 sm:px-5">
        <h3 className="text-base font-semibold text-ink-900">
          Day {day.dayNumber} · {day.cityName}
        </h3>
        <p className="text-sm text-ink-500">
          <time dateTime={day.date}>{formatDate(day.date)}</time>
          {day.total !== null ? (
            <> · <Money amount={day.total} currency={currency} className="font-semibold text-ink-800" /></>
          ) : raw.length > 0 ? (
            <> · {raw.map((r) => <Money key={r.currency} amount={r.amount} currency={r.currency} className="ml-1" />)}</>
          ) : null}
        </p>
      </header>

      <div className="space-y-4 px-4 py-4 sm:px-5">
        {day.notes && <p className="text-sm whitespace-pre-line break-words text-ink-700">{day.notes}</p>}

        {day.activities.length > 0 && (
          <section>
            <h4 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Activities</h4>
            <ul className="mt-2 space-y-3">
              {day.activities.map((a) => (
                <li key={a.id} className="flex gap-3">
                  <span className="w-12 shrink-0 pt-0.5 text-sm font-semibold text-brand-700 tabular-nums">{a.time ?? '—'}</span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                      <span className="font-medium break-words text-ink-900">{a.name}</span>
                      {a.cost !== null && a.currency && <Money amount={a.cost} currency={a.currency} className="text-ink-700" />}
                    </p>
                    {a.description && <p className="mt-0.5 text-sm whitespace-pre-line break-words text-ink-500">{a.description}</p>}
                    {a.images.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {a.images.map((img) => (
                          <a key={img.id} href={img.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={img.url} alt={a.name} loading="lazy" className="h-20 w-20 object-cover sm:h-24 sm:w-24" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {day.budgets.length > 0 && (
          <section>
            <h4 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Budget</h4>
            <ul className="mt-2 divide-y divide-ink-100 text-sm">
              {day.budgets.map((b) => (
                <li key={b.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
                  <span className="text-ink-700">
                    {CATEGORY_LABELS[b.category]}
                    {b.note && <span className="text-ink-500"> · {b.note}</span>}
                  </span>
                  <Money amount={b.amount} currency={b.currency} className="text-ink-800" />
                </li>
              ))}
            </ul>
          </section>
        )}

        {transport.length > 0 && (
          <section>
            <h4 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Travel between cities</h4>
            <ul className="mt-2 divide-y divide-ink-100 text-sm">
              {transport.map((t) => (
                <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
                  <span className="text-ink-700">
                    {TRANSPORT_LABELS[t.mode]}: {cityLabel(t.fromCity)} → {cityLabel(t.toCity)}
                    {t.note && <span className="text-ink-500"> · {t.note}</span>}
                  </span>
                  <Money amount={t.amount} currency={t.currency} className="text-ink-800" />
                </li>
              ))}
            </ul>
          </section>
        )}

        {bookings.length > 0 && (
          <section>
            <h4 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">My bookings</h4>
            <ul className="mt-2 space-y-1.5 text-sm">
              {bookings.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-2 text-ink-700">
                  <span aria-hidden>{b.bookingType === 'flight' ? '✈' : '🏨'}</span>
                  <span className="break-words">{b.booking?.title ?? 'Booking no longer available'}</span>
                  {b.booking && <StatusBadge status={b.booking.status} />}
                </li>
              ))}
            </ul>
          </section>
        )}

        {!day.notes && day.activities.length === 0 && day.budgets.length === 0 && transport.length === 0 && bookings.length === 0 && (
          <p className="text-sm text-ink-500">Nothing planned for this day yet.</p>
        )}
      </div>
    </article>
  );
}

/** ITN-09: the city groups with their dates and subtotal */
export function CityGroupsView({ groups, currency }: { groups: CityGroup[]; currency: string }) {
  if (groups.length === 0) return null;
  return (
    <ol className="grid gap-3 sm:grid-cols-2">
      {groups.map((g) => (
        <li key={g.groupNumber} className="rounded-xl border border-ink-100 bg-white p-4 shadow-[0_1px_2px_rgb(16_24_56/0.04)]">
          <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">
            {g.firstDay === g.lastDay ? `Day ${g.firstDay}` : `Days ${g.firstDay}–${g.lastDay}`}
          </p>
          <p className="mt-0.5 font-semibold text-ink-900">{g.cityName}</p>
          <p className="text-sm text-ink-500">
            {formatDate(g.startDate)}
            {g.dayCount > 1 && <> – {formatDate(g.endDate)}</>} · {g.dayCount} {g.dayCount === 1 ? 'day' : 'days'}
          </p>
          <p className="mt-2 text-sm text-ink-700">
            Subtotal:{' '}
            {g.subtotal !== null ? (
              <Money amount={g.subtotal} currency={currency} className="font-semibold text-ink-900" />
            ) : (
              <span className="text-ink-500">needs exchange rates</span>
            )}
          </p>
        </li>
      ))}
    </ol>
  );
}
