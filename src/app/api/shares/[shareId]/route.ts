import { getDb } from '@/server/data/db';
import { readSharedBook } from '@/server/books';
import { withRoute } from '@/server/http';

/**
 * GET /api/shares/{shareId} — a shared Book, read-only, for anyone with its link (no sign-in): the
 * title and the pages a reader shows, with words, pictures and narration. 404 `SHARE_NOT_FOUND` for an
 * unknown or turned-off link.
 */
export const GET = withRoute<'public', undefined, { shareId: string }>({ auth: 'public', name: 'shares.get' }, async ({ params }) =>
  readSharedBook(await getDb(), params.shareId)
);
