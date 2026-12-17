import { declineAsk, getAskDeps } from '@/server/asks';
import { withRoute } from '@/server/http';

/**
 * POST /api/asks/{askId}/decline — "Not now" on a child's ask, from the parent home. The child is
 * told "Maybe another day" if they ask again within a day. Parent only (403 `PARENT_ONLY` in child
 * mode); 404 `ASK_NOT_FOUND`.
 */
export const POST = withRoute<'user', undefined, { askId: string }>({ auth: 'user', name: 'asks.decline' }, async ({ user, params }) =>
  declineAsk(await getAskDeps(), user, params.askId)
);
