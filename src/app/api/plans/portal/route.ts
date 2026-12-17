import { billingPortal, getPlanDeps } from '@/server/plans';
import { withRoute } from '@/server/http';

/**
 * POST /api/plans/portal — a Stripe Customer Portal session for the family (card, invoices,
 * cancel): `{ url }`. 403 PURCHASING_OFF, 404 NO_BILLING_ACCOUNT (nothing bought yet),
 * 503 STRIPE_NOT_CONFIGURED.
 */
export const POST = withRoute({ auth: 'user', name: 'plans.portal' }, async ({ user }) => billingPortal(await getPlanDeps(), user));
