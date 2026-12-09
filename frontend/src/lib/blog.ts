/** Shapes of the blog endpoints (Member 5, Omar). See Swagger, tag "Blog". */
export interface Author {
  id: string;
  name: string;
}

export interface PostListItem {
  id: string;
  title: string;
  excerpt: string;
  author: Author;
  date: string;
  tags: string[];
  coverImage: string | null;
  likeCount: number;
  commentCount: number;
  /** only in GET /posts/mine */
  status?: 'draft' | 'published';
  isHidden?: boolean;
  updatedAt?: string;
}

export interface Comment {
  id: string;
  postId: string;
  body: string;
  author: Author;
  createdAt: string;
  editedAt: string | null;
}

export interface AttachedItinerary {
  id: string;
  title: string;
  countries: string[];
  cities: string[];
  startDate: string;
  endDate: string;
  days: number;
}

export interface Post {
  id: string;
  title: string;
  body: string;
  author: Author;
  date: string;
  updatedAt: string;
  tags: string[];
  images: { id: string; url: string }[];
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  itinerary: AttachedItinerary | null;
  status?: 'draft' | 'published';
  isHidden?: boolean;
  comments: Comment[];
}

export interface AuthorPage {
  id: string;
  name: string;
  joinedAt: string;
  posts: { items: PostListItem[]; total: number; page: number; limit: number; totalPages: number };
  publicItineraries: { id: string; title: string; countries: string[]; days: number; startDate?: string }[];
}

export const BLOG_LIMITS = { title: 200, body: 20000, tags: 5, tag: 30, comment: 500, images: 5 };

/** How long the static blog pages are kept before Next.js rebuilds them in the background */
export const BLOG_REVALIDATE_SECONDS = 300;
