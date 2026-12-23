import { getHiddenStoryDeps, hideStory } from '@/server/creation';
import { withRoute } from '@/server/http';

/**
 * POST /api/stories/{storyId}/hide — the child's ✕: put away a Story being made
 * (`creating` or `failed`). It leaves the child's lists; a grown-up unhides or
 * deletes it. Idempotent. Response: `{ ok: true, data: { storyId, hidden: true } }`.
 */
export const POST = withRoute<'user', undefined, { storyId: string }>(
  { auth: 'user', name: 'stories.hide' },
  async ({ user, params }) => hideStory(await getHiddenStoryDeps(), user, params.storyId)
);
