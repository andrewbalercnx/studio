import { getFeatureFlag } from '@/lib/feature-flags.server';
import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { readPlanLine } from '@/server/parent-home/plan-line';

/**
 * GET /api/parent/account — the Account page's plan line: the family's stories and books left, the
 * live plan's name and when more come, worded as on the home. Response:
 * `{ ok: true, data: ParentAccount }` (`@storypic/shared-types`).
 */
export const GET = withRoute({ auth: 'user', name: 'parent.account' }, async ({ user }) => {
  const purchasing = await getFeatureFlag('purchasing', { uid: user.uid, email: user.email ?? undefined });
  return { plan: await readPlanLine(await getDb(), user.uid, { now: new Date(), purchasing }) };
});
