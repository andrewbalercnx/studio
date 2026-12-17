import { z } from 'zod';
import { getFeatureFlag } from '@/lib/feature-flags.server';
import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { dismissSuggestion, parentHome, SUGGESTION_ORDER } from '@/server/parent-home/home';
import type { ParentHomeSuggestionKind } from '@storypic/shared-types';

const Body = z.object({ childId: z.string().min(1), kind: z.enum(SUGGESTION_ORDER as [ParentHomeSuggestionKind, ...ParentHomeSuggestionKind[]]) });

/**
 * POST /api/parent/home/dismiss `{ childId, kind }` — "Not now" on a child's suggestion. The step is
 * remembered (`users/{uid}.homeDismissed`) and the answer is the home with the next step in its place.
 * 404 `CHILD_NOT_FOUND` for a child that is not the caller's.
 */
export const POST = withRoute<'user', typeof Body>({ auth: 'user', body: Body, name: 'parent.home.dismiss' }, async ({ user, body }) => {
  const db = await getDb();
  await dismissSuggestion(db, user, body.childId, body.kind);
  const purchasing = await getFeatureFlag('purchasing', { uid: user.uid, email: user.email ?? undefined });
  return parentHome(db, user, { now: new Date(), purchasing });
});
