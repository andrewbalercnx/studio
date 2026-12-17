/** Admin: start making a waiting animation from a description (the `waitingAnimation.make` job). */
import { FieldValue } from 'firebase-admin/firestore';
import type { WaitingAnimationAdminView } from '@storypic/shared-types';
import type { VerifiedUser } from '../http';
import type { JobRunner } from '../jobs/runner';
import { makeSpec } from './jobs';
import { WAITING_ANIMATIONS, listLibrary, readyPlacement, type WaitingAnimationDeps } from './service';

export type GenerateDeps = Pick<WaitingAnimationDeps, 'db'> & { runner: Pick<JobRunner, 'enqueue'> };

/**
 * Add a `generating` animation to the library and queue the job that draws and animates it. It
 * stays out of the parents' choices (and can't be the default) until the video is stored.
 */
export async function generateForLibrary(deps: GenerateDeps, admin: VerifiedUser, input: { name: string; prompt: string }): Promise<WaitingAnimationAdminView[]> {
  const ref = deps.db.collection(WAITING_ANIMATIONS).doc();
  const { order } = await readyPlacement(deps.db);
  await ref.set({
    name: input.name.trim(),
    prompt: input.prompt.trim(),
    status: 'generating',
    source: 'generated',
    url: null,
    isDefault: false,
    active: false,
    order,
    createdBy: admin.email ?? admin.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await deps.runner.enqueue([makeSpec(ref.id, admin.uid)]);
  return listLibrary(deps.db);
}
