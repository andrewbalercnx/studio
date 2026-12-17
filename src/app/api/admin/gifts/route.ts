import { getGiftDeps, listGifts } from '@/server/gifts';
import { withRoute } from '@/server/http';

/** GET /api/admin/gifts — every gift paid for (`GiftAdminView[]`), newest first, with its code and state. Admin only. */
export const GET = withRoute({ auth: 'admin', name: 'admin.gifts.list' }, async () => listGifts((await getGiftDeps()).db));
