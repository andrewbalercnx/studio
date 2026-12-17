/**
 * The Book pipeline (slice 5.1): Story → Manuscript → Book on the server.
 * See docs/architecture/target/slices/5.1-book-server.md.
 */
import { getFeatureFlag } from '@/lib/feature-flags.server';
import { readPersonaFromRequest } from '@/lib/persona.server';
import { getDb } from '../data/db';
import { getJobRunner } from '../jobs';
import type { BookServiceDeps } from './service';
import type { ParentBookDeps } from './check-share';

export * from './service';
export { listBooks, getBook, type BookListItem, type BookReadView } from './read';
export { BOOK_JOB_KINDS, registerBookJobs } from './jobs';

/** Production service dependencies: the Admin SDK Firestore and the process-wide job runner. */
export async function getBookServiceDeps(): Promise<BookServiceDeps> {
  return { db: await getDb(), runner: getJobRunner(), purchasingOn: (ownerUid) => getFeatureFlag('purchasing', { uid: ownerUid }) };
}

/** Admin-SDK Firestore for the read routes (GET /api/books, GET /api/books/{id}). */
/** The book service plus the child-mode check, for the parent-only routes (words, check, share). */
export async function getParentBookDeps(): Promise<ParentBookDeps> {
    return {
    ...(await getBookServiceDeps()),
    activeChildPersona: async (user) => {
      const persona = await readPersonaFromRequest();
      return persona && persona.uid === user.uid ? persona.childId : null;
    },
  };
}

export async function getBookReadDb() {
  return getDb();
}
export { changePageWords, checkBook, shareBook, unshareBook, readSharedBook, MAX_PAGE_WORDS, type ParentBookDeps } from './check-share';
