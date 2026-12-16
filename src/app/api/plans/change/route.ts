import { z } from 'zod';
import { changePlan, getPlanDeps } from '@/server/plans';
import { withRoute } from '@/server/http';

const Body = z.object({ priceId: z.string().min(1) });

/**
 * POST /api/plans/change — change the family's plan. Body `{ priceId }`. A plan costing the same or
 * more applies now (the pro-rated difference is charged at once); a cheaper one at the renewal;
 * the current plan's price drops a waiting change. Response: the `PlansView` after the change.
 * 402 PAYMENT_FAILED (card declined), 403 PURCHASING_OFF, 404 PRICE_NOT_FOUND, 409 NO_PLAN,
 * 503 STRIPE_NOT_CONFIGURED / PRICE_NOT_PUBLISHED.
 */
export const POST = withRoute({ auth: 'user', body: Body, name: 'plans.change' }, async ({ user, body }) => changePlan(await getPlanDeps(), user, body));
