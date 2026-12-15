import { withRoute } from '@/server/http';
import { assertSecretOrAdmin } from '@/server/http/secret-or-admin';
import { getDb } from '@/server/data/db';
import { listStoryTypeSummaries } from '@/server/catalog/story-type-authoring';

export const dynamic = 'force-dynamic';

/**
 * GET /api/internal/story-types — every adventure story type, live and draft:
 * `{ storyTypes: [{ id, name, status, ageFrom, ageTo, steps, hasMusic, lastWrittenBy, updatedAt }] }`,
 * youngest first. Admin or X-Internal-Secret.
 */
export const GET = withRoute({ auth: 'public', name: 'storyTypes.internal.list' }, async ({ request }) => {
  await assertSecretOrAdmin(request);
  return { storyTypes: await listStoryTypeSummaries(await getDb()) };
});
