import type { PrivateFileStore } from './service';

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

