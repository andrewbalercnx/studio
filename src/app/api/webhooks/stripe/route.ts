import { NextResponse } from 'next/server';
import { getOrderDeps, orderStripeEvents } from '@/server/orders';
import { getPurchaseDeps, purchaseStripeEvents } from '@/server/purchases';
import { getPlanDeps, planStripeEvents } from '@/server/plans';
import { getGiftDeps, giftStripeEvents } from '@/server/gifts';
import { handleStripeWebhook } from '@/server/stripe';
import { AppError } from '@/server/errors';

/**
 * POST /api/webhooks/stripe — Stripe events for print orders, top-ups, plans and gifts.
 * Verifies `Stripe-Signature` against `STRIPE_WEBHOOK_SECRET` on the raw body
 * (400 when it fails) and applies each event id once (`stripeEvents/{eventId}`).
 * The Checkout Session's `metadata.kind` (or, for a refund, the payment intent)
 * picks the handler: `checkout.session.completed` → paid; `charge.refunded` →
 * refunded; plan events (`invoice.paid`, `customer.subscription.updated` / `.deleted`) keep
 * `subscriptions` and the plan's lots in step with Stripe. 503 while Stripe is not configured; 500 on internal errors, so Stripe retries.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  try {
    const [orderDeps, purchaseDeps, planDeps, giftDeps] = await Promise.all([getOrderDeps(), getPurchaseDeps(), getPlanDeps(), getGiftDeps()]);
    const result = await handleStripeWebhook(
      { db: orderDeps.db, stripe: orderDeps.stripe },
      [orderStripeEvents(orderDeps), purchaseStripeEvents(purchaseDeps), planStripeEvents(planDeps), giftStripeEvents(giftDeps)],
      rawBody,
      request.headers.get('stripe-signature')
    );
    return NextResponse.json({ received: true, ...result });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ ok: false, error: { code: error.code, message: error.message } }, { status: error.status });
    }
    console.error('[Stripe Webhook] Failed', (error as Error)?.message ?? error);
    return NextResponse.json({ ok: false, error: { code: 'INTERNAL', message: 'Internal error' } }, { status: 500 });
  }
}
