/**
 * "Keep {name} as a friend?": at the end of a story the child answers once for each character the
 * story made (`StoryView.newFriends`). A kept character comes back in that child's stories (casting
 * reads `inFamily`); one declined or never answered stays only in the story that made it. Sharing a
 * kept character with the other children, or removing it, stays with the parent (the child page).
 *
 * The child answers in child mode, so the persona scope is the story's child: a child can answer only
 * for characters from their own story.
 */
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { isTargetStory } from '../books/story-source';
import { BadRequestError, ConflictError, NotFoundError } from '../errors';
import { assertOwner, type VerifiedUser } from '../http';

export type KeepAnswer = { id: string; keep: 'kept' | 'declined' };

function notFound(id: string): NotFoundError {
  return new NotFoundError('Character not found', { code: 'CHARACTER_NOT_FOUND', details: { id } });
}

/** Record the child's answer. Answering again changes nothing and returns the first answer. */
export async function keepFriend(db: Firestore, user: VerifiedUser, characterId: string, keep: boolean): Promise<KeepAnswer> {
  if (!characterId || characterId.includes('/')) throw new BadRequestError('Missing character id');
  const ref = db.collection('characters').doc(characterId);
  const data = (await ref.get()).data();
  if (!data || (data.deletedAt !== undefined && data.deletedAt !== null) || data.ownerUid !== user.uid) throw notFound(characterId);
  const storyId = typeof data.originStoryId === 'string' ? data.originStoryId : null;
  if (data.origin !== 'story' || !storyId) {
    throw new ConflictError('Only a character made in a story can be kept', { code: 'NOT_FROM_A_STORY' });
  }
  const story = (await db.collection('stories').doc(storyId).get()).data();
  if (!story || !isTargetStory(story)) throw notFound(characterId);
  // The persona check: in child mode, only the child whose story made the character answers.
  await assertOwner(user, { ownerUid: story.ownerUid, childId: story.childId }, 'Story');
  if (story.status !== 'complete') throw new ConflictError('The story is not finished yet', { code: 'STORY_NOT_COMPLETE' });

  return db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data();
    if (current?.keep === 'kept' || current?.keep === 'declined') return { id: characterId, keep: current.keep };
    const answer = keep ? 'kept' : 'declined';
    tx.update(ref, { keep: answer, keepAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    return { id: characterId, keep: answer };
  });
}
