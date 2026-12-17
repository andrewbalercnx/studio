import { getBookServiceDeps, unlockBook } from '@/server/books';
import { withRoute } from '@/server/http';

/**
 * POST /api/books/{bookId}/unlock — allow changes again. Refused while an order's print files are
 * being made from the Book (409 `ORDER_RENDERING`). Idempotent.
 */
export const POST = withRoute<'user', undefined, { bookId: string }>(
  { auth: 'user', name: 'books.unlock' },
  async ({ user, params }) => unlockBook(await getBookServiceDeps(), user, params.bookId)
);
