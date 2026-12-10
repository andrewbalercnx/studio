import { getCreationReadDb, listChoosableModesForChild } from '@/server/creation';
import { withRoute } from '@/server/http';

/**
 * GET /api/creation-modes — the ways a child can make a story (slice 5.4):
 * live modes enabled for kids, in display order, presented kid-safely (no
 * model names), exactly one `recommended`. Replaces `/api/kids-generators`;
 * `modeId` is what `POST /api/stories` takes. With `?childId=` (the
 * caller's child; persona scope applies) the list is for that child's age:
 * modes outside their offered ages are left out, and the mode recommended for
 * the age leads (storyGenerators `ageFrom`/`ageTo`/`recommendFrom`/`recommendTo`).
 * Response: `{ ok: true, data: { modes: CreationModeView[] } }`.
 */
export const GET = withRoute({ auth: 'user', name: 'creation-modes.list' }, async ({ user, request }) => {
  const childId = new URL(request.url).searchParams.get('childId');
  return { modes: await listChoosableModesForChild(await getCreationReadDb(), user, childId) };
});
