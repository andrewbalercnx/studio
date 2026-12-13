/**
 * Background music while a Story is being made.
 *
 *   GET /api/stories/{storyId}/music   getStoryMusic
 *
 * Music is generated per StoryType and per creation mode by the admin music
 * tools (ElevenLabs, `POST /api/music/generate` and `…/generate-generator`)
 * and stored as `backgroundMusic.audioUrl` on the config document. A Story
 * plays its StoryType's music (adventure mode), else its mode's, else a
 * default: the track of a live StoryType that has one, picked by the Story's
 * id so one Story always hears the same track (a new StoryType made without
 * music still has some). The child's
 * `musicEnabled` preference (default on) comes back too, so a client only
 * plays and toggles: which track, and whether, is decided here.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { stories } from '../data/repositories';
import { BadRequestError, NotFoundError } from '../errors';
import { assertOwner, type VerifiedUser } from '../http';
import { isTargetStory } from '../books/story-source';
import { MODE_SOURCE_IDS, STORY_GENERATORS_COLLECTION } from './modes';
import { STORY_TYPES_COLLECTION } from './story-types';

export type StoryMusicView = {
  /** The track to loop while the Story is `creating`; null when none has been generated. */
  audioUrl: string | null;
  /** Where the track comes from, for diagnostics. */
  source: 'storyType' | 'mode' | 'default' | null;
  /** The child's preference (`children.musicEnabled`, default true). */
  musicEnabled: boolean;
};

function audioUrlOf(data: Record<string, unknown> | undefined): string | null {
  const music = data?.backgroundMusic as { audioUrl?: unknown } | undefined;
  return typeof music?.audioUrl === 'string' && music.audioUrl.trim() ? music.audioUrl.trim() : null;
}

/** A track for a Story whose type and mode have none: one live StoryType's, stable per Story. */
async function defaultTrack(db: Firestore, storyId: string): Promise<string | null> {
  const snapshot = await db.collection(STORY_TYPES_COLLECTION).get();
  const tracks = snapshot.docs
    .filter((doc) => doc.data().status === 'live')
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((doc) => audioUrlOf(doc.data()))
    .filter((url): url is string => !!url);
  if (tracks.length === 0) return null;
  let hash = 0;
  for (const ch of storyId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return tracks[hash % tracks.length];
}

export async function getStoryMusic(db: Firestore, user: VerifiedUser, storyId: string): Promise<StoryMusicView> {
  if (!storyId || storyId.includes('/')) throw new BadRequestError('Missing story id');
  const snapshot = await db.collection('stories').doc(storyId).get();
  if (!snapshot.exists || !isTargetStory(snapshot.data())) {
    throw new NotFoundError('Story not found', { code: 'STORY_NOT_FOUND', details: { id: storyId } });
  }
  const story = stories.using(db).parse(snapshot);
  await assertOwner(user, story, 'Story');

  const [typeDoc, modeDoc, childDoc] = await Promise.all([
    story.storyTypeId ? db.collection(STORY_TYPES_COLLECTION).doc(story.storyTypeId).get() : null,
    db.collection(STORY_GENERATORS_COLLECTION).doc(MODE_SOURCE_IDS[story.modeId]).get(),
    db.collection('children').doc(story.childId).get(),
  ]);
  const fromType = audioUrlOf(typeDoc?.data());
  const fromMode = audioUrlOf(modeDoc.data());
  const fromDefault = fromType ?? fromMode ? null : await defaultTrack(db, story.id);
  const childData = childDoc.data();
  // Only the Story's own family's child counts (assertOwner checked the Story).
  const musicEnabled = childData?.ownerUid === story.ownerUid ? childData?.musicEnabled !== false : true;
  return {
    audioUrl: fromType ?? fromMode ?? fromDefault,
    source: fromType ? 'storyType' : fromMode ? 'mode' : fromDefault ? 'default' : null,
    musicEnabled,
  };
}
