import { checkBook, getParentBookDeps } from '@/server/books';
import { withRoute } from '@/server/http';

/**
 * POST /api/books/{bookId}/check — "Looks good": the parent read the finished Book. Sets
 * `checkedAt` once, which opens Share. Parent only (403 `PARENT_ONLY`); 409 `BOOK_NOT_FINISHED`.
 */
export const POST = withRoute<'user', undefined, { bookId: string }>({ auth: 'user', name: 'books.check' }, async ({ user, params }) =>
  checkBook(await getParentBookDeps(), user, params.bookId)
);
