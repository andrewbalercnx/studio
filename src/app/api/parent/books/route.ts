import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { parentBooks } from '@/server/parent-home/books';

/**
 * GET /api/parent/books[?childId=] — the Books tab: the family's Books (or one child's) on three
 * shelves, To check, Making and Ready, newest first and counted on the server. Response:
 * `{ ok: true, data: ParentBooks }` (`@storypic/shared-types`). 404 `CHILD_NOT_FOUND` for a child
 * that is not the caller's.
 */
export const GET = withRoute({ auth: 'user', name: 'parent.books' }, async ({ user, request }) => {
  const childId = new URL(request.url).searchParams.get('childId');
  return parentBooks(await getDb(), user, { childId: childId || null });
});
