import { z } from 'zod';
import { getPurchaseDeps, listPurchases, startPurchase, MAX_PURCHASE_QUANTITY } from '@/server/purchases';
import { ok, withRoute } from '@/server/http';

const Body = z.object({
  priceId: z.string().min(1),
  quantity: z.number().int().min(1).max(MAX_PURCHASE_QUANTITY).optional(),
});

/**
 * POST /api/purchases — buy a top-up: makes a pending purchase and a Stripe
 * Checkout Session. Response 201: `{ ok: true, data: { purchaseId, url } }`;
 * send the browser to `url`. 403 PURCHASING_OFF, 404 PRICE_NOT_FOUND,
 * 503 STRIPE_NOT_CONFIGURED / PRICE_NOT_PUBLISHED.
 */
export const POST = withRoute({ auth: 'user', body: Body, name: 'purchases.create' }, async ({ user, body }) => {
  return ok(await startPurchase(await getPurchaseDeps(), user, body), 201);
});

/** GET /api/purchases — the family's paid and refunded top-ups, newest first. */
export const GET = withRoute({ auth: 'user', name: 'purchases.list' }, async ({ user }) => listPurchases(await getPurchaseDeps(), user));
