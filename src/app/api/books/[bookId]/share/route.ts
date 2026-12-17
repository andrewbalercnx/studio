import { getParentBookDeps, shareBook, unshareBook } from '@/server/books';
import { withRoute } from '@/server/http';

/**
 * POST /api/books/{bookId}/share — the Book's private link, `{ shareId, path }` (`/share/{shareId}`):
 * made once, the same link until it is turned off. The Book must be checked (409 `BOOK_NOT_CHECKED`).
 * Parent only (403 `PARENT_ONLY`).
 */
export const POST = withRoute<'user', undefined, { bookId: string }>({ auth: 'user', name: 'books.share' }, async ({ user, params }) =>
  shareBook(await getParentBookDeps(), user, params.bookId)
);

/** DELETE /api/books/{bookId}/share — turn the link off: it stops working for everyone. Parent only. */
export const DELETE = withRoute<'user', undefined, { bookId: string }>({ auth: 'user', name: 'books.unshare' }, async ({ user, params }) =>
  unshareBook(await getParentBookDeps(), user, params.bookId)
);
