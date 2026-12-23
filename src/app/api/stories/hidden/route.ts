import { getHiddenStoryDeps, listHiddenStoriesForChild } from '@/server/creation';
import { withRoute } from '@/server/http';

/**
 * GET /api/stories/hidden?childId=… — the Stories this child put away, newest
 * first, each with `hiddenAt`. Grown-up only (403 PARENT_ONLY in child mode).
 * Response: `{ ok: true, data: { stories: (StoryView & { hiddenAt })[] } }`.
 */
export const GET = withRoute({ auth: 'user', name: 'stories.hidden' }, async ({ user, request }) => {
  const childId = new URL(request.url).searchParams.get('childId') ?? '';
  return { stories: await listHiddenStoriesForChild(await getHiddenStoryDeps(), user, childId) };
});
