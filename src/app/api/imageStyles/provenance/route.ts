import { NextResponse } from 'next/server';
import { getFirestore } from 'firebase-admin/firestore';
import { initFirebaseAdminApp } from '@/firebase/admin/app';
import { requireAdminUser } from '@/lib/server-auth';
import { AuthError } from '@/lib/auth-error';
import { auditStyles } from '@/server/catalog/style-provenance';

/**
 * GET /api/imageStyles/provenance — admin only.
 * Where every Style example image came from, with a status per image and
 * counts per Style and overall, so untraced reference images can be found.
 */
export async function GET(request: Request) {
  try {
    await initFirebaseAdminApp();
    await requireAdminUser(request);

    const snapshot = await getFirestore().collection('imageStyles').get();
    const audit = auditStyles(snapshot.docs.map((doc) => ({ id: doc.id, data: doc.data() })));
    return NextResponse.json({ ok: true, ...audit });
  } catch (error: unknown) {
    if (error instanceof AuthError) {
      return NextResponse.json({ ok: false, errorMessage: error.message }, { status: error.status });
    }
    console.error('[api/imageStyles/provenance] audit error', error);
    return NextResponse.json({ ok: false, errorMessage: 'Failed to load image provenance' }, { status: 500 });
  }
}
