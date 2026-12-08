/** Shapes of the review endpoints (Member 5, Omar). See Swagger, tag "Reviews". */
export interface Review {
  id: string;
  hotelId: string;
  bookingId: string;
  rating: number;
  comment: string | null;
  author: { id: string; name: string };
  createdAt: string;
  editedAt: string | null;
  reply: { text: string; from: string; createdAt: string; editedAt: string | null } | null;
  /** only in GET /reviews/mine */
  isHidden?: boolean;
}

export interface HotelReviewsPage {
  hotelId: string;
  hotelName: string;
  averageRating: number | null;
  ratingCount: number;
  reviews: { items: Review[]; total: number; page: number; limit: number; totalPages: number };
}

export const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
