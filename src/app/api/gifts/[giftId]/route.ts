import { getGiftDeps, giftForBuyer } from '@/server/gifts';
import { withRoute } from '@/server/http';

/**
 * GET /api/gifts/{giftId}?session={checkoutSessionId} — the gift for the person Stripe Checkout
 * returned (`GiftView`): its code, link and expiry once paid. The Checkout Session id is the proof,
 * since the buyer may have no account. 404 `GIFT_NOT_FOUND` when either does not match.
 */
export const GET = withRoute<'public', undefined, { giftId: string }>({ auth: 'public', name: 'gifts.get' }, async ({ request, params }) =>
  giftForBuyer(await getGiftDeps(), params.giftId, new URL(request.url).searchParams.get('session') ?? '')
);
