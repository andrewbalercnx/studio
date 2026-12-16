import { getPurchaseDeps, topUpOffers } from '@/server/purchases';
import { withRoute } from '@/server/http';

/**
 * GET /api/purchases/offers — the top-ups this family can buy now:
 * `{ enabled, offers: TopUpOffer[] }`. `enabled` is false (and offers empty)
 * while the `purchasing` flag is off for the user or Stripe is not set up.
 */
export const GET = withRoute({ auth: 'user', name: 'purchases.offers' }, async ({ user }) => topUpOffers(await getPurchaseDeps(), user));
