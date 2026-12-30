/**
 * StoryType config for the `adventure` mode, read from today's `storyTypes`
 * collection (domain-model.md: StoryType keeps its name; prompts already live
 * on it as `promptConfig`). Models are chosen by purpose (ADR-0008); a story
 * type sets only temperature and token limits.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { storyTypeStoredSchema, type ArcStep, type StoryTypeAuthored, type StoryTypeCharacter, type StoryTypePromptConfig } from '@/lib/story-type-schema';

export const STORY_TYPES_COLLECTION = 'storyTypes';

export type StoryTypeConfig = {
  storyTypeId: string;
  name: string;
  shortDescription: string;
  status: 'live' | 'draft';
  ageFrom: number | null;
  ageTo: number | null;
  arcSteps: ArcStep[];
  promptConfig: StoryTypePromptConfig;
  /** Its own characters, cast when the story starts (engines/newcomers.ts). */
  characters: StoryTypeCharacter[];
};

/**
 * A stored `storyTypes` document through the one schema (src/lib/story-type-schema.ts).
 * A document that does not parse is left out, with a log line, rather than
 * guessed at: children never get a story type in a shape the engine was not built for.
 */
export function storyTypeFromDocument(storyTypeId: string, raw: Record<string, unknown>): StoryTypeConfig | null {
  const parsed = storyTypeStoredSchema.safeParse(raw);
  if (!parsed.success) {
    console.warn(`[creation/story-types] ${storyTypeId} is not a valid story type`, parsed.error.issues.slice(0, 3));
    return null;
  }
  return storyTypeConfigOf(storyTypeId, parsed.data);
}

/** The engine's view of a checked document (stored, or a draft under test). */
export function storyTypeConfigOf(storyTypeId: string, doc: StoryTypeAuthored): StoryTypeConfig {
  return {
    storyTypeId,
    name: doc.name,
    shortDescription: doc.shortDescription,
    status: doc.status,
    ageFrom: doc.ageFrom,
    ageTo: doc.ageTo,
    arcSteps: doc.arcTemplate.steps,
    promptConfig: doc.promptConfig,
    characters: doc.characters,
  };
}

export async function loadStoryType(db: Firestore, storyTypeId: string): Promise<StoryTypeConfig | null> {
  if (!storyTypeId || storyTypeId.includes('/')) return null;
  const snapshot = await db.collection(STORY_TYPES_COLLECTION).doc(storyTypeId).get();
  return snapshot.exists ? storyTypeFromDocument(snapshot.id, snapshot.data() ?? {}) : null;
}

/** Live StoryTypes suitable for a child of `age` (null = any), by name. */
export async function listStoryTypesForAge(db: Firestore, age: number | null): Promise<StoryTypeConfig[]> {
  const snapshot = await db.collection(STORY_TYPES_COLLECTION).where('status', '==', 'live').get();
  return snapshot.docs
    .map((doc) => storyTypeFromDocument(doc.id, doc.data()))
    .filter((t): t is StoryTypeConfig => t !== null)
    .filter((t) => age === null || ((t.ageFrom === null || age >= t.ageFrom) && (t.ageTo === null || age <= t.ageTo)))
    .sort((a, b) => a.name.localeCompare(b.name));
}
