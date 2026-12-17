/**
 * The parent checks a finished Book before it goes further: reads it, changes a page's words where
 * they are wrong, says "Looks good" (`checkedAt`), and then may share it with a private link.
 * All of it is the parent's: refused in child mode (`PARENT_ONLY`).
 *
 *   PUT    /api/books/{bookId}/pages/{pageNumber}/words   changePageWords
 *   POST   /api/books/{bookId}/check                      checkBook
 *   POST   /api/books/{bookId}/share                      shareBook
 *   DELETE /api/books/{bookId}/share                      unshareBook
 *   GET    /api/shares/{shareId}                          readSharedBook (public)
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { SharedBookView } from '@storypic/shared-types';
import { bookPages, books, manuscriptPages, manuscripts } from '../data/repositories';
import type { WithId } from '../data/repository';
import type { Book } from '../data/schemas/book';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../errors';
import { loadOwned, type VerifiedUser } from '../http';
import { loadCast, spokenNames } from './cast';
import { narrateSpec } from './jobs';
import { loadStorySource } from './story-source';
import type { BookServiceDeps } from './service';

export type ParentBookDeps = BookServiceDeps & {
  /** The child persona active on this request for this account, if any (child mode). */
  activeChildPersona: (user: VerifiedUser) => Promise<string | null>;
};

/** The longest a page's words may be: a picture-book page, with room to spare. */
export const MAX_PAGE_WORDS = 1200;

/** The kinds a reader shows, the same as `GET /api/books/{id}` `inReader`. */
const READER_PAGE_KINDS = new Set(['cover', 'story', 'back']);

async function parentOwned(deps: ParentBookDeps, user: VerifiedUser, bookId: string): Promise<WithId<Book>> {
  if (await deps.activeChildPersona(user)) throw new ForbiddenError('Ask a grown-up to do this', { code: 'PARENT_ONLY' });
  return loadOwned(user, books.using(deps.db), bookId);
}

function finished(book: Book): boolean {
  return book.status === 'ready' || book.status === 'partial' || book.status === 'locked';
}

/**
 * Change the words on one story page (by the Book's page number). The words are the Manuscript's, so
 * every Book made from it changes; none of them may be locked (an ordered Book's words are fixed).
 * The page's narration is cleared and made again from the new words, with the cast's names read
 * as pronounced.
 */
export async function changePageWords(
  deps: ParentBookDeps,
  user: VerifiedUser,
  bookId: string,
  pageNumber: number,
  text: string
): Promise<{ bookId: string; pageNumber: number; text: string }> {
  const words = text.trim();
  if (!words) throw new BadRequestError('A page needs some words', { code: 'WORDS_REQUIRED' });
  if (words.length > MAX_PAGE_WORDS) throw new BadRequestError('Those words are too long for one page', { code: 'WORDS_TOO_LONG', details: { max: MAX_PAGE_WORDS } });
  const owned = await parentOwned(deps, user, bookId);
  const { db } = deps;
  const page = await bookPages.using(db).of(bookId).get(String(pageNumber));
  if (!page || page.kind !== 'story' || page.manuscriptPage === null) throw new NotFoundError('Page not found', { code: 'PAGE_NOT_FOUND' });
  const msPage = String(page.manuscriptPage);
  const pageRepo = manuscriptPages.using(db).of(owned.manuscriptId);
  const cast = await loadCast(db, await loadStorySource(db, owned.storyId), deps.now?.() ?? new Date());
  const spoken = spokenNames(words, cast);

  const outcome = await db.runTransaction(async (tx) => {
    const siblings = await tx.get(db.collection('books').where('manuscriptId', '==', owned.manuscriptId));
    const statuses = siblings.docs.map((doc) => doc.data().status as Book['status']);
    if (statuses.includes('locked')) throw new ConflictError('This book is being printed, so its words cannot change now', { code: 'BOOK_LOCKED' });
    if (!finished(owned)) throw new ConflictError('The words can be changed once the book is finished', { code: 'BOOK_NOT_FINISHED' });
    const manuscript = await manuscripts.using(db).requireIn(tx, owned.manuscriptId);
    await pageRepo.requireIn(tx, msPage);
    const pending = await deps.runner.enqueueInTransaction(tx, [narrateSpec(manuscript, page.manuscriptPage!, `words-${randomUUID()}`)]);
    await pageRepo.updateIn(tx, msPage, { text: words, narrationText: spoken, narrationUrl: null });
    return { pending };
  });
  await outcome.pending.dispatch();
  return { bookId, pageNumber, text: words };
}

/** "Looks good": the parent has read the finished Book. Opens Share. */
export async function checkBook(deps: ParentBookDeps, user: VerifiedUser, bookId: string): Promise<{ bookId: string; checked: true }> {
  const owned = await parentOwned(deps, user, bookId);
  if (!finished(owned)) throw new ConflictError('A book can be checked once it is finished', { code: 'BOOK_NOT_FINISHED' });
  if (!owned.checkedAt) {
    await books.using(deps.db).update(bookId, { checkedAt: Timestamp.fromDate(deps.now?.() ?? new Date()), checkedBy: user.uid });
  }
  return { bookId, checked: true };
}

/** The Book's private link: made once, after the Book is checked; the same link until turned off. */
export async function shareBook(deps: ParentBookDeps, user: VerifiedUser, bookId: string): Promise<{ bookId: string; shareId: string; path: string }> {
  const owned = await parentOwned(deps, user, bookId);
  if (!owned.checkedAt) throw new ConflictError('Check the book before sharing it', { code: 'BOOK_NOT_CHECKED' });
  const repo = books.using(deps.db);
  const shareId = await deps.db.runTransaction(async (tx) => {
    const book = await repo.requireIn(tx, bookId);
    if (book.share) return book.share.id;
    const id = randomBytes(16).toString('base64url');
    await repo.updateIn(tx, bookId, { share: { id, createdAt: Timestamp.fromDate(deps.now?.() ?? new Date()) } });
    return id;
  });
  return { bookId, shareId, path: `/share/${shareId}` };
}

/** Turn the link off: anyone who has it can no longer open the Book. A new link is a new id. */
export async function unshareBook(deps: ParentBookDeps, user: VerifiedUser, bookId: string): Promise<{ bookId: string; shared: false }> {
  await parentOwned(deps, user, bookId);
  await books.using(deps.db).update(bookId, { share: null });
  return { bookId, shared: false };
}

/** The shared Book, read-only, for anyone with the link: its title and the pages a reader shows. */
export async function readSharedBook(db: Firestore, shareId: string): Promise<SharedBookView> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(shareId)) throw new NotFoundError('This link does not work', { code: 'SHARE_NOT_FOUND' });
  const found = await db.collection('books').where('share.id', '==', shareId).limit(1).get();
  if (found.empty) throw new NotFoundError('This link does not work', { code: 'SHARE_NOT_FOUND' });
  const book = books.using(db).parse(found.docs[0]);
  const [manuscript, pages, words] = await Promise.all([
    manuscripts.using(db).get(book.manuscriptId),
    bookPages.using(db).of(book.id).where({}),
    manuscriptPages.using(db).of(book.manuscriptId).where({}),
  ]);
  const byPage = new Map(words.map((w) => [w.pageNumber, w]));
  return {
    title: manuscript?.title ?? 'A StoryPic book',
    pages: pages
      .filter((p) => READER_PAGE_KINDS.has(p.kind))
      .sort((a, b) => a.pageNumber - b.pageNumber)
      .map((p) => {
        const w = p.manuscriptPage !== null ? byPage.get(p.manuscriptPage) : undefined;
        return {
          pageNumber: p.pageNumber,
          kind: p.kind as 'cover' | 'story' | 'back',
          storyPage: p.manuscriptPage,
          artUrl: p.artUrl,
          text: w?.text ?? null,
          narrationUrl: w?.narrationUrl ?? null,
        };
      }),
  };
}
