/** Waiting animations: the library and each child's pick (purchasing phase 3d). */
import { getDb } from '../data/db';
import { firebaseBlobStore } from '../books/media';
import { getFeatureFlag } from '@/lib/feature-flags.server';
import type { WaitingAnimationDeps } from './service';

export * from './service';

export async function getWaitingAnimationDeps(): Promise<WaitingAnimationDeps> {
  return {
    db: await getDb(),
    blobs: firebaseBlobStore,
    now: () => new Date(),
    purchasingOn: (ownerUid) => getFeatureFlag('purchasing', { uid: ownerUid }),
  };
}
