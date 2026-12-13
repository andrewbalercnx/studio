/**
 * Personal Styles: a family's own picture Style (docs/sprints/personal-styles/PLAN.md).
 */
import { getFeatureFlag } from '@/lib/feature-flags.server';
import { readPersonaFromRequest } from '@/lib/persona.server';
import { getDb } from '../data/db';
import type { PersonalStyleDeps, PrivateFileStore } from './service';

export * from './service';

/** Firebase Storage without download tokens; files are read back through the Admin SDK only. */
export const firebasePrivateFileStore: PrivateFileStore = {
  async save(storagePath, data, contentType, metadata) {
    const { getStoryBucket } = await import('@/firebase/admin/storage');
    const bucket = await getStoryBucket();
    await bucket.file(storagePath).save(data, { contentType, resumable: false, metadata: { cacheControl: 'private, max-age=0', metadata } });
    return { storagePath, url: `gs://${bucket.name}/${storagePath}` };
  },
  async read(storagePath) {
    const { getStoryBucket } = await import('@/firebase/admin/storage');
    const file = (await getStoryBucket()).file(storagePath);
    try {
      const [[data], [metadata]] = await Promise.all([file.download(), file.getMetadata()]);
      return { data, contentType: typeof metadata.contentType === 'string' ? metadata.contentType : 'application/octet-stream' };
    } catch (error) {
      if ((error as { code?: number })?.code === 404) return null;
      throw error;
    }
  },
  async delete(storagePath) {
    const { getStoryBucket } = await import('@/firebase/admin/storage');
    await (await getStoryBucket()).file(storagePath).delete({ ignoreNotFound: true });
  },
};

export async function getPersonalStyleDeps(): Promise<PersonalStyleDeps> {
  return {
    db: await getDb(),
    files: firebasePrivateFileStore,
    now: () => new Date(),
    enabledFor: (user) => getFeatureFlag('personal_styles', { uid: user.uid, email: user.email ?? undefined }),
    activeChildPersona: async (user) => {
      const persona = await readPersonaFromRequest();
      return persona && persona.uid === user.uid ? persona.childId : null;
    },
  };
}
