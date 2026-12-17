import { z } from 'zod';
import { getGiftDeps, startGift } from '@/server/gifts';
import { readBearerToken, verifyUserToken, withRoute } from '@/server/http';

const Body = z.object({ priceId: z.string().min(1) });

/**
 * POST /api/gifts — buy a gift: `{ priceId }` → `{ giftId, url }`, the Stripe Checkout to send the
 * browser to. No account needed (Stripe asks for the buyer's email); a signed-in buyer's email is
 * filled in. 403 `PURCHASING_OFF`, 404 `PRICE_NOT_FOUND`, 503 `STRIPE_NOT_CONFIGURED` / `PRICE_NOT_PUBLISHED`.
 */
export const POST = withRoute({ auth: 'public', body: Body, name: 'gifts.start' }, async ({ request, body }) =>
  startGift(await getGiftDeps(), readBearerToken(request) ? await verifyUserToken(request) : null, body)
);
