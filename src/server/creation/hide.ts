/**
 * Hidden Stories: a child's ✕ puts a Story away (`hiddenAt`), which takes it
 * out of every list the child sees. Only a grown-up sees it again, and only a
 * grown-up brings it back or deletes it.
 *
 *   hideStory     POST   /api/stories/{id}/hide     the child (or a grown-up)
 *   unhideStory   POST   /api/stories/{id}/unhide   grown-up only
 *   deleteStory   DELETE /api/stories/{id}          grown-up only, unfinished Stories
 *   listHiddenStoriesForChild  GET /api/stories/hidden?childId=…  grown-up only
 *
 * "Grown-up only" means no child-mode persona is active for the caller, the
 * same rule asks and picture styles use. A hidden Story keeps its status, so a
 * Story still being made carries on where it stopped once it is unhidden.
 */
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { StoryView } from '@storypic/shared-types';
import { stories } from '../data/repositories';
import { ConflictError, ForbiddenError } from '../errors';
import type { VerifiedUser } from '../http';
import { storagePathOfUrl, type BlobStore } from '../books/media';
import { loadOwnedStory } from './service';
import { listStoryViews, requireOwnChild } from './views';

export type HiddenStoryDeps = {
  db: Firestore;
  /** The child whose app the caller is in (child-mode persona), or null for a grown-up. */
  activeChildPersona: (user: VerifiedUser) => Promise<string | null>;
  /** Deletes a deleted Story's spoken-turn clips. */
  blobs: Pick<BlobStore, 'delete'>;
};

export type HiddenStoryView = StoryView & { hiddenAt: string | null };

/** A child can put away a Story being made, or one that got stuck finishing. */
const HIDEABLE = new Set(['creating', 'failed']);

async function assertGrownUp(deps: HiddenStoryDeps, user: VerifiedUser): Promise<void> {
  if (await deps.activeChildPersona(user)) throw new ForbiddenError('Ask a grown-up to do this', { code: 'PARENT_ONLY' });
}

export async function hideStory(deps: HiddenStoryDeps, user: VerifiedUser, storyId: string): Promise<{ storyId: string; hidden: true }> {
  await loadOwnedStory(deps.db, user, storyId);
  const repo = stories.using(deps.db);
  return deps.db.runTransaction(async (tx) => {
    const story = await repo.requireIn(tx, storyId);
    if (story.hiddenAt) return { storyId, hidden: true as const };
    if (!HIDEABLE.has(story.status)) {
      throw new ConflictError('Only a story being made can be put away', { code: 'STORY_NOT_HIDEABLE', details: { status: story.status } });
    }
    await repo.updateIn(tx, storyId, { hiddenAt: FieldValue.serverTimestamp() });
    return { storyId, hidden: true as const };
  });
}

export async function unhideStory(deps: HiddenStoryDeps, user: VerifiedUser, storyId: string): Promise<{ storyId: string; hidden: false }> {
  await assertGrownUp(deps, user);
  await loadOwnedStory(deps.db, user, storyId);
  await stories.using(deps.db).update(storyId, { hiddenAt: null });
  return { storyId, hidden: false };
}

/**
 * Delete an unfinished Story: its turns, their spoken clips, and the story-made
 * characters nobody kept. A Story that is finishing or complete has a book, so
 * it is refused (409 STORY_HAS_BOOK). Deleting a missing Story is a 404.
 */
export async function deleteStory(deps: HiddenStoryDeps, user: VerifiedUser, storyId: string): Promise<{ storyId: string; deleted: true }> {
  await assertGrownUp(deps, user);
  const story = await loadOwnedStory(deps.db, user, storyId);
  if (!HIDEABLE.has(story.status)) {
    throw new ConflictError('A finished story is kept with its book', { code: 'STORY_HAS_BOOK', details: { status: story.status } });
  }
  const storyRef = deps.db.collection('stories').doc(storyId);
  const [turnSnap, castSnap] = await Promise.all([
    storyRef.collection('turns').get(),
    deps.db.collection('characters').where('ownerUid', '==', story.ownerUid).where('originStoryId', '==', storyId).get(),
  ]);
  const clips = turnSnap.docs.flatMap((doc) => {
    const narration = doc.data().narration as { promptUrl?: string | null; optionUrls?: Record<string, string> } | null | undefined;
    if (!narration) return [];
    return [narration.promptUrl ?? null, ...Object.values(narration.optionUrls ?? {})].filter((url): url is string => typeof url === 'string');
  });
  await deps.db.runTransaction(async (tx) => {
    // Checked again inside: the last answer may have started finishing meanwhile.
    const current = await stories.using(deps.db).requireIn(tx, storyId);
    if (!HIDEABLE.has(current.status)) {
      throw new ConflictError('A finished story is kept with its book', { code: 'STORY_HAS_BOOK', details: { status: current.status } });
    }
    for (const doc of turnSnap.docs) tx.delete(doc.ref);
    for (const doc of castSnap.docs) if (doc.data().keep !== 'kept') tx.delete(doc.ref);
    tx.delete(storyRef);
  });
  await Promise.all(
    clips
      .map(storagePathOfUrl)
      .filter((path): path is string => path !== null)
      .map((path) => deps.blobs.delete?.(path).catch((err) => console.warn('[deleteStory] clip not deleted', path, err)))
  );
  return { storyId, deleted: true };
}

/** One child's hidden Stories, newest first: the grown-up's list to unhide or delete from. */
export async function listHiddenStoriesForChild(deps: HiddenStoryDeps, user: VerifiedUser, childId: string): Promise<HiddenStoryView[]> {
  await assertGrownUp(deps, user);
  const { ownerUid } = await requireOwnChild(deps.db, user, childId);
  return listStoryViews(deps.db, ownerUid, { childId, hidden: true });
}
