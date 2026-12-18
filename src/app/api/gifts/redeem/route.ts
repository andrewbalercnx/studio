import { z } from 'zod';
import { getGiftDeps, redeemGift } from '@/server/gifts';
import { withRoute } from '@/server/http';

const Body = z.object({ code: z.string().min(1).max(40) });

/**
 * POST /api/gifts/redeem — use a gift code for the signed-in family: `{ code }` → `GiftRedeemed`.
 * Case, spaces and dashes in the code don't matter. 400 `GIFT_CODE_INVALID`, 403 `PURCHASING_OFF`,
 * 404 `GIFT_NOT_FOUND`, 409 `GIFT_USED` / `GIFT_VOID` / `GIFT_EXPIRED`, 429 `TOO_MANY_TRIES` (10
 * wrong codes an hour), 503 `STRIPE_NOT_CONFIGURED` / `GIFT_CREDIT_FAILED`.
 */
export const POST = withRoute({ auth: 'user', body: Body, name: 'gifts.redeem' }, async ({ user, body }) => redeemGift(await getGiftDeps(), user, body));
