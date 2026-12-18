import { z } from 'zod';
import { adminVoidGift, getGiftDeps } from '@/server/gifts';
import { withRoute } from '@/server/http';

const Body = z.object({ reason: z.string().trim().min(1).max(500) });

/**
 * POST /api/admin/gifts/{giftId}/void — stop a paid or used gift: its code stops working; a used
 * gift's lots end, or its credit is taken back off the family's Stripe balance. Doesn't refund the
 * buyer (do that in Stripe, which voids it too). Body `{ reason }`. 404 GIFT_NOT_FOUND, 409
 * GIFT_NOT_VOIDABLE. Admin only.
 */
export const POST = withRoute<'admin', typeof Body, { giftId: string }>({ auth: 'admin', body: Body, name: 'admin.gifts.void' }, async ({ user, params, body }) =>
  adminVoidGift(await getGiftDeps(), user, params.giftId, body)
);
