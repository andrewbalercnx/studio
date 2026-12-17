/** Waiting animations: the library and each child's pick (purchasing phase 3d). */
import { getDb } from '../data/db';
import { firebaseBlobStore } from '../books/media';
import { getJobRunner } from '../jobs';
import { getFeatureFlag } from '@/lib/feature-flags.server';
import type { GenerateDeps } from './generate';
import type { WaitingAnimationDeps } from './service';

export * from './service';
export { generateForLibrary } from './generate';

export async function getWaitingAnimationDeps(): Promise<WaitingAnimationDeps & GenerateDeps> {
  return {
    db: await getDb(),
    blobs: firebaseBlobStore,
    now: () => new Date(),
    purchasingOn: (ownerUid) => getFeatureFlag('purchasing', { uid: ownerUid }),
    runner: getJobRunner(),
  };
}
