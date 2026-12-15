/**
 * A story type's background track: composed by the ElevenLabs Music API from
 * the story type's saved `backgroundMusic.prompt`, stored in Firebase Storage,
 * and recorded on the document through `recordStoryTypeMusic` (server-owned
 * fields). The player reads it through `src/server/creation/music.ts`.
 */
import { randomUUID } from 'crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type { Bucket } from '@google-cloud/storage';
import { BadRequestError, ForbiddenError, ServiceUnavailableError } from '../errors';
import { readStoryType, recordStoryTypeMusic, type StoryTypeCaller } from './story-type-authoring';
import { isPrivileged } from '../http/auth';

export const MUSIC_MIN_MS = 30_000;
export const MUSIC_MAX_MS = 60_000;
export const MUSIC_DEFAULT_MS = 45_000;

export type StoryTypeMusicDeps = {
  db: Firestore;
  bucket: () => Promise<Bucket>;
  fetch: typeof fetch;
  apiKey: string | undefined;
};

export async function generateStoryTypeMusic(
  deps: StoryTypeMusicDeps,
  caller: StoryTypeCaller,
  storyTypeId: string,
  durationMs: number = MUSIC_DEFAULT_MS
): Promise<{ audioUrl: string; durationMs: number }> {
  if (caller.kind === 'user' && !isPrivileged(caller.user)) throw new ForbiddenError('Writer access required');
  const storyType = await readStoryType(deps.db, storyTypeId);
  const prompt = storyType.backgroundMusic?.prompt;
  if (!prompt) throw new BadRequestError('Save a music prompt for this story type first', { code: 'NO_MUSIC_PROMPT' });
  if (!deps.apiKey) throw new ServiceUnavailableError('The music service is not configured', { code: 'MUSIC_NOT_CONFIGURED' });
  const length = Math.min(Math.max(Math.round(durationMs), MUSIC_MIN_MS), MUSIC_MAX_MS);

  await recordStoryTypeMusic(deps.db, storyTypeId, { status: 'generating' });
  try {
    const response = await deps.fetch('https://api.elevenlabs.io/v1/music', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'xi-api-key': deps.apiKey },
      body: JSON.stringify({ prompt, music_length_ms: length, force_instrumental: true }),
    });
    if (!response.ok) {
      console.error(`[story-type-music] ElevenLabs ${response.status}: ${await response.text()}`);
      throw new ServiceUnavailableError(`Music generation failed (${response.status})`, { code: 'MUSIC_FAILED' });
    }
    const audio = Buffer.from(await response.arrayBuffer());
    const bucket = await deps.bucket();
    const token = randomUUID();
    const storagePath = `story-types/${storyTypeId}/background-music.mp3`;
    await bucket.file(storagePath).save(audio, {
      contentType: 'audio/mpeg',
      resumable: false,
      metadata: {
        cacheControl: 'public,max-age=31536000',
        metadata: { storyTypeId, durationMs: String(length), firebaseStorageDownloadTokens: token },
      },
    });
    const audioUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(storagePath)}?alt=media&token=${token}`;
    await recordStoryTypeMusic(deps.db, storyTypeId, { status: 'ready', audioUrl, storagePath, durationMs: length });
    return { audioUrl, durationMs: length };
  } catch (error) {
    await recordStoryTypeMusic(deps.db, storyTypeId, { status: 'error', message: (error as Error)?.message || 'Unknown error' });
    throw error;
  }
}
