/**
 * How many Stories and Books a family has, in total and per child, counted the
 * way the lists show them (server-first: clients render these numbers, they do
 * not count). Stories: target Stories that are not hidden (as
 * GET /api/stories lists them); hidden: the ones a child put away (as
 * GET /api/stories/hidden lists them). Books: every Book (as the book lists show them).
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
  (byChild[childId] ??= { stories: 0, books: 0, hidden: 0 })[field] += 1;
}

function millisOf(value: unknown): number {
  return value && typeof (value as { toMillis?: unknown }).toMillis === 'function' ? (value as { toMillis(): number }).toMillis() : 0;
}

/** `since` counts only Stories and Books made at or after it (the weekly summary). */
export async function librarySummary(
  db: Firestore,
  ownerUid: string,
  options: { personalStyles: boolean; childSlots?: boolean; since?: Date } = { personalStyles: false }
): Promise<LibrarySummary> {
  const after = options.since?.getTime() ?? 0;
  const [storySnap, bookSnap, styleSnap, slots] = await Promise.all([
    db.collection('stories').where('ownerUid', '==', ownerUid).get(),
    db.collection('books').where('ownerUid', '==', ownerUid).get(),
    options.personalStyles ? db.collection(PERSONAL_STYLES_COLLECTION).where('ownerUid', '==', ownerUid).get() : null,
    options.childSlots ? readChildSlots(db, ownerUid, new Date()) : null,
  ]);
  const byChild: Record<string, LibraryCounts> = {};
  const totals: LibraryCounts = { stories: 0, books: 0, hidden: 0 };
  for (const doc of storySnap.docs) {
    const data = doc.data();
    if (!isTargetStory(data) || millisOf(data.createdAt) < after) continue;
    const field = data.hiddenAt ? 'hidden' : 'stories';
    totals[field] += 1;
    bump(byChild, data.childId, field);
  }
  for (const doc of bookSnap.docs) {
    const data = doc.data();
    if (millisOf(data.createdAt) < after) continue;
    totals.books += 1;
    bump(byChild, data.childId, 'books');
  }
  const personalStyles = styleSnap ? styleSnap.docs.filter((doc) => doc.data().status !== 'deleted').length : null;
  const childSlots = slots ? { limit: slots.limit, active: slots.activeIds.length } : null;
  return { totals, byChild, personalStyles, childSlots };
}
