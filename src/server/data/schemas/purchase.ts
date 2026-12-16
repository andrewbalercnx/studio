import { z } from 'zod';
import { ownerFields, stampFields } from './common';

import type { PurchaseStatus } from '@storypic/shared-types';

export const PURCHASE_STATUSES = ['pending', 'paid', 'refunded'] as const satisfies readonly PurchaseStatus[];

/**
 * `purchases/{purchaseId}`: a family buying a top-up through Stripe Checkout
 * (purchasing phase 2). Made `pending` when Checkout starts; the webhook marks
 * it `paid` and adds its lots to the ledger, or `refunded` and ends them.
 * Server only; the family reads it through `GET /api/purchases`.
 */
export const purchaseSchema = z.object({
  ...ownerFields,
  productId: z.string().min(1),
  priceId: z.string().min(1),
  /** What the parent saw when they started: the product's name and grants then. */
  productName: z.string(),
  grants: z.array(z.object({ component: z.string(), quantity: z.number().int().positive(), reset: z.string() })),
  quantity: z.number().int().positive(),
  unitAmountMinor: z.number().int().nonnegative(),
  currency: z.string(),
  status: z.enum(PURCHASE_STATUSES),
  /** The Stripe mode the Checkout ran in. */
  mode: z.enum(['test', 'live']),
  checkoutSessionId: z.string().nullable().default(null),
  paymentIntentId: z.string().nullable().default(null),
  /** What Stripe charged (after any promotion code). */
  amountPaidMinor: z.number().int().nullable().default(null),
  paidAt: z.string().nullable().default(null),
  refundedAt: z.string().nullable().default(null),
  ...stampFields,
});
export type Purchase = z.infer<typeof purchaseSchema>;
