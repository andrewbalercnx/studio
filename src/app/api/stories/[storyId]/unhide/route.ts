import { getHiddenStoryDeps, unhideStory } from '@/server/creation';
import { withRoute } from '@/server/http';

/**
 * POST /api/stories/{storyId}/unhide — a grown-up gives a hidden Story back to
 * the child, who carries on where they stopped. 403 PARENT_ONLY in child mode.
 * Response: `{ ok: true, data: { storyId, hidden: false } }`.
 */
export const POST = withRoute<'user', undefined, { storyId: string }>(
  { auth: 'user', name: 'stories.unhide' },
  async ({ user, params }) => unhideStory(await getHiddenStoryDeps(), user, params.storyId)
);
