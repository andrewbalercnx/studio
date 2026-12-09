import { CREATION_MODE_IDS } from '@/server/data/schemas/story';
import { withRoute } from '@/server/http';
import { EVAL_STORY_TYPES, MAX_EVAL_TURNS, PERSONA_PRESETS, assertEvalCaller } from '@/server/creation/eval';

export const dynamic = 'force-dynamic';

/**
 * GET /api/internal/creation-eval — what an evaluation can use: the modes, the
 * preset personas with their adversary scripts, the fixture StoryTypes used
 * with `config: 'defaults'`, and the turn cap. Admin or X-Internal-Secret.
 */
export const GET = withRoute({ auth: 'public', name: 'creationEval.catalog' }, async ({ request }) => {
  await assertEvalCaller(request);
  return {
    modes: CREATION_MODE_IDS,
    personas: PERSONA_PRESETS,
    defaultStoryTypes: EVAL_STORY_TYPES.map((t) => ({ storyTypeId: t.storyTypeId, name: t.name, ageFrom: t.ageFrom, ageTo: t.ageTo })),
    maxTurns: MAX_EVAL_TURNS,
  };
});
