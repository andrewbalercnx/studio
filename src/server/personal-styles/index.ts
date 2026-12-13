/**
 * Personal Styles: a family's own picture Style (docs/sprints/personal-styles/PLAN.md).
 */
import { getFeatureFlag } from '@/lib/feature-flags.server';
import { readPersonaFromRequest } from '@/lib/persona.server';
import { getDb } from '../data/db';
import { getJobRunner } from '../jobs';
import { firebasePrivateFileStore } from './files';
import type { PersonalStyleReviewDeps } from './review';
import type { PersonalStyleDeps } from './service';

export * from './service';
export * from './review';
export * from './choices';
export { firebasePrivateFileStore } from './files';

export async function getPersonalStyleDeps(): Promise<PersonalStyleDeps> {
  return {
    db: await getDb(),
    files: firebasePrivateFileStore,
    runner: getJobRunner(),
    now: () => new Date(),
    enabledFor: (user) => getFeatureFlag('personal_styles', { uid: user.uid, email: user.email ?? undefined }),
    activeChildPersona: async (user) => {
      const persona = await readPersonaFromRequest();
      return persona && persona.uid === user.uid ? persona.childId : null;
    },
  };
}

export async function getPersonalStyleReviewDeps(): Promise<PersonalStyleReviewDeps> {
  return { db: await getDb(), files: firebasePrivateFileStore, runner: getJobRunner(), now: () => new Date() };
}
