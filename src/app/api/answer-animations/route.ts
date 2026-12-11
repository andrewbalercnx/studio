import { getCreationReadDb } from '@/server/creation';
import { cachedAnswerAnimations } from '@/server/creation/answer-animations';
import { withRoute } from '@/server/http';

/**
 * GET /api/answer-animations — what the play view runs when a child picks a
 * choice: the active `exit` animations (for the options not picked and the
 * prompt, in admin order) and the active `selection` animation (for the
 * picked option), each with its keyframes, timing and sound effect URL.
 * Response: `{ ok: true, data: { exit: AnswerAnimationView[], selection: AnswerAnimationView | null } }`.
 */
export const GET = withRoute({ auth: 'user', name: 'answer-animations.list' }, async () =>
  cachedAnswerAnimations(await getCreationReadDb())
);
