import { z } from 'zod';
import { getPlanDeps, setAddOn } from '@/server/plans';
import { withRoute } from '@/server/http';

const Body = z.object({ priceId: z.string().min(1), quantity: z.number().int().min(0).max(10) });

/**
 * PUT /api/plans/add-ons — set how many of a monthly add-on (e.g. Extra child) the family's plan has.
 * Body `{ priceId, quantity }` (0 takes it off). More is charged now, pro-rated; fewer credits the
 * unused part of the month to the next bill. Response: the `PlansView` after the change.
 * 402 PAYMENT_FAILED (card declined), 403 PURCHASING_OFF, 404 PRICE_NOT_FOUND, 409 NO_PLAN,
 * 503 STRIPE_NOT_CONFIGURED / PRICE_NOT_PUBLISHED.
 */
export const PUT = withRoute({ auth: 'user', body: Body, name: 'plans.setAddOn' }, async ({ user, body }) => setAddOn(await getPlanDeps(), user, body));
