'use client';

import { ButtonLink } from '@/components/ui/Button';
import { Money } from '@/components/ui/Money';
import { formatDate } from '@/lib/format';
import { LIMITS, daysLabel, type Itinerary } from '@/lib/itineraries';
import { DayEditor, DayFields } from './DayEditor';
import { DetailsForm } from './DetailsForm';
import { EditorProvider, useEditor } from './EditorContext';
import { TransportCosts } from './TransportCosts';

/**
 * The itinerary editor (Member 7, Client Components): trip details, days (add, edit, delete,
 * reorder), activities with images, budget entries and transport between cities.
 * Every change is sent at once and the backend answers with the whole updated itinerary.
 */
export function ItineraryEditor({ initial }: { initial: Itinerary }) {
  return (
    <EditorProvider initial={initial}>
      <EditorBody />
    </EditorProvider>
  );
}

function Panel({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4 rounded-xl border border-ink-100 bg-white p-4 shadow-[0_1px_2px_rgb(16_24_56/0.04)] sm:p-5">
      <div>
        <h2 id={id} className="text-xl font-bold text-ink-900">{title}</h2>
        {description && <p className="text-sm text-ink-500">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function EditorBody() {
  const { itinerary, save } = useEditor();
  const { days } = itinerary;
  const full = days.length >= LIMITS.days;
  const lastCity = days[days.length - 1]?.city ?? '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold break-words text-ink-900">{itinerary.title}</h1>
          <p className="mt-1 text-sm text-ink-500">
            {formatDate(itinerary.startDate)}
            {days.length > 1 && <> – {formatDate(itinerary.endDate)}</>} · {daysLabel(days.length)}
            {itinerary.budget.total !== null && (
              <> · <Money amount={itinerary.budget.total} currency={itinerary.budget.currency} className="font-medium text-ink-800" /></>
            )}
          </p>
        </div>
        <ButtonLink href={`/account/itineraries/${itinerary.id}`} variant="secondary">Done</ButtonLink>
      </div>

      <Panel id="ed-details" title="Trip details">
        <DetailsForm />
      </Panel>

      <section aria-labelledby="ed-days" className="space-y-4">
        <div>
          <h2 id="ed-days" className="text-xl font-bold text-ink-900">Days</h2>
          <p className="text-sm text-ink-500">Each day has a city. Use ↑ and ↓ to change the order; the dates follow.</p>
        </div>
        {days.map((day, i) => (
          <DayEditor key={day.id} day={day} isFirst={i === 0} isLast={i === days.length - 1} />
        ))}
      </section>

      <Panel id="ed-add-day" title={`Add day ${days.length + 1}`} description={full ? undefined : 'It is added at the end of the trip.'}>
        {full ? (
          <p className="text-sm text-ink-500">An itinerary can have at most {LIMITS.days} days.</p>
        ) : (
          // key: start the next "add day" form with the last day's city
          <DayFields
            key={`${days.length}-${lastCity}`}
            idPrefix="new-day"
            initialCity={lastCity}
            submitLabel="Add day"
            onSubmit={(city, notes) =>
              save(`/itineraries/${itinerary.id}/days`, { method: 'POST', json: { city, ...(notes && { notes }) } }, `Day ${days.length + 1} added`)
            }
          />
        )}
      </Panel>

      <Panel id="ed-transport" title="Travel between cities" description="Flights, trains or buses from one city to the next. Each cost counts on one day.">
        <TransportCosts />
      </Panel>

      <div className="flex justify-end">
        <ButtonLink href={`/account/itineraries/${itinerary.id}`}>See the itinerary and its budget</ButtonLink>
      </div>
    </div>
  );
}
