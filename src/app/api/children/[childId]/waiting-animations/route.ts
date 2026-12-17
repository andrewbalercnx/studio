import { z } from 'zod';
import { getWaitingAnimationDeps, setWaitingAnimation, waitingAnimationsFor } from '@/server/waiting-animations';
import { withRoute } from '@/server/http';

type Params = { childId: string };
const Body = z.object({ id: z.string().trim().min(1).max(80).nullable() });

/**
 * GET /api/children/{childId}/waiting-animations — the animations the parent can pick for this child
 * (the library, and the child's own dance on a paid plan), the pick, and what plays now (`playing`,
 * decided on the server). The play view shows `playing` while the next question is written.
 */
export const GET = withRoute<'user', undefined, Params>({ auth: 'user', name: 'children.waitingAnimations' }, async ({ user, params }) =>
  waitingAnimationsFor(await getWaitingAnimationDeps(), user, params.childId)
);

/**
 * PUT /api/children/{childId}/waiting-animations — pick the child's waiting animation: `{ id }`, a
 * library id, `own`, or null for the default. 402 `PLAN_FEATURE` for `own` without a paid plan;
 * 404 `ANIMATION_NOT_FOUND`.
 */
export const PUT = withRoute<'user', typeof Body, Params>({ auth: 'user', body: Body, name: 'children.setWaitingAnimation' }, async ({ user, params, body }) =>
  setWaitingAnimation(await getWaitingAnimationDeps(), user, params.childId, body.id)
);
