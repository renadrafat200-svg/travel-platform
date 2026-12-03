export type FavouriteType = 'hotel' | 'itinerary' | 'post';

/** One row of GET /api/favourites */
export interface Favourite {
  type: FavouriteType;
  id: string;
  savedAt: string;
  /** false when the hotel was deactivated, or the itinerary/post became private, hidden or a draft */
  available: boolean;
  title: string | null;
  url: string;
  // hotel
  city?: string;
  starRating?: number;
  averageRating?: number | null;
  // itinerary
  countries?: string[];
  days?: number;
  // post
  tags?: string[];
  likeCount?: number;
}

export const FAVOURITE_LABELS: Record<FavouriteType, string> = { hotel: 'Hotel', itinerary: 'Itinerary', post: 'Blog post' };

/** The frontend page of a saved thing (the API answers with backend URLs) */
export function favouriteHref(type: FavouriteType, id: string): string {
  return { hotel: `/hotels/${id}`, itinerary: `/itineraries/${id}`, post: `/blog/${id}` }[type];
}
