/**
 * The parent's Books tab: every Book of the family (or one child) in a parent's words, on three
 * shelves counted here, so every client shows the same shelves and numbers.
 *
 * - **To check**: finished and not yet "Looks good", pictures to draw again, or not made.
 * - **Making**: still being drawn.
 * - **Ready**: checked, printing, on its way or delivered.
 */
import type { Firestore } from 'firebase-admin/firestore';
import type { ParentBooks, ParentHomeBook } from '@storypic/shared-types';
import { listOwnedPeople } from '../characters/entities';
import { listBooks } from '../books/read';
import { bookView, latestOrders } from './home';
import { NotFoundError } from '../errors';
import type { VerifiedUser } from '../http';

/** The shelf a Book's card belongs on. Pure. */
export function shelfOf(book: Pick<ParentHomeBook, 'status' | 'action'>): keyof Omit<ParentBooks, 'counts'> {
  if (book.status === 'being_drawn') return 'making';
  if (book.status === 'to_check' || book.status === 'failed' || book.action === 'fix_pictures') return 'toCheck';
  return 'ready';
}

/** Books (already newest first) on their shelves, with the counts. Pure. */
export function shelve(books: ParentHomeBook[]): ParentBooks {
  const out: ParentBooks = { counts: { toCheck: 0, making: 0, ready: 0 }, toCheck: [], making: [], ready: [] };
  for (const book of books) {
    const shelf = shelfOf(book);
    out[shelf].push(book);
    out.counts[shelf] += 1;
  }
  return out;
}

export async function parentBooks(db: Firestore, user: VerifiedUser, filter: { childId?: string | null } = {}): Promise<ParentBooks> {
  const [children, books, orders] = await Promise.all([
    listOwnedPeople(db, 'child', user.uid),
    listBooks(db, user, { childId: filter.childId ?? null }),
    latestOrders(db, user.uid),
  ]);
  if (filter.childId && !children.some((c) => c.id === filter.childId)) throw new NotFoundError('Child not found', { code: 'CHILD_NOT_FOUND' });
  const names = new Map(children.map((c) => [c.id, c.displayName]));
  return shelve(books.map((book) => bookView(book, names.get(book.childId) ?? null, orders.get(book.id) ?? null)));
}
