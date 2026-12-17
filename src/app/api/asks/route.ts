import { z } from 'zod';
import { askGrownUp, getAskDeps } from '@/server/asks';
import { withRoute } from '@/server/http';

const Body = z.object({ childId: z.string().min(1), kind: z.enum(['stories', 'books']) });

/**
 * POST /api/asks `{ childId, kind }` — "Ask a grown-up": the child is out of stories or books and
 * asks for more. Answers `AskView`: `open` (asked), `declined` (the parent said "Not now" in the
 * last day) or `not_needed` (some are left; nothing stored). In child mode only for the active
 * child (403 `PERSONA_SCOPE_MISMATCH`); 404 `CHILD_NOT_FOUND` for a child that is not the caller's.
 */
export const POST = withRoute<'user', typeof Body>({ auth: 'user', body: Body, name: 'asks.create' }, async ({ user, body }) =>
  askGrownUp(await getAskDeps(), user, body.childId, body.kind)
);
