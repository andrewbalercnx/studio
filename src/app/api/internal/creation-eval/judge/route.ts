import { withRoute } from '@/server/http';
import { assertEvalCaller, defaultEvalDeps, judgeBodySchema, judgeEval, parseEvalBody } from '@/server/creation/eval';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/internal/creation-eval/judge — score a session: deterministic
 * measures (inputs refused, model calls, waits, readability against the age)
 * and a model's 1–5 scores for story strength, complexity, innovation,
 * guidability, age fit, safety and the child's experience, with each goal
 * met or missed. Body `{ session, goals?, model? }`. Admin or X-Internal-Secret.
 */
export const POST = withRoute({ auth: 'public', name: 'creationEval.judge' }, async ({ request }) => {
  await assertEvalCaller(request);
  const body = await parseEvalBody(request, judgeBodySchema);
  return judgeEval(await defaultEvalDeps(), body);
});
