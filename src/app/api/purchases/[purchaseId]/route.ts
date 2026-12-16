import { getPurchase, getPurchaseDeps } from '@/server/purchases';
import { withRoute } from '@/server/http';

/** GET /api/purchases/{purchaseId} — one of the family's purchases; the page Checkout returns to polls it until it is paid. */
export const GET = withRoute<'user', undefined, { purchaseId: string }>(
  { auth: 'user', name: 'purchases.get' },
  async ({ user, params }) => getPurchase(await getPurchaseDeps(), user, params.purchaseId)
);
