import { deleteStory, getCreationReadDb, getHiddenStoryDeps, getStoryWithTurns } from '@/server/creation';
import { withRoute } from '@/server/http';

/**
 * GET /api/stories/{storyId} — one of the caller's Stories and its turns
 * (slice 5.4). Owner and persona scope are checked. Texts are rendered with
 * names (title, synopsis, the finished text, each prompt and option), so a
 * client shows them as they are; mobile plays and reads Stories through this.
 * Response: `{ ok: true, data: { story: StoryView, turns: StoryTurnReadView[] } }`.
 */
export const GET = withRoute<'user', undefined, { storyId: string }>(
  { auth: 'user', name: 'stories.get' },
  async ({ user, params }) => getStoryWithTurns(await getCreationReadDb(), user, params.storyId)
);

/**
 * DELETE /api/stories/{storyId} — a grown-up deletes an unfinished Story, its
 * turns, their spoken clips and the story-made characters nobody kept. A
 * finishing or complete Story is kept with its book (409 STORY_HAS_BOOK).
 * 403 PARENT_ONLY in child mode. Response: `{ ok: true, data: { storyId, deleted: true } }`.
 */
export const DELETE = withRoute<'user', undefined, { storyId: string }>(
  { auth: 'user', name: 'stories.delete' },
  async ({ user, params }) => deleteStory(await getHiddenStoryDeps(), user, params.storyId)
);
