import { z } from 'zod';
import { getDb } from '@/server/data/db';
import { keepFriend } from '@/server/characters/keep';
import { withRoute } from '@/server/http';

const Body = z.object({ keep: z.boolean() });

/**
 * POST /api/characters/{characterId}/keep — the child's answer to "Keep {name} as a friend?" at the end
 * of the story that made the character. Allowed in child mode for that story's child. `{ keep: true }`
 * brings it back in the child's stories; `false` leaves it in that story only. Answers once:
 * `{ id, keep: 'kept' | 'declined' }`. 409 `NOT_FROM_A_STORY`, `STORY_NOT_COMPLETE`; 404 `CHARACTER_NOT_FOUND`.
 */
export const POST = withRoute<'user', typeof Body, { characterId: string }>(
  { auth: 'user', body: Body, name: 'characters.keep' },
  async ({ user, body, params }) => keepFriend(await getDb(), user, params.characterId, body.keep)
);
