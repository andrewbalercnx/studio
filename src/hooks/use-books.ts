'use client';

/**
 * Live, read-only views of the Book pipeline documents (slice 5.2).
 *
 * The rules let an owner read their own `books`, `manuscripts` and their
 * subcollections; a list query must therefore filter on `ownerUid == uid` so
 * the rules can prove every result is the caller's. Writes go through the API
 * (`src/lib/books/api.ts`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, query, where } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { useUser } from '@/firebase/auth/use-user';
import { useCollection, useDocument } from '@/lib/firestore-hooks';
import type { BookCastSheetDoc, BookDoc, BookPageDoc, ManuscriptDoc, ManuscriptPageDoc } from '@/lib/books/types';
import { api, ChoiceKeys, type BookListItem, type CreateBookResponse } from '@/lib/api';

function byPageNumber<T extends { pageNumber: number }>(items: T[] | null): T[] {
  return items ? [...items].sort((a, b) => a.pageNumber - b.pageNumber) : [];
}

/** `books/{bookId}`. */
export function useBook(bookId: string | null | undefined) {
  const firestore = useFirestore();
  const { user, loading: userLoading } = useUser();
  const uid = user?.uid;
  // Wait for auth: a read before the token is ready is denied and ends the listener.
  const ref = useMemo(() => (firestore && bookId && uid ? doc(firestore, 'books', bookId) : null), [firestore, bookId, uid]);
  const result = useDocument<BookDoc>(ref);
  return { ...result, loading: userLoading || (!!uid && !!bookId && result.loading) };
}

/** `books/{bookId}/pages`, in page order. */
export function useBookPages(bookId: string | null | undefined) {
  const firestore = useFirestore();
  const { user } = useUser();
  const uid = user?.uid;
  const q = useMemo(
    () => (firestore && bookId && uid ? query(collection(firestore, 'books', bookId, 'pages'), where('ownerUid', '==', uid)) : null),
    [firestore, bookId, uid]
  );
  const result = useCollection<BookPageDoc>(q);
  const pages = useMemo(() => byPageNumber(result.data), [result.data]);
  return { pages, loading: result.loading || !uid, error: result.error };
}

/** `books/{bookId}/castSheets` — the per-character reference sheets, for progress. */
export function useBookCastSheets(bookId: string | null | undefined) {
  const firestore = useFirestore();
  const { user } = useUser();
  const uid = user?.uid;
  const q = useMemo(
    () =>
      firestore && bookId && uid
        ? query(collection(firestore, 'books', bookId, 'castSheets'), where('ownerUid', '==', uid))
        : null,
    [firestore, bookId, uid]
  );
  const result = useCollection<BookCastSheetDoc>(q);
  return { castSheets: result.data ?? [], loading: result.loading || !uid, error: result.error };
}

/** `manuscripts/{manuscriptId}`. */
export function useManuscript(manuscriptId: string | null | undefined) {
  const firestore = useFirestore();
  const { user } = useUser();
  const uid = user?.uid;
  const ref = useMemo(
    () => (firestore && manuscriptId && uid ? doc(firestore, 'manuscripts', manuscriptId) : null),
    [firestore, manuscriptId, uid]
  );
  return useDocument<ManuscriptDoc>(ref);
}

/** `manuscripts/{manuscriptId}/pages`, in page order. */
export function useManuscriptPages(manuscriptId: string | null | undefined) {
  const firestore = useFirestore();
  const { user } = useUser();
  const uid = user?.uid;
  const q = useMemo(
    () =>
      firestore && manuscriptId && uid
        ? query(collection(firestore, 'manuscripts', manuscriptId, 'pages'), where('ownerUid', '==', uid))
        : null,
    [firestore, manuscriptId, uid]
  );
  const result = useCollection<ManuscriptPageDoc>(q);
  const pages = useMemo(() => byPageNumber(result.data), [result.data]);
  return { pages, loading: result.loading || !uid, error: result.error };
}

/** How often a list with a Book still being made asks again. */
export const BOOK_LIST_POLL_MS = 8_000;

/**
 * The signed-in family's Books, optionally for one child or one story, newest first, from
 * `GET /api/books` (status, title and cover decided on the server). While any Book is still being
 * made the list asks again every few seconds, so "Being made" turns into "Ready to read".
 */
export function useBooks(filter: { childId?: string | null; storyId?: string | null } = {}) {
  const { user, loading: userLoading } = useUser();
  const { childId, storyId } = filter;
  const [books, setBooks] = useState<BookListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!user) return;
    let live = true;
    api.books
      .list({ ...(childId ? { childId } : {}), ...(storyId ? { storyId } : {}) })
      .then((list) => {
        if (!live) return;
        setBooks(list);
        setError(null);
      })
      .catch((err) => live && setError(err instanceof Error ? err : new Error(String(err))))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [user, childId, storyId, version]);

  const making = books.some((b) => b.status === 'draft' || b.status === 'illustrating');
  useEffect(() => {
    if (!making) return;
    const timer = setTimeout(() => setVersion((v) => v + 1), BOOK_LIST_POLL_MS);
    return () => clearTimeout(timer);
  }, [making, books]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { books, loading: userLoading || (!!user && loading), error, reload };
}

/**
 * Create a Book through `POST /api/books`. The idempotency key is made once
 * per choice: tapping the same Form + Style again (a double tap, or a retry
 * after a network error) repeats the key, so the server returns the same Book
 * and charges once; a different choice gets a new key.
 */
export function useCreateBook() {
  const [pending, setPending] = useState(false);
  // A ref, not state: two taps in the same frame must see the same key.
  const keys = useRef(new ChoiceKeys());

  const create = useCallback(
    async (input: { storyId: string; formId: string; styleId: string }): Promise<CreateBookResponse> => {
      const key = keys.current.keyFor(`${input.storyId}|${input.formId}|${input.styleId}`);
      setPending(true);
      try {
        return await api.books.create({ ...input, idempotencyKey: key });
      } finally {
        setPending(false);
      }
    },
    []
  );

  return { createBook: create, pending };
}
