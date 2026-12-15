import { z } from 'zod';
import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { getStoryBucket } from '@/firebase/admin/storage';
import { generateStoryTypeMusic, MUSIC_DEFAULT_MS } from '@/server/catalog/story-type-music';

export const dynamic = 'force-dynamic';

const Body = z.object({
  storyTypeId: z.string().min(1),
  /** 30 000–60 000 ms (clamped); default 45 000. */
  durationMs: z.number().int().positive().optional(),
});

/**
 * POST /api/music/generate — compose a story type's background track from its
 * saved `backgroundMusic.prompt` (ElevenLabs), store it and record it on the
 * story type. Writers and admins. `{ storyTypeId, durationMs? }` → `{ audioUrl, durationMs }`.
 */
export const POST = withRoute({ auth: 'user', body: Body, name: 'music.generate' }, async ({ user, body }) =>
  generateStoryTypeMusic(
    { db: await getDb(), bucket: getStoryBucket, fetch, apiKey: process.env.ELEVENLABS_API_KEY },
    { kind: 'user', user },
    body.storyTypeId,
    body.durationMs ?? MUSIC_DEFAULT_MS
  )
);
