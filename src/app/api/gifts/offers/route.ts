import { giftOffers, getGiftDeps } from '@/server/gifts';
import { readBearerToken, verifyUserToken, withRoute } from '@/server/http';

/**
 * GET /api/gifts/offers — the gifts for sale (`GiftOffers`). Open without signing in; a signed-in
 * visitor's token is used for the `purchasing` flag. `enabled: false` while gifts are not on sale.
 */
export const GET = withRoute({ auth: 'public', name: 'gifts.offers' }, async ({ request }) =>
  giftOffers(await getGiftDeps(), readBearerToken(request) ? await verifyUserToken(request) : null)
);
