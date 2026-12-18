import { z } from 'zod';
import { adminReissueGift, getGiftDeps } from '@/server/gifts';
import { withRoute } from '@/server/http';

const Body = z.object({ reason: z.string().trim().min(1).max(500) });

/**
 * POST /api/admin/gifts/{giftId}/reissue — give a paid, unused gift a new code (the buyer lost it, or
 * it leaked). The old code stops working; the new one is emailed to the buyer. Body `{ reason }`.
 * 404 GIFT_NOT_FOUND, 409 GIFT_NOT_REISSUABLE. Admin only.
 */
export const POST = withRoute<'admin', typeof Body, { giftId: string }>({ auth: 'admin', body: Body, name: 'admin.gifts.reissue' }, async ({ user, params, body }) =>
  adminReissueGift(await getGiftDeps(), user, params.giftId, body)
);
