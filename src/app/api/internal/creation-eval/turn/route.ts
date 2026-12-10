import { withRoute } from '@/server/http';
import { assertEvalCaller, defaultEvalDeps, parseEvalBody, stepEval, stepEvalBodySchema } from '@/server/creation/eval';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/internal/creation-eval/turn — the child's next input
 * (`{ session, input }`, input as for POST /api/stories/{id}/turns). Returns
 * the next prompt or the written story, and the updated `session`. An input
 * the mode refuses, or a model failure, is `accepted: false` with the reason
 * (200), and is counted. Admin or X-Internal-Secret.
 */
export const POST = withRoute({ auth: 'public', name: 'creationEval.turn' }, async ({ request }) => {
  await assertEvalCaller(request);
  const body = await parseEvalBody(request, stepEvalBodySchema);
  return stepEval(await defaultEvalDeps(), body);
});
