import { withRoute } from '@/server/http';
import { getErasureDeps, runClosures } from '@/server/account-closure';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/internal/account-closures/run — Cloud Scheduler, once a day, with an OIDC token for the
 * job invoker service account. Deletes every account whose 30 days of closing are over (all but the
 * order and payment records). A family that fails is tried again the next day.
 * 200 `{ due, erased: [{ uid, deleted, ordersKept }], failed: [{ uid, error }] }`.
 */
export const POST = withRoute({ auth: 'internal', name: 'internal/account-closures/run' }, async () => runClosures(await getErasureDeps()));
