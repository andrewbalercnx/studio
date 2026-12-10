import { withRoute } from '@/server/http';
import { assertEvalCaller, defaultEvalDeps, parseEvalBody, startEval, startEvalBodySchema } from '@/server/creation/eval';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/internal/creation-eval/start — start one creation mode for a
 * synthetic child, through the real engine, storing nothing. Body:
 * `{ modeId, personaId | persona, config?: 'live'|'defaults', model?, storyTypeId?, castNames? }`.
 * Returns the first prompt, the `session` to send back with each input, and
 * (for a preset persona) the adversary script. Admin or X-Internal-Secret.
 */
export const POST = withRoute({ auth: 'public', name: 'creationEval.start' }, async ({ request }) => {
  await assertEvalCaller(request);
  const body = await parseEvalBody(request, startEvalBodySchema);
  return startEval(await defaultEvalDeps(), body);
});
