import { z } from 'zod';
import { getPlanDeps, getPlans, startPlan } from '@/server/plans';
import { ok, withRoute } from '@/server/http';

const Body = z.object({ priceId: z.string().min(1) });

/**
 * GET /api/plans — the family's plan and the plans for sale: `{ enabled, current, offers }`.
 * `enabled` false (nothing else) while the `purchasing` flag is off or Stripe is not set up.
 */
export const GET = withRoute({ auth: 'user', name: 'plans.get' }, async ({ user }) => getPlans(await getPlanDeps(), user));

/**
 * POST /api/plans — subscribe to a plan through Stripe Checkout. Body `{ priceId }`. Response 201
 * `{ url }`. 403 PURCHASING_OFF, 404 PRICE_NOT_FOUND, 409 PLAN_EXISTS (change plans on the billing
 * page), 503 STRIPE_NOT_CONFIGURED / PRICE_NOT_PUBLISHED.
 */
export const POST = withRoute({ auth: 'user', body: Body, name: 'plans.start' }, async ({ user, body }) => {
  return ok(await startPlan(await getPlanDeps(), user, body), 201);
});
