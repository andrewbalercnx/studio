import { NextResponse } from 'next/server';
import { getFirestore } from 'firebase-admin/firestore';
import { initFirebaseAdminApp } from '@/firebase/admin/app';
import { requireAdminUser } from '@/lib/server-auth';
import { AuthError } from '@/lib/auth-error';
import { imageSourceInputSchema, provenanceStatus, type ImageSource } from '@/lib/image-provenance';
import type { ImageStyleExampleImage } from '@/lib/types';

function respondError(status: number, message: string) {
  return NextResponse.json({ ok: false, errorMessage: message }, { status });
}

class NotFound extends Error {}

/**
 * POST /api/imageStyles/updateExampleImageSource — admin only.
 * Records where one Style example image came from (source page, licence,
 * rights holder, credit line, notes). Replaces the whole source.
 */
export async function POST(request: Request) {
  try {
    await initFirebaseAdminApp();
    const user = await requireAdminUser(request);

    const body = (await request.json().catch(() => null)) as
      | { imageStyleId?: unknown; exampleImageId?: unknown; source?: unknown }
      | null;
    const imageStyleId = body?.imageStyleId;
    const exampleImageId = body?.exampleImageId;
    if (!imageStyleId || typeof imageStyleId !== 'string') return respondError(400, 'Missing imageStyleId');
    if (!exampleImageId || typeof exampleImageId !== 'string') return respondError(400, 'Missing exampleImageId');

    const parsed = imageSourceInputSchema.safeParse(body?.source ?? null);
    if (!parsed.success) {
      return respondError(400, `Invalid source: ${parsed.error.issues[0]?.message ?? 'bad value'}`);
    }
    const source: ImageSource = { ...parsed.data, recordedAt: new Date(), recordedBy: user.uid };

    const firestore = getFirestore();
    const styleRef = firestore.collection('imageStyles').doc(imageStyleId);
    // Transaction: exampleImages is an array, so the write replaces it whole and must not race an upload or delete.
    const updated = await firestore.runTransaction(async (tx) => {
      const snap = await tx.get(styleRef);
      if (!snap.exists) throw new NotFound('Image style not found');
      const images = (snap.data()?.exampleImages ?? []) as ImageStyleExampleImage[];
      const index = images.findIndex((image) => image.id === exampleImageId);
      if (index < 0) throw new NotFound('Example image not found');
      const next = [...images];
      next[index] = { ...images[index], source };
      tx.update(styleRef, { exampleImages: next, updatedAt: new Date() });
      return next[index];
    });

    return NextResponse.json({
      ok: true,
      exampleImage: { ...updated, provenanceStatus: provenanceStatus(source) },
    });
  } catch (error: unknown) {
    if (error instanceof AuthError) return respondError(error.status, error.message);
    if (error instanceof NotFound) return respondError(404, error.message);
    console.error('[api/imageStyles/updateExampleImageSource] update error', error);
    return respondError(500, 'Failed to update image source');
  }
}
