/**
 * Stripe for the whole app: the gateway (gateway.ts) and publishing our
 * catalogue to it (publish.ts). See docs/PRODUCTS.md.
 */
import { createStripeGateway, FakeStripeGateway, type StripeGateway } from './gateway';

export * from './gateway';
export * from './publish';
export * from './customers';
export * from './webhook';

let stripeGateway: Promise<StripeGateway | null> | null = null;
const fakeStripe = new FakeStripeGateway();

/**
 * Stripe from `STRIPE_SECRET_KEY`; in TEST_MODE without a key, the fake (so the
 * emulator E2E runs without Stripe). Null when neither: card payment answers 503.
 */
export async function getStripe(): Promise<StripeGateway | null> {
  if (!stripeGateway) stripeGateway = createStripeGateway();
  const real = await stripeGateway;
  if (real) return real;
  const { isTestMode } = await import('@/lib/test-mode');
  return isTestMode() ? fakeStripe : null;
}
