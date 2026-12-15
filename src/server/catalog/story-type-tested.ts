/**
 * The one rule for what a child may be given: a live story type has a judged
 * story test of exactly what it says.
 *
 * A test is of a story type's content, not of a moment: each test keeps a
 * hash of the document it played (`storyTests.storyTypeHash`), status and
 * music left out, so a draft played inline under the type's id and the saved
 * type with the same words are the same story. Tests started before the hash
 * was kept count for the version (`updatedAt`) they played, while it is still
 * the current one.
 *
 * Every write that leaves a story type live goes through `assertTestedForLive`
 * (story-type-authoring.ts: replace, restore, status or age change; admin page
 * and MCP alike). Andrew chose refusing over flagging on 2026-12-15, after all
 * 16 live types were rewritten that day with no test: children never get a
 * version nobody has judged, and an urgent fix takes one inline test first.
 */
import { createHash } from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { ConflictError } from '../errors';
import { authoredPartOf, storyTypeAuthoredSchema, type StoryTypeStored } from '@/lib/story-type-schema';

export const STORY_TESTS = 'storyTests';

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable((value as Record<string, unknown>)[key])]));
  }
  return value;
}

/** What a story type says, whatever its status or music track. Null when the document is not a story type. */
export function storyTypeContentHash(raw: Record<string, unknown>): string | null {
  const { id: _id, ...rest } = raw;
  const parsed = storyTypeAuthoredSchema.safeParse(rest);
  if (!parsed.success) return null;
  const { status: _s, backgroundMusic: _m, ...content } = parsed.data;
  return createHash('sha256').update(JSON.stringify(stable(content))).digest('hex').slice(0, 32);
}

/** The content hash of a saved story type. */
export function storedStoryTypeHash(stored: StoryTypeStored): string | null {
  return storyTypeContentHash(authoredPartOf(stored) as unknown as Record<string, unknown>);
}

/** What a story type is now: its content hash, and its version (for tests from before the hash). */
export type TestedAs = { hash: string | null; version: string | null };

type TestFields = { judged: boolean; draft: boolean; storyTypeVersion: string | null; storyTypeHash?: string | null };

/** Whether a test is a judged test of the story type as it stands. */
export function countsAsTestOf(test: TestFields, at: TestedAs): boolean {
  if (!test.judged) return false;
  if (test.storyTypeHash) return at.hash !== null && test.storyTypeHash === at.hash;
  return !test.draft && at.version !== null && test.storyTypeVersion === at.version;
}

/** Refuses a write that would leave a story type live without a judged test of what it then says. */
export async function assertTestedForLive(db: Firestore, tx: Transaction, storyTypeId: string, at: TestedAs): Promise<void> {
  const tests = await tx.get(db.collection(STORY_TESTS).where('storyTypeId', '==', storyTypeId));
  if (tests.docs.some((doc) => countsAsTestOf(doc.data() as TestFields, at))) return;
  throw new ConflictError(
    'A live story type needs a judged story test of exactly this content: play the document as a draft under this id (start_story_test with storyType), judge it, then save the same document',
    { code: 'NOT_TESTED', details: { storyTypeId, contentHash: at.hash } }
  );
}
