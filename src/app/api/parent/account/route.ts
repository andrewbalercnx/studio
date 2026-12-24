import { getFeatureFlag } from '@/lib/feature-flags.server';
import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { readPlanLine } from '@/server/parent-home/plan-line';
import { readClosure } from '@/server/account-closure';

/**
 * GET /api/parent/account — the Account page's plan line: the family's stories and books left, the
 * live plan's name and when more come, worded as on the home; and the closure while the account is
 * closing (`closure`, else null). Response:
 * `{ ok: true, data: ParentAccount }` (`@storypic/shared-types`).
 */
export const GET = withRoute({ auth: 'user', name: 'parent.account' }, async ({ user }) => {
  const purchasing = await getFeatureFlag('purchasing', { uid: user.uid, email: user.email ?? undefined });
  const db = await getDb();
  const [plan, closure] = await Promise.all([readPlanLine(db, user.uid, { now: new Date(), purchasing }), readClosure(db, user.uid)]);
  return { plan, closure };
});
