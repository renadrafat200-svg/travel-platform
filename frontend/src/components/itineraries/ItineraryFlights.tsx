'use client';

import { useState, type FormEvent } from 'react';
import { FlightCard } from '@/components/flights/FlightCard';
import { AirportPicker } from '@/components/pickers';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field, Select } from '@/components/ui/Field';
import { Alert, EmptyState } from '@/components/ui/States';
import { apiClient } from '@/lib/api/client';
import { messageOf } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { CABIN_CLASSES, CABIN_LABELS, bookingHref, type CabinClass, type FlightResult } from '@/lib/flights';
import { cityLabel } from '@/lib/hotels';
import type { ItineraryFlights as FlightsResult } from '@/lib/itineraries';

type TripType = 'round_trip' | 'one_way';

/**
 * ITN-26: flights from an airport I pick to the city of day 1. A round trip comes back on the
 * last day. "Book" opens Nadeen's flight booking flow (bookingHref).
 */
export function ItineraryFlights({ itineraryId, hasDays }: { itineraryId: string; hasDays: boolean }) {
  const [from, setFrom] = useState('');
  const [tripType, setTripType] = useState<TripType>('round_trip');
  const [adults, setAdults] = useState('1');
  const [cabinClass, setCabinClass] = useState<CabinClass>('economy');
  const [result, setResult] = useState<FlightsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Round trip: the chosen outbound and return flights, per destination airport */
  const [chosen, setChosen] = useState<Record<string, { outbound?: string; back?: string }>>({});

  if (!hasDays) return <p className="text-sm text-ink-500">Add days to your itinerary to look for flights.</p>;

  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (!from) return setError('Choose the airport you fly from');
    setBusy(true);
    setError(null);
    try {
      setResult(
        await apiClient<FlightsResult>(`/itineraries/${itineraryId}/flights`, {
          query: { from, tripType, adults: Number(adults), cabinClass, limit: 5 },
        }),
      );
      setChosen({});
    } catch (err) {
      setError(messageOf(err));
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  const passengers = { adults: result?.results[0]?.passengers.adults ?? Number(adults), children: 0, infants: 0 };
  const priceOf = (f: FlightResult) => ({ total: f.pricing.totalPrice, currency: f.pricing.currency });

  return (
    <div className="space-y-4">
      <form onSubmit={search} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
        <Field label="From" htmlFor="flights-from">
          <AirportPicker id="flights-from" value={from} onChange={setFrom} />
        </Field>
        <Field label="Trip" htmlFor="flights-trip">
          <Select
            id="flights-trip"
            value={tripType}
            onChange={(e) => setTripType(e.target.value as TripType)}
            options={[
              { value: 'round_trip', label: 'Round trip' },
              { value: 'one_way', label: 'One way' },
            ]}
          />
        </Field>
        <Field label="Adults" htmlFor="flights-adults">
          <Select
            id="flights-adults"
            value={adults}
            onChange={(e) => setAdults(e.target.value)}
            options={Array.from({ length: 9 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
          />
        </Field>
        <Field label="Cabin" htmlFor="flights-cabin">
          <Select
            id="flights-cabin"
            value={cabinClass}
            onChange={(e) => setCabinClass(e.target.value as CabinClass)}
            options={CABIN_CLASSES.map((c) => ({ value: c, label: CABIN_LABELS[c] }))}
          />
        </Field>
        <Button type="submit" loading={busy} className="sm:col-span-2 lg:col-span-1">Find flights</Button>
      </form>

      {error && <Alert kind="error">{error}</Alert>}

      {result && (
        <div className="space-y-6">
          <p className="text-sm text-ink-500">
            {result.from} → {cityLabel(result.destinationCity)} on {formatDate(result.departureDate)}
            {result.returnDate && <>, back on {formatDate(result.returnDate)}</>}.
          </p>
          {result.results.map((r) => {
            const pick = chosen[r.to] ?? {};
            const roundTrip = r.tripType === 'round_trip';
            const outboundItems = r.outbound.items;
            const returnItems = r.return?.items ?? [];
            const ready = roundTrip ? pick.outbound && pick.back : false;
            return (
              <section key={r.to} className="space-y-3">
                <h3 className="font-semibold text-ink-900">
                  To {r.to} <span className="font-normal text-ink-500">· {r.airport}</span>
                </h3>
                {outboundItems.length === 0 ? (
                  <EmptyState title="No flights on this day" message={r.message ?? 'Try another airport or date.'} />
                ) : (
                  <>
                    {roundTrip && <p className="text-sm font-medium text-ink-700">1. Choose your flight there</p>}
                    <ul className="space-y-3">
                      {outboundItems.map((f) => (
                        <li key={f.id}>
                          <FlightCard
                            flight={f}
                            price={priceOf(f)}
                            selected={pick.outbound === f.id}
                            actions={
                              roundTrip ? (
                                <Button
                                  size="sm"
                                  variant={pick.outbound === f.id ? 'primary' : 'secondary'}
                                  onClick={() => setChosen((c) => ({ ...c, [r.to]: { ...pick, outbound: f.id } }))}
                                >
                                  {pick.outbound === f.id ? 'Chosen' : 'Choose'}
                                </Button>
                              ) : (
                                <ButtonLink size="sm" href={bookingHref({ outbound: f.id, cabinClass: r.cabinClass, ...passengers })}>
                                  Book
                                </ButtonLink>
                              )
                            }
                          />
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {roundTrip && outboundItems.length > 0 && (
                  <>
                    <p className="text-sm font-medium text-ink-700">2. Choose your flight back</p>
                    {returnItems.length === 0 ? (
                      <EmptyState title="No return flights on the last day" message="Search one way, or change the last day of your trip." />
                    ) : (
                      <ul className="space-y-3">
                        {returnItems.map((f) => (
                          <li key={f.id}>
                            <FlightCard
                              flight={f}
                              price={priceOf(f)}
                              selected={pick.back === f.id}
                              actions={
                                <Button
                                  size="sm"
                                  variant={pick.back === f.id ? 'primary' : 'secondary'}
                                  onClick={() => setChosen((c) => ({ ...c, [r.to]: { ...pick, back: f.id } }))}
                                >
                                  {pick.back === f.id ? 'Chosen' : 'Choose'}
                                </Button>
                              }
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="flex justify-end">
                      {ready ? (
                        <ButtonLink
                          href={bookingHref({ outbound: pick.outbound!, returnFlight: pick.back!, cabinClass: r.cabinClass, ...passengers })}
                        >
                          Book these flights
                        </ButtonLink>
                      ) : (
                        <Button disabled>Book these flights</Button>
                      )}
                    </div>
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
