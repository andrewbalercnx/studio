/**
 * How many Stories and Books a family has, in total and per child, counted the
 * way the lists show them (server-first: clients render these numbers, they do
 * not count). Stories: target Stories that are not abandoned (as
 * GET /api/stories lists them). Books: every Book (as the book lists show them).
 * Picture Styles: not deleted (as /parent/styles lists them), only while the
 * `personal_styles` flag is on. Child slots: plan capacity and active children,
 * only while the `purchasing` flag is on.
 */
import type { Firestore } from 'firebase-admin/firestore';
import type { LibraryCounts, LibrarySummary } from '@/lib/library/types';
import { isTargetStory } from '../books/story-source';
import { PERSONAL_STYLES_COLLECTION } from '../catalog/personal-styles';
import { readChildSlots } from '../entitlements/child-slots';

export type { LibraryCounts, LibrarySummary };

function bump(byChild: Record<string, LibraryCounts>, childId: unknown, field: keyof LibraryCounts): void {
  if (typeof childId !== 'string' || !childId) return;
  (byChild[childId] ??= { stories: 0, books: 0 })[field] += 1;
}

export async function librarySummary(db: Firestore, ownerUid: string, options: { personalStyles: boolean; childSlots?: boolean } = { personalStyles: false }): Promise<LibrarySummary> {
  const [storySnap, bookSnap, styleSnap, slots] = await Promise.all([
    db.collection('stories').where('ownerUid', '==', ownerUid).get(),
    db.collection('books').where('ownerUid', '==', ownerUid).get(),
    options.personalStyles ? db.collection(PERSONAL_STYLES_COLLECTION).where('ownerUid', '==', ownerUid).get() : null,
    options.childSlots ? readChildSlots(db, ownerUid, new Date()) : null,
  ]);
  const byChild: Record<string, LibraryCounts> = {};
  const totals: LibraryCounts = { stories: 0, books: 0 };
  for (const doc of storySnap.docs) {
    const data = doc.data();
    if (!isTargetStory(data) || data.status === 'abandoned') continue;
    totals.stories += 1;
    bump(byChild, data.childId, 'stories');
  }
  for (const doc of bookSnap.docs) {
    const data = doc.data();
    totals.books += 1;
    bump(byChild, data.childId, 'books');
  }
  const personalStyles = styleSnap ? styleSnap.docs.filter((doc) => doc.data().status !== 'deleted').length : null;
  const childSlots = slots ? { limit: slots.limit, active: slots.activeIds.length } : null;
  return { totals, byChild, personalStyles, childSlots };
}
