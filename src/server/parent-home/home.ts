/**
 * The parent home (`GET /api/parent/home`): the page a parent lands on, built on their jobs.
 *
 * Server-first: what is waiting, which step to suggest for each child, which Books to show and
 * in what words, and the plan line are all decided here, so every client renders the same thing.
 *
 * - **Waiting**: only what the parent must act on: choosing who stays active when more children
 *   are active than the plan has places (after a downgrade), and a child's open "Ask a grown-up"
 *   while that child is still out of what they asked for (`../asks/asks.ts`).
 * - **Children**: each with one suggestion, the highest-value setup step not done and not put
 *   off with "Not now" (`users/{uid}.homeDismissed`). Order: age (reading level and safety rules
 *   follow it), photo, likes, a friend, a description, a family voice (only once a Book exists).
 * - **Books**: the newest six across the family, in a parent's words, with the next action. A
 *   finished Book the parent has not read yet is "Ready to check"; once checked it can be shared
 *   and printed.
 * - **Plan**: the family's stories and books left, as the library card counts them.
 */
import type { Firestore } from 'firebase-admin/firestore';
import type {
  ParentHome,
  ParentHomeBook,
  ParentHomeBookStatus,
  ParentHomeChild,
  ParentHomeSuggestion,
  ParentHomeSuggestionKind,
  ParentHomeWaiting,
} from '@storypic/shared-types';
import { listOwnedPeople, type Person } from '../characters/entities';
import { ageInYears } from '../creation/context';
import { listBooks, type BookListItem } from '../books/read';
import { librarySummary } from '../library/summary';
import { readLots } from '../entitlements/ledger';
import { remaining } from '../entitlements/lots';
import { readChildSlots } from '../entitlements/child-slots';
import { openAskItems } from '../asks/asks';
import type { VerifiedUser } from '../http';
import { BadRequestError, NotFoundError } from '../errors';

export const SUGGESTION_ORDER: readonly ParentHomeSuggestionKind[] = ['add_age', 'add_photo', 'add_likes', 'add_friend', 'add_description', 'record_voice'];
/** Fewer likes than this and stories have little to go on. */
export const ENOUGH_LIKES = 3;
export const HOME_BOOKS = 6;
const PRINT_ORDERS = 'printOrders';

type Child = Extract<Person, { kind: 'child' }>;
type Character = Extract<Person, { kind: 'character' }>;
export type Dismissed = Record<string, ParentHomeSuggestionKind[]>;

export type ParentHomeOptions = {
  now: Date;
  /** The `purchasing` flag: child slots and the "Get more" link. */
  purchasing: boolean;
};

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function suggestionFor(kind: ParentHomeSuggestionKind, name: string): ParentHomeSuggestion {
  switch (kind) {
    case 'add_age':
      return { kind, text: `Add ${name}'s age, so stories use words and rules that suit ${name}.`, action: 'Add age' };
    case 'add_photo':
      return { kind, text: `Add a photo, so the pictures look like ${name}.`, action: 'Add photo' };
    case 'add_likes':
      return { kind, text: `Add a few things ${name} loves, so stories are about them.`, action: 'Add likes' };
    case 'add_friend':
      return { kind, text: `Add a favourite toy, pet or grandparent, so stories have someone ${name} knows.`, action: 'Add someone' };
    case 'add_description':
      return { kind, text: `Tell us what makes ${name} laugh, so stories sound like ${name}.`, action: 'Add a few words' };
    case 'record_voice':
      return { kind, text: `Record your own voice, so ${name} hears you read the books.`, action: 'Record' };
  }
}

/** The steps a child still has to do, in value order, before dismissals. */
export function openSteps(child: Child, friends: Character[], hasFamilyVoice: boolean, books: number): ParentHomeSuggestionKind[] {
  const open: ParentHomeSuggestionKind[] = [];
  if (!child.dateOfBirth) open.push('add_age');
  if (child.likeness.photos.length === 0) open.push('add_photo');
  if (child.likes.length < ENOUGH_LIKES) open.push('add_likes');
  // Someone the family added (not one a story made up) who can join this child's stories.
  if (!friends.some((c) => c.origin === 'parent' && (c.childId === null || c.childId === child.id))) open.push('add_friend');
  if (!child.description) open.push('add_description');
  if (!hasFamilyVoice && books > 0) open.push('record_voice');
  return open;
}

/** Book status in a parent's words, from the Book and its latest live order. */
export function bookView(book: BookListItem, childName: string | null, order: { id: string; status: string } | null): ParentHomeBook {
  const failedPictures = book.status === 'partial' || book.status === 'failed' ? book.art.failed : 0;
  const base = { id: book.id, title: book.title, childId: book.childId, childName, failedPictures, createdAt: book.createdAt, orderId: null as string | null };

  if (order) {
    const status: ParentHomeBookStatus | null =
      order.status === 'delivered' ? 'delivered' : order.status === 'shipped' ? 'on_its_way' : ['paid', 'awaiting_approval', 'submitting', 'submitted', 'in_production'].includes(order.status) ? 'printing' : null;
    if (status) {
      const statusText = status === 'delivered' ? 'Delivered' : status === 'on_its_way' ? 'On its way' : 'Printing';
      return { ...base, status, statusText, action: 'order_details', orderId: order.id };
    }
  }
  if (book.status === 'draft' || book.status === 'illustrating') {
    const progress = book.art.total > 0 ? ` · ${book.art.done} of ${book.art.total} pictures` : '';
    return { ...base, status: 'being_drawn', statusText: `Being drawn${progress}`, action: 'read' };
  }
  if (book.status === 'failed' && !book.isReady) {
    return { ...base, status: 'failed', statusText: 'Could not be made', action: 'read' };
  }
  if (failedPictures > 0) {
    return { ...base, status: 'ready', statusText: `Ready · ${plural(failedPictures, 'picture', 'pictures')} to draw again`, action: 'fix_pictures' };
  }
  if (!book.checked) {
    return { ...base, status: 'to_check', statusText: 'Ready to check', action: 'check' };
  }
  return { ...base, status: 'ready', statusText: 'Ready', action: 'print' };
}

/** Orders still standing (not cancelled or refunded), newest per Book. */
async function latestOrders(db: Firestore, ownerUid: string): Promise<Map<string, { id: string; status: string }>> {
  // Only the three fields the card needs are read, so one malformed order cannot break the home.
  const snap = await db.collection(PRINT_ORDERS).where('ownerUid', '==', ownerUid).get();
  const byBook = new Map<string, { id: string; status: string; at: number }>();
  for (const doc of snap.docs) {
    const { bookId, status, createdAt } = doc.data() as { bookId?: unknown; status?: unknown; createdAt?: { toMillis?: () => number } };
    if (typeof bookId !== 'string' || typeof status !== 'string' || status === 'cancelled' || status === 'refunded') continue;
    const at = typeof createdAt?.toMillis === 'function' ? createdAt.toMillis() : 0;
    const prev = byBook.get(bookId);
    if (!prev || at >= prev.at) byBook.set(bookId, { id: doc.id, status, at });
  }
  return new Map([...byBook].map(([bookId, { id, status }]) => [bookId, { id, status }]));
}

export async function readDismissed(db: Firestore, uid: string): Promise<Dismissed> {
  const raw = (await db.collection('users').doc(uid).get()).data()?.homeDismissed;
  if (!raw || typeof raw !== 'object') return {};
  const out: Dismissed = {};
  for (const [childId, kinds] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(kinds)) out[childId] = kinds.filter((k): k is ParentHomeSuggestionKind => SUGGESTION_ORDER.includes(k as ParentHomeSuggestionKind));
  }
  return out;
}

export async function parentHome(db: Firestore, user: Pick<VerifiedUser, 'uid'>, options: ParentHomeOptions): Promise<ParentHome> {
  const { uid } = user;
  const [children, characters, allBooks, summary, lots, slots, dismissed, voices, orders] = await Promise.all([
    listOwnedPeople(db, 'child', uid) as Promise<Child[]>,
    listOwnedPeople(db, 'character', uid) as Promise<Character[]>,
    listBooks(db, user as VerifiedUser),
    librarySummary(db, uid, { personalStyles: false }),
    readLots(db, uid, options.now),
    options.purchasing ? readChildSlots(db, uid, options.now) : null,
    readDismissed(db, uid),
    db.collection('users').doc(uid).collection('voices').limit(1).get(),
    latestOrders(db, uid),
  ]);
  const hasFamilyVoice = !voices.empty;

  const waiting: ParentHomeWaiting[] = [];
  if (slots && slots.activeIds.length > slots.limit) {
    waiting.push({
      kind: 'choose_active_children',
      limit: slots.limit,
      active: slots.activeIds.length,
      text: `Your plan has ${plural(slots.limit, 'place', 'places')} for children. Choose who keeps making stories.`,
    });
  }
  waiting.push(...(await openAskItems(db, uid, children, lots, options.now, options.purchasing)));

  const sortedChildren = [...children].sort((a, b) => a.displayName.localeCompare(b.displayName));
  const homeChildren: ParentHomeChild[] = sortedChildren.map((child) => {
    const counts = summary.byChild[child.id] ?? { stories: 0, books: 0, hidden: 0 };
    const skip = new Set(dismissed[child.id] ?? []);
    const next = child.paused ? undefined : openSteps(child, characters, hasFamilyVoice, counts.books).find((kind) => !skip.has(kind));
    return {
      id: child.id,
      displayName: child.displayName,
      age: ageInYears(child.dateOfBirth, options.now),
      avatar: child.likeness.avatar,
      paused: child.paused,
      stories: counts.stories,
      books: counts.books,
      suggestion: next ? suggestionFor(next, child.displayName) : null,
    };
  });

  const names = new Map(children.map((c) => [c.id, c.displayName]));
  const newest = [...allBooks].sort((a, b) => (Date.parse(b.createdAt ?? '') || 0) - (Date.parse(a.createdAt ?? '') || 0)).slice(0, HOME_BOOKS);
  const books = newest.map((book) => bookView(book, names.get(book.childId) ?? null, orders.get(book.id) ?? null));

  const storiesLeft = remaining(lots, 'story_allowance', null, options.now);
  const booksLeft = remaining(lots, 'storybook_allowance', null, options.now);
  const plan = {
    storiesLeft,
    booksLeft,
    text: `${plural(booksLeft, 'book', 'books')} and ${plural(storiesLeft, 'story', 'stories')} left`,
    canGetMore: options.purchasing,
  };

  return { waiting, children: homeChildren, books, plan };
}

/** "Not now" on a child's suggestion: remember it, so the home moves on to the next step. */
export async function dismissSuggestion(db: Firestore, user: Pick<VerifiedUser, 'uid'>, childId: string, kind: ParentHomeSuggestionKind): Promise<void> {
  if (!SUGGESTION_ORDER.includes(kind)) throw new BadRequestError('Unknown suggestion', { code: 'UNKNOWN_SUGGESTION' });
  const children = await listOwnedPeople(db, 'child', user.uid);
  if (!children.some((c) => c.id === childId)) throw new NotFoundError('Child not found', { code: 'CHILD_NOT_FOUND' });
  const dismissed = await readDismissed(db, user.uid);
  const kinds = new Set(dismissed[childId] ?? []);
  kinds.add(kind);
  await db.collection('users').doc(user.uid).set({ homeDismissed: { [childId]: [...kinds] } }, { merge: true });
}
