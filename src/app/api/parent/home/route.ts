import { getFeatureFlag } from '@/lib/feature-flags.server';
import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { parentHome } from '@/server/parent-home/home';

/**
 * GET /api/parent/home — the parent home, decided on the server: what is waiting for the parent,
 * each child with one suggested next step, the newest Books in a parent's words with their next
 * action, and the plan line. Response: `{ ok: true, data: ParentHome }` (`@storypic/shared-types`).
 */
export const GET = withRoute({ auth: 'user', name: 'parent.home' }, async ({ user }) => {
  const purchasing = await getFeatureFlag('purchasing', { uid: user.uid, email: user.email ?? undefined });
  return parentHome(await getDb(), user, { now: new Date(), purchasing });
});
