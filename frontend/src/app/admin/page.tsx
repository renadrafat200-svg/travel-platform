import type { Metadata } from 'next';
import { FilterBar, FilterInput } from '@/components/admin/FilterBar';
import { one, type SearchParams } from '@/components/admin/types';
import { PageHeader } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/States';
import { apiServer } from '@/lib/api/server';
import { ApiError } from '@/lib/api/types';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';

export const metadata: Metadata = { title: 'Admin analytics', robots: { index: false } };

interface Analytics {
  period: { from: string; to: string };
  users: { total: number; newInPeriod: number; emailVerified: number; byRole: Record<string, number>; byStatus: Record<string, number> };
  bookings: {
    flights: { total: number; paid: number; byStatus: Record<string, number> };
    hotels: { total: number; paid: number; byStatus: Record<string, number> };
    cancellationRate: number;
    perDay: { date: string; flights: number; hotels: number; total: number }[];
  };
  revenue: { payments: number; gross: number; refunded: number; net: number; refundsPending: number };
  top: {
    flightDestinations: { name: string; bookings: number }[];
    hotelCities: { name: string; bookings: number }[];
    hotels: { name: string; bookings: number; revenue?: number }[];
    airlines: { name: string; iataCode: string | null; bookings: number }[];
  };
  content: {
    itineraries: number; publicItineraries: number; publishedPosts: number; comments: number; reviews: number;
    averageReviewRating: number | null; openReports: number;
  };
  generatedAt: string;
}

/** Bonus (Member 1, Judy): analytics dashboard. Dynamic SSR, admins only (the layout checks). */
export default async function AdminAnalyticsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const from = one(sp.from);
  const to = one(sp.to);
  let data: Analytics;
  try {
    data = await apiServer<Analytics>('/admin/analytics', { query: { from, to } });
  } catch (err) {
    return (
      <>
        <PageHeader title="Analytics" />
        <ErrorState message={err instanceof ApiError ? err.message : 'Could not load the analytics.'} />
      </>
    );
  }
  const maxDay = Math.max(1, ...data.bookings.perDay.map((d) => d.total));
  // The backend already sends a percentage (0–100)
  const pct = (n: number) => `${n}%`;

  return (
    <>
      <PageHeader
        title="Analytics"
        description={`${formatDate(data.period.from)} – ${formatDate(data.period.to)} · updated ${formatDateTime(data.generatedAt)}`}
      />
      <FilterBar action="/admin" resetHref="/admin">
        <FilterInput label="From" name="from" type="date" defaultValue={from} />
        <FilterInput label="To" name="to" type="date" defaultValue={to} />
      </FilterBar>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Users" value={data.users.total} note={`${data.users.newInPeriod} new in this period`} />
        <Stat label="Flight bookings" value={data.bookings.flights.total} note={`${data.bookings.flights.paid} paid`} />
        <Stat label="Hotel bookings" value={data.bookings.hotels.total} note={`${data.bookings.hotels.paid} paid`} />
        <Stat label="Cancellation rate" value={pct(data.bookings.cancellationRate)} />
        <Stat label="Revenue (gross)" value={formatMoney(data.revenue.gross)} note={`${data.revenue.payments} payments`} />
        <Stat label="Refunded" value={formatMoney(data.revenue.refunded)} note={`${formatMoney(data.revenue.refundsPending)} pending`} />
        <Stat label="Net revenue" value={formatMoney(data.revenue.net)} />
        <Stat label="Open reports" value={data.content.openReports} href="/admin/reports" />
      </div>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Bookings per day</h2>
          <p className="flex gap-3 text-xs text-slate-600">
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-brand-600" /> Flights</span>
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Hotels</span>
          </p>
        </div>
        {data.bookings.perDay.every((d) => d.total === 0) && (
          <p className="mt-4 text-sm text-slate-500">No bookings in this period.</p>
        )}
        <div className="mt-4 flex h-40 items-end gap-px overflow-x-auto" role="img" aria-label="Bookings per day chart">
          {data.bookings.perDay.map((d) => (
            <div key={d.date} className="flex h-full min-w-1.5 flex-1 flex-col justify-end" title={`${formatDate(d.date)}: ${d.flights} flights, ${d.hotels} hotels`}>
              <div className="bg-amber-500" style={{ height: `${(d.hotels / maxDay) * 100}%` }} />
              <div className="bg-brand-600" style={{ height: `${(d.flights / maxDay) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-slate-500">
          <span>{formatDate(data.period.from)}</span>
          <span>max {maxDay} / day</span>
          <span>{formatDate(data.period.to)}</span>
        </div>
      </section>

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <TopList title="Top flight destinations" rows={data.top.flightDestinations.map((r) => [r.name, `${r.bookings}`])} />
        <TopList title="Top airlines" rows={data.top.airlines.map((r) => [r.iataCode ? `${r.name} (${r.iataCode})` : r.name, `${r.bookings}`])} />
        <TopList title="Top hotel cities" rows={data.top.hotelCities.map((r) => [r.name, `${r.bookings}`])} />
        <TopList title="Top hotels" rows={data.top.hotels.map((r) => [r.name, `${r.bookings} · ${formatMoney(r.revenue ?? 0)}`])} />
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Breakdown title="Users by role" data={data.users.byRole} extra={[['Email confirmed', data.users.emailVerified]]} />
        <Breakdown title="Flight bookings by status" data={data.bookings.flights.byStatus} />
        <Breakdown title="Hotel bookings by status" data={data.bookings.hotels.byStatus} />
      </div>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Community</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Itineraries', data.content.itineraries],
            ['Public itineraries', data.content.publicItineraries],
            ['Published posts', data.content.publishedPosts],
            ['Comments', data.content.comments],
            ['Reviews', data.content.reviews],
            ['Average rating', data.content.averageReviewRating ?? '–'],
          ].map(([k, v]) => (
            <div key={k as string}>
              <dt className="text-slate-500">{k}</dt>
              <dd className="text-lg font-semibold text-slate-900">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}

function Stat({ label, value, note, href }: { label: string; value: string | number; note?: string; href?: string }) {
  const body = (
    <>
      <p className="text-xs font-medium text-slate-500 uppercase">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{value}</p>
      {note && <p className="mt-0.5 text-xs text-slate-500">{note}</p>}
    </>
  );
  const cls = 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';
  return href ? <a href={href} className={`${cls} hover:border-brand-300`}>{body}</a> : <div className={cls}>{body}</div>;
}

function TopList({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No bookings in this period.</p>
      ) : (
        <ol className="mt-3 space-y-1.5 text-sm">
          {rows.map(([name, n], i) => (
            <li key={`${name}-${i}`} className="flex justify-between gap-2">
              <span className="truncate text-slate-800">{i + 1}. {name}</span>
              <span className="shrink-0 text-slate-500 tabular-nums">{n}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Breakdown({ title, data, extra = [] }: { title: string; data: Record<string, number>; extra?: [string, number][] }) {
  const rows = [...Object.entries(data), ...extra];
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">Nothing yet.</p>
      ) : (
        <dl className="mt-3 space-y-1.5 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between">
              <dt className="text-slate-700 capitalize">{k.replace(/_/g, ' ')}</dt>
              <dd className="font-medium text-slate-900 tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
