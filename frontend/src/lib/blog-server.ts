import 'server-only';
import { apiServer } from '@/lib/api/server';
import type { Paginated } from '@/lib/api/types';

/** Bonus BLG-13: my public itineraries, to attach one to a post (only public, not hidden ones can be attached) */
export async function myPublicItineraries(): Promise<{ id: string; title: string }[]> {
  try {
    const r = await apiServer<Paginated<{ id: string; title: string; visibility: string; isHidden?: boolean }>>('/itineraries', {
      query: { limit: 100 },
    });
    return r.items.filter((i) => i.visibility === 'public' && !i.isHidden).map((i) => ({ id: i.id, title: i.title }));
  } catch {
    return [];
  }
}
