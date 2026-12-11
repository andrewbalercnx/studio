import { getCreationReadDb, getStoryMusic } from '@/server/creation';
import { withRoute } from '@/server/http';

/**
 * GET /api/stories/{storyId}/music — the background track to loop while the
 * Story is being made (its StoryType's music, else its mode's) and the child's
 * `musicEnabled` preference. Owner and persona scope are checked.
 * Response: `{ ok: true, data: { audioUrl: string | null, source: 'storyType' | 'mode' | null, musicEnabled: boolean } }`.
 */
export const GET = withRoute<'user', undefined, { storyId: string }>(
  { auth: 'user', name: 'stories.music' },
  async ({ user, params }) => getStoryMusic(await getCreationReadDb(), user, params.storyId)
);
