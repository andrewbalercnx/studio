import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { getStripe, publishProductToStripe } from '@/server/stripe';

/**
 * POST /api/admin/products/{productId}/stripe — publish the product and all its prices to Stripe, in the
 * mode of the server's key (test or live), and save the Stripe ids. Safe to repeat: it updates the
 * Stripe Product and finds prices it already made. 400 FREE_PLAN, 400 PRICE_INTERVAL,
 * 503 STRIPE_NOT_CONFIGURED. Admin only.
 */
export const POST = withRoute<'admin', undefined, { productId: string }>(
  { auth: 'admin', name: 'admin.products.publishStripe' },
  async ({ user, params }) =>
    publishProductToStripe({ db: await getDb(), stripe: getStripe, now: () => new Date() }, params.productId, user.email ?? user.uid)
);
