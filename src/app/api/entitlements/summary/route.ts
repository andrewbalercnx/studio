import { NextResponse } from 'next/server';
import { ownerOf } from '@/server/characters/entities';
import { createLogger, generateRequestId } from '@/lib/server-logger';
import { requireAuthenticatedUser } from '@/lib/server-auth';
import { AuthError } from '@/lib/auth-error';
import { getServerFirestore } from '@/lib/server-firestore';
import { readLots } from '@/server/entitlements/ledger';
import { remaining } from '@/server/entitlements/lots';
import type { EntitlementSummary } from '@/lib/types';
import { getFeatureFlag } from '@/lib/feature-flags.server';

/**
 * GET /api/entitlements/summary[?childId=...]
 *
 * Read-only roll-up of how much the caller's family has left to create, for "X stories left" UI.
 * Server-first: the remaining counts are resolved server-side (live lots of the child plus the
 * family's) so every client renders the same numbers. Never writes the ledger.
 *
 * When `childId` is supplied it is verified to belong to the caller and the counts include that
 * child's own lots plus the family's; otherwise only the family's lots are counted.
 *
 * Response: `{ ok, story: { remaining }, storybook: { remaining }, aiCredits: { remaining } | null }`;
 * `aiCredits` is the family's AI credits, null while the `purchasing` flag is off for the family.
 */
export async function GET(request: Request) {
  const requestId = generateRequestId();
  const logger = createLogger({ route: '/api/entitlements/summary', method: 'GET', requestId });

  try {
    const user = await requireAuthenticatedUser(request);
    const uid = user.uid;

    const url = new URL(request.url);
    const childId = url.searchParams.get('childId') || undefined;

    const firestore = await getServerFirestore();
    if (childId) {
      const childSnap = await firestore.collection('children').doc(childId).get();
      if (!childSnap.exists || ownerOf(childSnap.data() ?? {}) !== uid) {
        logger.warn('Child ownership verification failed', { uid, childId });
        return NextResponse.json(
          { ok: false, errorMessage: 'Child not found', requestId },
          { status: 403 },
        );
      }
    }

    const now = new Date();
    const [lots, purchasing] = await Promise.all([readLots(firestore, uid, now), getFeatureFlag('purchasing', { uid, email: user.email ?? undefined })]);
    const summary: EntitlementSummary = {
      story: { remaining: remaining(lots, 'story_allowance', childId ?? null, now) },
      storybook: { remaining: remaining(lots, 'storybook_allowance', childId ?? null, now) },
      aiCredits: purchasing ? { remaining: remaining(lots, 'ai_credit', null, now) } : null,
    };

    return NextResponse.json({ ok: true, ...summary, requestId });
  } catch (error: any) {
    if (error instanceof AuthError) {
      const statusCode = error.code === 'UNAUTHENTICATED' ? 401 : 403;
      return NextResponse.json(
        { ok: false, errorMessage: error.message, requestId },
        { status: statusCode },
      );
    }

    logger.error('Unhandled exception', error);
    return NextResponse.json(
      { ok: false, errorMessage: error?.message || 'Failed to summarize entitlements', requestId },
      { status: 500 },
    );
  }
}
