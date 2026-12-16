/**
 * The Stripe calls the app needs, behind one small interface (ADR-0012), so
 * services are tested with `FakeStripeGateway` and TEST_MODE runs without keys.
 * The real gateway is built from `STRIPE_SECRET_KEY`; webhooks are verified
 * with `STRIPE_WEBHOOK_SECRET`.
 *
 * Products and prices are made in our admin and published to Stripe
 * (docs/PRODUCTS.md): a Stripe Product's id is `sp_<our product id>`, and a
 * Stripe Price's lookup key is `sp_<our price id>`, so publishing again finds
 * what an earlier, interrupted publish made instead of making a second one.
 * Checkout always names a published Stripe Price; there is no inline `price_data`.
 */
import { randomUUID } from 'node:crypto';
import type { BillingInterval } from '@/lib/types';

/** Which set of Stripe ids a gateway uses. The fake uses the test ids. */
export type StripeIdMode = 'test' | 'live';

export type CheckoutRequest = {
  /** What it pays for (`metadata.kind`) and that record's id (`client_reference_id`, and `metadata.orderId` or `metadata.purchaseId`). */
  kind: 'order' | 'purchase';
  ref: string;
  /** The published Stripe Price (`prices/{id}.stripe.{mode}.priceId`). */
  stripePriceId: string;
  quantity: number;
  /** The family's Stripe Customer (`billingAccounts/{uid}`). */
  customerId: string;
  /** Offer the promotion code box (design decision D12). */
  allowPromotionCodes: boolean;
  successUrl: string;
  cancelUrl: string;
  idempotencyKey: string;
};

/** The metadata a Checkout Session carries, so the webhook knows what was paid for. */
export function checkoutMetadata(request: Pick<CheckoutRequest, 'kind' | 'ref'>): Record<string, string> {
  return { kind: request.kind, [request.kind === 'order' ? 'orderId' : 'purchaseId']: request.ref };
}

/** What our product says to Stripe; `id` is the Stripe Product id (`sp_<product id>`). */
export type StripeProductInput = {
  id: string;
  name: string;
  description: string;
  active: boolean;
  metadata: Record<string, string>;
};

/** What our price says to Stripe. Amount, currency and interval never change once made. */
export type StripePriceInput = {
  lookupKey: string;
  stripeProductId: string;
  currency: string;
  unitAmountMinor: number;
  interval: BillingInterval | null;
  active: boolean;
  metadata: Record<string, string>;
};

/** The parts of a Stripe event the services read. */
export type StripeEvent = {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
};

export interface StripeGateway {
  readonly mode: 'test' | 'live' | 'fake';
  createCheckoutSession(request: CheckoutRequest): Promise<{ id: string; url: string }>;
  /** A Stripe Customer for a family (`metadata.ownerUid`). */
  createCustomer(input: { ownerUid: string; email: string | null; idempotencyKey: string }): Promise<{ id: string }>;
  refund(paymentIntentId: string, idempotencyKey: string): Promise<{ id: string }>;
  /** Make the Stripe Product, or bring it up to date. */
  saveProduct(input: StripeProductInput): Promise<{ id: string }>;
  /** Find the Stripe Price by lookup key, or make it; then set `active`. Throws if Stripe's amount differs. */
  savePrice(input: StripePriceInput): Promise<{ id: string }>;
  /** Verify the signature and parse; throws on a bad signature. */
  constructEvent(rawBody: string, signature: string | null): StripeEvent;
}

export class StripeNotConfiguredError extends Error {
  constructor() {
    super('Card payments are not set up yet');
    this.name = 'StripeNotConfiguredError';
  }
}

export function stripeModeFromKey(key: string | undefined): 'test' | 'live' | null {
  if (!key) return null;
  return key.startsWith('sk_live_') || key.startsWith('rk_live_') ? 'live' : 'test';
}

/** The ids a gateway reads and writes: live ids for a live key, test ids otherwise (the fake included). */
export function stripeIdMode(gateway: Pick<StripeGateway, 'mode'>): StripeIdMode {
  return gateway.mode === 'live' ? 'live' : 'test';
}

export const stripeProductId = (productId: string) => `sp_${productId}`;
export const stripePriceLookupKey = (priceId: string) => `sp_${priceId}`;

function priceMismatch(input: StripePriceInput, found: { currency: string; unit_amount: number | null; interval: string | null }): string | null {
  if (found.currency !== input.currency.toLowerCase() || found.unit_amount !== input.unitAmountMinor || found.interval !== input.interval) {
    return `Stripe already has ${input.lookupKey} at ${found.unit_amount} ${found.currency}${found.interval ? `/${found.interval}` : ''}; prices can't change once published`;
  }
  return null;
}

/** The real gateway, built lazily from env so a missing key fails a payment, not the app. */
export async function createStripeGateway(env: Record<string, string | undefined> = process.env): Promise<StripeGateway | null> {
  const key = env.STRIPE_SECRET_KEY;
  const mode = stripeModeFromKey(key);
  if (!key || !mode) return null;
  const { default: Stripe } = await import('stripe');
  const stripe = new Stripe(key);
  return {
    mode,
    async createCheckoutSession(request) {
      const metadata = checkoutMetadata(request);
      const session = await stripe.checkout.sessions.create(
        {
          mode: 'payment',
          line_items: [{ price: request.stripePriceId, quantity: request.quantity }],
          client_reference_id: request.ref,
          metadata,
          payment_intent_data: { metadata },
          customer: request.customerId,
          allow_promotion_codes: request.allowPromotionCodes,
          success_url: request.successUrl,
          cancel_url: request.cancelUrl,
        },
        { idempotencyKey: request.idempotencyKey }
      );
      if (!session.url) throw new Error('Stripe returned a Checkout Session without a URL');
      return { id: session.id, url: session.url };
    },
    async createCustomer(input) {
      const customer = await stripe.customers.create(
        { ...(input.email ? { email: input.email } : {}), metadata: { ownerUid: input.ownerUid } },
        { idempotencyKey: input.idempotencyKey }
      );
      return { id: customer.id };
    },
    async refund(paymentIntentId, idempotencyKey) {
      const refund = await stripe.refunds.create({ payment_intent: paymentIntentId }, { idempotencyKey });
      return { id: refund.id };
    },
    async saveProduct(input) {
      const fields = { name: input.name, active: input.active, metadata: input.metadata };
      try {
        await stripe.products.retrieve(input.id);
      } catch (e) {
        if ((e as { code?: string }).code !== 'resource_missing') throw e;
        const made = await stripe.products.create({ id: input.id, ...fields, ...(input.description ? { description: input.description } : {}) });
        return { id: made.id };
      }
      // An empty string clears the description on Stripe.
      const saved = await stripe.products.update(input.id, { ...fields, description: input.description });
      return { id: saved.id };
    },
    async savePrice(input) {
      const found = (await stripe.prices.list({ lookup_keys: [input.lookupKey], limit: 1 })).data[0];
      if (found) {
        const mismatch = priceMismatch(input, { currency: found.currency, unit_amount: found.unit_amount, interval: found.recurring?.interval ?? null });
        if (mismatch) throw new Error(mismatch);
        if (found.active !== input.active) await stripe.prices.update(found.id, { active: input.active });
        return { id: found.id };
      }
      const made = await stripe.prices.create({
        product: input.stripeProductId,
        currency: input.currency.toLowerCase(),
        unit_amount: input.unitAmountMinor,
        ...(input.interval ? { recurring: { interval: input.interval } } : {}),
        // UK only, prices include VAT (design decision D10).
        tax_behavior: 'inclusive',
        lookup_key: input.lookupKey,
        active: input.active,
        metadata: input.metadata,
      });
      return { id: made.id };
    },
    constructEvent(rawBody, signature) {
      const secret = env.STRIPE_WEBHOOK_SECRET;
      if (!secret) throw new StripeNotConfiguredError();
      if (!signature) throw new Error('Missing Stripe-Signature header');
      return stripe.webhooks.constructEvent(rawBody, signature, secret) as unknown as StripeEvent;
    },
  };
}

type FakePrice = StripePriceInput & { id: string };

/**
 * In-memory Stripe for tests and TEST_MODE: Checkout "succeeds" by sending
 * the app a `checkout.session.completed` event through `completeCheckout`.
 * Signatures are the literal string `fake`.
 */
export class FakeStripeGateway implements StripeGateway {
  readonly mode = 'fake' as const;
  readonly sessions = new Map<string, CheckoutRequest & { paymentIntentId: string }>();
  readonly refunds: Array<{ id: string; paymentIntentId: string; idempotencyKey: string }> = [];
  readonly products = new Map<string, StripeProductInput>();
  /** Keyed by lookup key. */
  readonly prices = new Map<string, FakePrice>();
  readonly customers = new Map<string, { ownerUid: string; email: string | null }>();
  private readonly byIdempotencyKey = new Map<string, string>();

  async createCheckoutSession(request: CheckoutRequest) {
    if (!this.customers.has(request.customerId)) throw new Error(`No such customer: ${request.customerId}`);
    if (![...this.prices.values()].some((p) => p.id === request.stripePriceId && p.active)) {
      throw new Error(`No such active price: ${request.stripePriceId}`);
    }
    const existing = this.byIdempotencyKey.get(request.idempotencyKey);
    const id = existing ?? `cs_fake_${randomUUID().slice(0, 8)}`;
    if (!existing) {
      this.byIdempotencyKey.set(request.idempotencyKey, id);
      this.sessions.set(id, { ...request, paymentIntentId: `pi_fake_${randomUUID().slice(0, 8)}` });
    }
    return { id, url: `https://checkout.stripe.test/${id}` };
  }

  async createCustomer(input: { ownerUid: string; email: string | null; idempotencyKey: string }) {
    const existing = this.byIdempotencyKey.get(input.idempotencyKey);
    if (existing) return { id: existing };
    const id = `cus_fake_${randomUUID().slice(0, 8)}`;
    this.byIdempotencyKey.set(input.idempotencyKey, id);
    this.customers.set(id, { ownerUid: input.ownerUid, email: input.email });
    return { id };
  }

  async refund(paymentIntentId: string, idempotencyKey: string) {
    const existing = this.refunds.find((r) => r.idempotencyKey === idempotencyKey);
    if (existing) return { id: existing.id };
    const refund = { id: `re_fake_${randomUUID().slice(0, 8)}`, paymentIntentId, idempotencyKey };
    this.refunds.push(refund);
    return { id: refund.id };
  }

  async saveProduct(input: StripeProductInput) {
    this.products.set(input.id, { ...input });
    return { id: input.id };
  }

  async savePrice(input: StripePriceInput) {
    const found = this.prices.get(input.lookupKey);
    if (found) {
      const mismatch = priceMismatch(input, { currency: found.currency.toLowerCase(), unit_amount: found.unitAmountMinor, interval: found.interval });
      if (mismatch) throw new Error(mismatch);
      found.active = input.active;
      return { id: found.id };
    }
    if (!this.products.has(input.stripeProductId)) throw new Error(`No such product: ${input.stripeProductId}`);
    const made = { ...input, id: `price_fake_${randomUUID().slice(0, 8)}` };
    this.prices.set(input.lookupKey, made);
    return { id: made.id };
  }

  constructEvent(rawBody: string, signature: string | null): StripeEvent {
    if (signature !== 'fake') throw new Error('Bad signature');
    return JSON.parse(rawBody) as StripeEvent;
  }

  /** The event Stripe would send when the session is paid. */
  completedEvent(sessionId: string, eventId = `evt_${randomUUID().slice(0, 8)}`): StripeEvent {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`No fake session ${sessionId}`);
    const price = [...this.prices.values()].find((p) => p.id === session.stripePriceId)!;
    return {
      id: eventId,
      type: 'checkout.session.completed',
      data: {
        object: {
          id: sessionId,
          client_reference_id: session.ref,
          metadata: checkoutMetadata(session),
          payment_status: 'paid',
          payment_intent: session.paymentIntentId,
          amount_total: price.unitAmountMinor * session.quantity,
          currency: price.currency.toLowerCase(),
        },
      },
    };
  }

  /** The event Stripe sends once a refund has gone through. */
  refundedEvent(paymentIntentId: string, eventId = `evt_${randomUUID().slice(0, 8)}`): StripeEvent {
    return { id: eventId, type: 'charge.refunded', data: { object: { id: `ch_fake`, payment_intent: paymentIntentId, refunded: true } } };
  }
}
