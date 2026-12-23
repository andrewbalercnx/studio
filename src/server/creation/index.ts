/**
 * Creation (slice 5.3): Stories made by a child and the AI in one of five
 * modes, behind one interface and three routes.
 * See docs/architecture/target/slices/5.3-creation-server.md.
 */
import { getFeatureFlag } from '@/lib/feature-flags.server';
import { readPersonaFromRequest } from '@/lib/persona.server';
import { firebaseBlobStore } from '../books/media';
import { getDb } from '../data/db';
import { getJobRunner } from '../jobs';
import { defaultEngineDeps, defaultTurnVoiceDeps } from './deps';
import type { HiddenStoryDeps } from './hide';
import type { CreationServiceDeps } from './service';

export * from './service';
export * from './views';
export { hideStory, unhideStory, deleteStory, listHiddenStoriesForChild, type HiddenStoryDeps, type HiddenStoryView } from './hide';
export { ageInYears } from './context';
export { getStoryMusic, type StoryMusicView } from './music';
export { STORY_FINISH_KIND, registerCreationJobs, finishSpec } from './finish';
export { MODE_SOURCE_IDS, listCreationModes, loadCreationMode, type CreationMode } from './modes';
export type { ChildInput, CreationModeEngine, Done, Turn } from './engine';

/** Production service dependencies: Admin SDK Firestore, the process-wide job runner, the AI harness. */
export async function getCreationServiceDeps(): Promise<CreationServiceDeps> {
  const db = await getDb();
  return {
    db,
    runner: getJobRunner(),
    engines: await defaultEngineDeps(db),
    voice: await defaultTurnVoiceDeps(),
    purchasingOn: (ownerUid) => getFeatureFlag('purchasing', { uid: ownerUid }),
  };
}

/** Firestore for the read routes (no engines or job runner needed). */
export async function getCreationReadDb() {
  return getDb();
}

/** Hiding, unhiding and deleting Stories (hide.ts): grown-up checks read the child-mode persona cookie. */
export async function getHiddenStoryDeps(): Promise<HiddenStoryDeps> {
  return {
    db: await getDb(),
    activeChildPersona: async (user) => {
      const persona = await readPersonaFromRequest();
      return persona && persona.uid === user.uid ? persona.childId : null;
    },
    blobs: firebaseBlobStore,
  };
}
