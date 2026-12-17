/**
 * Personal Styles: a family's own picture Style (docs/sprints/personal-styles/PLAN.md).
 */
import { getFeatureFlag } from '@/lib/feature-flags.server';
import { readPersonaFromRequest } from '@/lib/persona.server';
import { getDb } from '../data/db';
import { getJobRunner } from '../jobs';
import { defaultParentMailer } from '../parent-email/mailer';
import { firebasePrivateFileStore } from './files';
import type { ModerationDeps } from './moderation';
import type { ContentReportDeps } from './reports';
import type { PersonalStyleReviewDeps } from './review';
import type { PersonalStyleDeps } from './service';

export * from './service';
export * from './review';
export * from './choices';
export * from './moderation';
export * from './reports';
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
  return getModerationDeps();
}

export async function getModerationDeps(): Promise<ModerationDeps> {
  const db = await getDb(); // also initialises the Admin app for getAuth()
  return { db, files: firebasePrivateFileStore, runner: getJobRunner(), now: () => new Date(), mailer: await defaultParentMailer() };
}

export async function getContentReportDeps(): Promise<ContentReportDeps> {
  return { db: await getDb(), now: () => new Date() };
}
