'use server';

import { revalidatePath, revalidateTag } from 'next/cache';

/**
 * The public itinerary page /itineraries/[id] is ISR (static, rebuilt at most every 5 minutes).
 * After the owner makes it public or private, edits it or deletes it, the editor calls this so
 * Next.js rebuilds it now: a private or deleted one disappears at once, an edit shows at once.
 * The home page and the author page list public itineraries too, so they are refreshed as well.
 */
export async function refreshItineraryPages(itineraryId: string, authorId?: string) {
  revalidateTag(`itinerary-${itineraryId}`);
  revalidatePath(`/itineraries/${itineraryId}`);
  if (authorId) {
    revalidateTag(`author-${authorId}`);
    revalidatePath(`/authors/${authorId}`);
  }
  revalidatePath('/');
}
