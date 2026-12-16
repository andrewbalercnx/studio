import { z } from 'zod';
import { ownerFields, stampFields } from './common';

/**
 * `subscriptions/{stripeSubscriptionId}`: a family's plan, a Stripe Subscription (purchasing
 * phase 3). Written only by the Stripe webhook (`src/server/plans`), from Stripe's own state, so
 * this is a copy, never the source: our plan changes, the Customer Portal and Stripe's retries change the
 * subscription, and every event about it is applied here. Server only; the family reads it
 * through `GET /api/plans`.
 */
export const subscriptionSchema = z.object({
  ...ownerFields,
  /** The plan: our product and price (from the Stripe Price's lookup key `sp_<price id>`). */
  productId: z.string().min(1),
  priceId: z.string().min(1),
  productName: z.string(),
  /** Stripe's status: `incomplete`, `active`, `past_due`, `canceled`, `unpaid`, … */
  status: z.string(),
  cancelAtPeriodEnd: z.boolean(),
  currentPeriodStart: z.string(),
  currentPeriodEnd: z.string(),
  mode: z.enum(['test', 'live']),
  /** Monthly add-ons on the same subscription (Top-ups set, kind subscription), e.g. Extra child. */
  addOns: z
    .array(z.object({ productId: z.string(), priceId: z.string(), productName: z.string(), quantity: z.number().int().positive() }))
    .default([]),
  /**
   * A plan change waiting for the renewal (a downgrade, D6), read from the Stripe subscription
   * schedule's next phase: our price id, the plan's name and when it applies. Null when none.
   */
  pendingChange: z.object({ priceId: z.string(), productName: z.string(), at: z.string() }).nullable().default(null),
  /** When the plan ended (its lots were ended then); null while it runs. */
  endedAt: z.string().nullable().default(null),
  ...stampFields,
});
export type Subscription = z.infer<typeof subscriptionSchema>;

/** Stripe statuses in which the plan works (D21: kept while Stripe retries a failed payment). */
export const LIVE_SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due'] as const;

export function isLiveStatus(status: string): boolean {
  return (LIVE_SUBSCRIPTION_STATUSES as readonly string[]).includes(status);
}
