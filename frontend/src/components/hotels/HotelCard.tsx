import Link from 'next/link';
import type { ReactNode } from 'react';
import { Money } from '@/components/ui/Money';
import { cn } from '@/lib/cn';
import { cityLabel } from '@/lib/hotels';
import { RatingBadge, Stars } from './Stars';

/**
 * A hotel in a list (Member 4, shared): photo, name, stars, rating, city, "from $X / night" and
 * a link to /hotels/[id]. Works in server and client components (no hooks).
 *
 * Used by hotel search, Youssef K.'s "hotels for this city group" and the favourites page:
 *   <HotelCard id={h.id} name={h.name} city={h.city} starRating={h.starRating}
 *              averageRating={h.averageRating} photo={h.photo} pricePerNight={95} />
 * Only `id` and `name` are required; leave out what you don't have (no photo -> a placeholder).
 * Pass `href` to keep dates in the link (see hotelHref() in lib/hotels).
 */
export function HotelCard({
  id,
  name,
  city,
  country,
  address,
  starRating,
  averageRating,
  reviewCount,
  photo,
  pricePerNight,
  priceNote = '/ night',
  amenities,
  href,
  unavailable,
  actions,
  className,
}: {
  id: string;
  name: string;
  /** City id ("cairo") or name ("Cairo") */
  city?: string;
  country?: string;
  address?: string;
  starRating?: number;
  averageRating?: number | null;
  reviewCount?: number;
  photo?: string;
  /** Shown as "from $X / night" */
  pricePerNight?: number;
  priceNote?: string;
  amenities?: string[];
  href?: string;
  /** e.g. a saved hotel that was deactivated: greyed out, no link */
  unavailable?: boolean;
  /** Extra buttons (e.g. a favourite toggle), shown next to the price */
  actions?: ReactNode;
  className?: string;
}) {
  const link = href ?? `/hotels/${id}`;
  const place = [city ? cityLabel(city) : null, country].filter(Boolean).join(', ');
  const Title = unavailable ? 'span' : Link;

  return (
    <article
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-xl border border-ink-100 bg-white shadow-[0_1px_2px_rgb(16_24_56/0.04)] transition-shadow sm:flex-row',
        !unavailable && 'hover:shadow-md',
        unavailable && 'opacity-60',
        className,
      )}
    >
      <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-ink-50 sm:aspect-auto sm:h-auto sm:w-56">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        ) : (
          <div aria-hidden className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-brand-100 to-ink-100">
            <span className="font-display text-4xl font-bold text-ink-300">{name.slice(0, 1)}</span>
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:flex-row sm:items-stretch sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          {starRating !== undefined && <Stars count={starRating} className="text-sm" />}
          <h3 className="text-lg leading-snug font-semibold text-ink-900">
            <Title href={link} className={unavailable ? undefined : 'after:absolute after:inset-0 hover:text-brand-700 focus:outline-none'}>
              {name}
            </Title>
          </h3>
          {(place || address) && (
            <p className="truncate text-sm text-ink-500">{[address, place].filter(Boolean).join(' · ')}</p>
          )}
          {averageRating !== undefined && <RatingBadge rating={averageRating} count={reviewCount} />}
          {amenities && amenities.length > 0 && (
            <ul className="flex flex-wrap gap-1.5 pt-1" aria-label="Amenities">
              {amenities.slice(0, 4).map((a) => (
                <li key={a} className="rounded-full bg-ink-50 px-2 py-0.5 text-xs text-ink-700 capitalize">
                  {a}
                </li>
              ))}
            </ul>
          )}
          {unavailable && <p className="text-sm font-medium text-ink-700">No longer available</p>}
        </div>

        {(pricePerNight !== undefined || actions) && (
          <div className="relative z-10 flex shrink-0 items-end justify-between gap-3 sm:flex-col sm:items-end sm:justify-end sm:text-right">
            {pricePerNight !== undefined && (
              <p className="text-sm text-ink-500">
                from <Money amount={pricePerNight} className="font-display text-xl font-bold text-ink-900" />{' '}
                <span className="whitespace-nowrap">{priceNote}</span>
              </p>
            )}
            {actions && <div className="flex gap-2">{actions}</div>}
          </div>
        )}
      </div>
    </article>
  );
}
