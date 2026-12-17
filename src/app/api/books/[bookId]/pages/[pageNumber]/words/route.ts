import { z } from 'zod';
import { changePageWords, getParentBookDeps, MAX_PAGE_WORDS } from '@/server/books';
import { BadRequestError, withRoute } from '@/server/http';

const Body = z.object({ text: z.string().max(MAX_PAGE_WORDS * 2) });

/**
 * PUT /api/books/{bookId}/pages/{pageNumber}/words — the parent changes a story page's words
 * (`{ text }`). The words are the Manuscript's, so every Book made from it changes; the page's
 * narration is made again. Parent only (403 `PARENT_ONLY` in child mode). 409 `BOOK_LOCKED`,
 * `BOOK_NOT_FINISHED`; 400 `WORDS_REQUIRED`, `WORDS_TOO_LONG`; 404 `PAGE_NOT_FOUND`.
 */
export const PUT = withRoute<'user', typeof Body, { bookId: string; pageNumber: string }>(
  { auth: 'user', body: Body, name: 'books.pages.words' },
  async ({ user, body, params }) => {
    const pageNumber = Number(params.pageNumber);
    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
      throw new BadRequestError('pageNumber must be a positive integer', { code: 'INVALID_PAGE' });
    }
    return changePageWords(await getParentBookDeps(), user, params.bookId, pageNumber, body.text);
  }
);
