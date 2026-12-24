import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { readFreeOffer } from '@/server/entitlements/free-offer';

/**
 * GET /api/free-plan — what a new family gets free, for the public landing page. Open without
 * signing in. Response: `{ ok: true, data: { offer: { stories, books, everyMonth, text } | null } }`;
 * `offer` is null when no active free plan gives stories or books.
 */
export const GET = withRoute({ auth: 'public', name: 'freePlan.offer' }, async () => ({ offer: await readFreeOffer(await getDb()) }));
