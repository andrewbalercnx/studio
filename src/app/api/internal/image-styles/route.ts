import { randomUUID } from 'node:crypto';
import { getStoryBucket } from '@/firebase/admin/storage';
import { BadRequestError, ok, withRoute } from '@/server/http';
import { assertSecretOrAdmin } from '@/server/http/secret-or-admin';
import { getDb } from '@/server/data/db';
import { importStyle, importStyleBodySchema } from '@/server/catalog/style-import';
import { imageStyleSampleFlow } from '@/ai/flows/image-style-sample-flow';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function fetchImage(url: string): Promise<{ buffer: Buffer; mimeType: string }> {
  const response = await fetch(url, { headers: { 'User-Agent': 'StoryPic-ImageFetcher/1.0' }, redirect: 'follow' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const mimeType = (response.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
  return { buffer: Buffer.from(await response.arrayBuffer()), mimeType };
}

async function storeImage(storagePath: string, buffer: Buffer, mimeType: string): Promise<string> {
  const bucket = await getStoryBucket();
  const token = randomUUID();
  await bucket.file(storagePath).save(buffer, {
    contentType: mimeType,
    resumable: false,
    metadata: { cacheControl: 'public,max-age=31536000', metadata: { firebaseStorageDownloadTokens: token } },
  });
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(storagePath)}?alt=media&token=${token}`;
}

/**
 * POST /api/internal/image-styles — create a Style from up to five reference
 * images, each fetched from its holder and stored with its source record, then
 * generate the Style's sample (selection) image. Admin or X-Internal-Secret.
 * 201 `{ style, sample: { ok, imageUrl?, errorMessage? } }`; 409 if the styleId exists.
 */
export const POST = withRoute(
  { auth: 'public', name: 'imageStyles.internal.import' },
  async ({ request }) => {
    // Credentials first, so an unauthenticated caller learns nothing about the body rules.
    const caller = await assertSecretOrAdmin(request);
    const parsed = importStyleBodySchema.safeParse(await request.json().catch(() => undefined));
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new BadRequestError(`Request body failed validation (${first?.path.join('.') ?? ''}: ${first?.message ?? 'invalid'})`, {
        code: 'INVALID_BODY',
      });
    }
    const body = parsed.data;
    const recordedBy = caller.kind === 'admin' ? caller.uid : 'internal-import';
    const style = await importStyle({ db: await getDb(), fetchImage, storeImage }, body, recordedBy);
    const sample = await imageStyleSampleFlow({ imageStyleId: style.styleId });
    return ok({ style, sample }, 201);
  },
);
