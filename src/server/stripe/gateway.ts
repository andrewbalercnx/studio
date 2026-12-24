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
  /**
   * What it pays for (`metadata.kind`) and that record's id (`client_reference_id`, and
   * `metadata.orderId`, `metadata.purchaseId`, `metadata.giftId`, or for a plan
   * `metadata.ownerUid`). A `subscription` Checkout starts a Stripe Subscription carrying the
   * same metadata.
   */
  kind: 'order' | 'purchase' | 'subscription' | 'gift';
  ref: string;
  /** The published Stripe Price (`prices/{id}.stripe.{mode}.priceId`). */
  stripePriceId: string;
  quantity: number;
  /**
   * The family's Stripe Customer (`billingAccounts/{uid}`). Null for a gift: the buyer may have
   * no account, so Stripe asks for their email (`customerEmail` fills it in when we know it).
   */
  customerId: string | null;
  customerEmail?: string | null;
  /** Offer the promotion code box (design decision D12). */
  allowPromotionCodes: boolean;
  /**
   * A subscription only: start it as a Stripe trial that ends then, so the first payment and the
   * first month begin at that time (a family on a gift plan subscribing before it ends). Stripe
   * wants it at least 48 hours ahead.
   */
  trialEnd?: Date | null;
  successUrl: string;
  cancelUrl: string;
  idempotencyKey: string;
};

/** The metadata a Checkout Session carries, so the webhook knows what was paid for. */
export function checkoutMetadata(request: Pick<CheckoutRequest, 'kind' | 'ref'>): Record<string, string> {
  const key = request.kind === 'order' ? 'orderId' : request.kind === 'purchase' ? 'purchaseId' : request.kind === 'gift' ? 'giftId' : 'ownerUid';
  return { kind: request.kind, [key]: request.ref };
}

/** One item of a Stripe Subscription: its price and current billing period. */
export type SubscriptionItemSnapshot = {
  stripePriceId: string;
  /** `sp_<our price id>` for prices we published. */
  lookupKey: string | null;
  quantity: number;
  periodStart: Date;
  periodEnd: Date;
};

/** The parts of a Stripe Subscription the app reads (from an event or from the API). */
export type SubscriptionSnapshot = {
  id: string;
  customerId: string | null;
  /** Stripe's status: `incomplete`, `active`, `past_due`, `canceled`, `unpaid`, … */
  status: string;
  cancelAtPeriodEnd: boolean;
  metadata: Record<string, string>;
  items: SubscriptionItemSnapshot[];
  /** The subscription schedule managing it (a plan change waiting for the renewal), if any. */
  scheduleId: string | null;
  /**
   * What the schedule changes the subscription to at its next phase: when, and the lookup keys of
   * the prices then. Read only when the schedule was expanded (the gateway's own reads expand it).
   */
  nextPhase: { at: Date; lookupKeys: string[] } | null;
};

function seconds(value: unknown): Date | null {
  return typeof value === 'number' ? new Date(value * 1000) : null;
}

/** A Stripe Subscription object (API or event payload) as a snapshot; null when it isn't one. */
export function subscriptionSnapshot(raw: Record<string, unknown> | null | undefined): SubscriptionSnapshot | null {
  if (!raw || raw.object !== 'subscription' || typeof raw.id !== 'string') return null;
  const metadata = Object.fromEntries(
    Object.entries((raw.metadata as Record<string, unknown> | undefined) ?? {}).filter(([, v]) => typeof v === 'string')
  ) as Record<string, string>;
  const data = ((raw.items as { data?: unknown[] } | undefined)?.data ?? []) as Array<Record<string, unknown>>;
  const items: SubscriptionItemSnapshot[] = [];
  for (const item of data) {
    const price = (item.price as Record<string, unknown> | undefined) ?? {};
    const periodStart = seconds(item.current_period_start);
    const periodEnd = seconds(item.current_period_end);
    if (typeof price.id !== 'string' || !periodStart || !periodEnd) continue;
    items.push({
      stripePriceId: price.id,
      lookupKey: typeof price.lookup_key === 'string' ? price.lookup_key : null,
      quantity: typeof item.quantity === 'number' ? item.quantity : 1,
      periodStart,
      periodEnd,
    });
  }
  const schedule = raw.schedule as string | { id?: unknown; phases?: Array<{ start_date?: unknown; items?: Array<{ price?: unknown }> }> } | null | undefined;
  const scheduleId = typeof schedule === 'string' ? schedule : typeof schedule?.id === 'string' ? schedule.id : null;
  let nextPhase: SubscriptionSnapshot['nextPhase'] = null;
  const periodStart = items[0]?.periodStart;
  if (schedule && typeof schedule === 'object' && periodStart) {
    const next = (schedule.phases ?? []).find((p) => typeof p.start_date === 'number' && p.start_date * 1000 > periodStart.getTime());
    if (next) {
      const lookupKeys = (next.items ?? [])
        .map((i) => (i.price && typeof i.price === 'object' ? (i.price as { lookup_key?: unknown }).lookup_key : null))
        .filter((k): k is string => typeof k === 'string');
      nextPhase = { at: new Date((next.start_date as number) * 1000), lookupKeys };
    }
  }
  const customer = raw.customer;
  return {
    id: raw.id,
    customerId: typeof customer === 'string' ? customer : typeof (customer as { id?: unknown })?.id === 'string' ? (customer as { id: string }).id : null,
    status: typeof raw.status === 'string' ? raw.status : 'unknown',
    cancelAtPeriodEnd: raw.cancel_at_period_end === true,
    metadata,
    items,
    scheduleId,
    nextPhase,
  };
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
  /** The subscription as Stripe has it now; null when Stripe has no such subscription. */
  getSubscription(subscriptionId: string): Promise<SubscriptionSnapshot | null>;
  /**
   * Set how many of a price a subscription carries (an add-on such as Extra child), adding the
   * item if it has none; charged now, pro-rated, and refused if the payment fails. Returns the
   * subscription after the change.
   */
  setSubscriptionItemQuantity(input: SubscriptionItemQuantityInput): Promise<SubscriptionSnapshot>;
  /**
   * Swap one price of the subscription for another now (an upgrade, D6): the pro-rated difference is
   * invoiced at once and a declined card fails the change. A waiting plan change is dropped first.
   */
  changePriceNow(input: PriceChangeInput & { idempotencyKey: string }): Promise<SubscriptionSnapshot>;
  /**
   * Swap one price for another from the next renewal (a downgrade, D6), through a subscription
   * schedule that is released once it has applied. Replaces any change already waiting.
   */
  schedulePriceChange(input: PriceChangeInput): Promise<SubscriptionSnapshot>;
  /** Drop a waiting plan change (release the schedule; the subscription carries on as it is). */
  releaseSchedule(subscriptionId: string): Promise<SubscriptionSnapshot>;
  /** Stop the plan at the end of its paid month (`cancel`), or let it renew again; as the Customer Portal does. */
  setCancelAtPeriodEnd(subscriptionId: string, cancel: boolean): Promise<SubscriptionSnapshot>;
  /** End the plan now, with no refund (an account being deleted). A plan Stripe no longer has is no error. */
  cancelSubscriptionNow(subscriptionId: string): Promise<void>;
  /**
   * Put a credit on the customer's Stripe balance, which pays their next invoices until it runs out
   * (a plan gift redeemed by a family already paying for a plan, G3). A negative amount takes credit
   * back (a voided gift): their next invoice charges it.
   */
  creditBalance(input: { customerId: string; amountMinor: number; currency: string; description: string; idempotencyKey: string }): Promise<{ id: string }>;
  /** A Stripe Customer Portal session (card, invoices, cancel, plan changes); returns its URL. */
  createPortalSession(input: { customerId: string; returnUrl: string }): Promise<{ url: string }>;
  /** Make the Stripe Product, or bring it up to date. */
  saveProduct(input: StripeProductInput): Promise<{ id: string }>;
  /** Find the Stripe Price by lookup key, or make it; then set `active`. Throws if Stripe's amount differs. */
  savePrice(input: StripePriceInput): Promise<{ id: string }>;
  /** Verify the signature and parse; throws on a bad signature. */
  constructEvent(rawBody: string, signature: string | null): StripeEvent;
}

/**
 * Set a subscription item's quantity (0 removes the item). `charge: 'now'` invoices the pro-rated
 * difference at once and fails if the card is declined; `'credit'` leaves the unused part as a
 * credit on the next invoice.
 */
export interface SubscriptionItemQuantityInput {
  subscriptionId: string;
  stripePriceId: string;
  quantity: number;
  charge: 'now' | 'credit';
  idempotencyKey: string;
}

export interface PriceChangeInput {
  subscriptionId: string;
  fromStripePriceId: string;
  toStripePriceId: string;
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
  /** The subscription as a snapshot, its schedule's phases expanded so a waiting change is seen. */
  const snapshotOf = async (subscriptionId: string): Promise<SubscriptionSnapshot> => {
    const raw = await stripe.subscriptions.retrieve(subscriptionId, { expand: ['schedule.phases.items.price'] });
    const snapshot = subscriptionSnapshot(raw as unknown as Record<string, unknown>);
    if (!snapshot) throw new Error(`Stripe has no subscription ${subscriptionId}`);
    return snapshot;
  };
  return {
    mode,
    async createCheckoutSession(request) {
      const metadata = checkoutMetadata(request);
      const subscription = request.kind === 'subscription';
      const session = await stripe.checkout.sessions.create(
        {
          mode: subscription ? 'subscription' : 'payment',
          line_items: [{ price: request.stripePriceId, quantity: request.quantity }],
          client_reference_id: request.ref,
          metadata,
          ...(subscription
            ? { subscription_data: { metadata, ...(request.trialEnd ? { trial_end: Math.floor(request.trialEnd.getTime() / 1000) } : {}) } }
            : { payment_intent_data: { metadata } }),
          ...(request.customerId ? { customer: request.customerId } : request.customerEmail ? { customer_email: request.customerEmail } : {}),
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
    async getSubscription(subscriptionId) {
      try {
        return await snapshotOf(subscriptionId);
      } catch (e) {
        if ((e as { code?: string }).code === 'resource_missing') return null;
        throw e;
      }
    },
    async setSubscriptionItemQuantity(input) {
      const sub = await stripe.subscriptions.retrieve(input.subscriptionId);
      const found = sub.items.data.find((i) => i.price.id === input.stripePriceId);
      const options =
        input.charge === 'now'
          ? { proration_behavior: 'always_invoice' as const, payment_behavior: 'error_if_incomplete' as const }
          : { proration_behavior: 'create_prorations' as const };
      const idem = { idempotencyKey: input.idempotencyKey };
      if (found && input.quantity === 0) await stripe.subscriptionItems.del(found.id, { proration_behavior: options.proration_behavior }, idem);
      else if (found) await stripe.subscriptionItems.update(found.id, { quantity: input.quantity, ...options }, idem);
      else if (input.quantity > 0) await stripe.subscriptionItems.create({ subscription: input.subscriptionId, price: input.stripePriceId, quantity: input.quantity, ...options }, idem);
      return snapshotOf(input.subscriptionId);
    },
    async changePriceNow(input) {
      const sub = await stripe.subscriptions.retrieve(input.subscriptionId);
      const scheduleId = typeof sub.schedule === 'string' ? sub.schedule : (sub.schedule?.id ?? null);
      if (scheduleId) await stripe.subscriptionSchedules.release(scheduleId);
      const item = sub.items.data.find((i) => i.price.id === input.fromStripePriceId);
      if (!item) throw new Error(`Subscription ${input.subscriptionId} has no price ${input.fromStripePriceId}`);
      await stripe.subscriptionItems.update(
        item.id,
        { price: input.toStripePriceId, proration_behavior: 'always_invoice', payment_behavior: 'error_if_incomplete' },
        { idempotencyKey: input.idempotencyKey }
      );
      return snapshotOf(input.subscriptionId);
    },
    async schedulePriceChange(input) {
      const sub = await stripe.subscriptions.retrieve(input.subscriptionId);
      let scheduleId = typeof sub.schedule === 'string' ? sub.schedule : (sub.schedule?.id ?? null);
      if (!scheduleId) scheduleId = (await stripe.subscriptionSchedules.create({ from_subscription: sub.id })).id;
      const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId);
      const items = sub.items.data.map((i) => ({ price: i.price.id, quantity: i.quantity ?? 1 }));
      const periodEnd = sub.items.data[0]?.current_period_end;
      const start = schedule.current_phase?.start_date ?? schedule.phases[0]?.start_date;
      if (!periodEnd || !start) throw new Error(`Subscription ${input.subscriptionId} has no billing period`);
      await stripe.subscriptionSchedules.update(scheduleId, {
        end_behavior: 'release',
        phases: [
          { items, start_date: start, end_date: periodEnd, proration_behavior: 'none' },
          {
            items: items.map((i) => (i.price === input.fromStripePriceId ? { ...i, price: input.toStripePriceId } : i)),
            duration: { interval: 'month', interval_count: 1 },
            proration_behavior: 'none',
          },
        ],
      });
      return snapshotOf(input.subscriptionId);
    },
    async releaseSchedule(subscriptionId) {
      const sub = await stripe.subscriptions.retrieve(subscriptionId);
      const scheduleId = typeof sub.schedule === 'string' ? sub.schedule : (sub.schedule?.id ?? null);
      if (scheduleId) await stripe.subscriptionSchedules.release(scheduleId);
      return snapshotOf(subscriptionId);
    },
    async setCancelAtPeriodEnd(subscriptionId, cancel) {
      await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: cancel });
      return snapshotOf(subscriptionId);
    },
    async cancelSubscriptionNow(subscriptionId) {
      try {
        await stripe.subscriptions.cancel(subscriptionId);
      } catch (e) {
        if ((e as { code?: string }).code !== 'resource_missing') throw e;
      }
    },
    async creditBalance(input) {
      // A negative balance transaction is a credit the customer can spend on invoices.
      const made = await stripe.customers.createBalanceTransaction(
        input.customerId,
        { amount: -input.amountMinor, currency: input.currency.toLowerCase(), description: input.description },
        { idempotencyKey: input.idempotencyKey }
      );
      return { id: made.id };
    },
    async createPortalSession(input) {
      const session = await stripe.billingPortal.sessions.create({ customer: input.customerId, return_url: input.returnUrl });
      return { url: session.url };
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
  /** Raw Stripe-shaped subscription objects, by id. */
  readonly subscriptions = new Map<string, Record<string, unknown>>();
  readonly portalSessions: Array<{ customerId: string; returnUrl: string }> = [];
  readonly balanceCredits: Array<{ id: string; customerId: string; amountMinor: number; currency: string; description: string; idempotencyKey: string }> = [];
  private readonly byIdempotencyKey = new Map<string, string>();

  async createCheckoutSession(request: CheckoutRequest) {
    if (request.customerId !== null && !this.customers.has(request.customerId)) throw new Error(`No such customer: ${request.customerId}`);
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

  async getSubscription(subscriptionId: string) {
    return subscriptionSnapshot(this.subscriptions.get(subscriptionId));
  }

  async setSubscriptionItemQuantity(input: SubscriptionItemQuantityInput) {
    const sub = this.requireSubscription(input.subscriptionId);
    const price = [...this.prices.values()].find((p) => p.id === input.stripePriceId && p.active);
    if (!price) throw new Error(`No such active price: ${input.stripePriceId}`);
    const items = (sub.items as { data: Array<Record<string, unknown>> }).data;
    const found = items.find((i) => (i.price as { id: string }).id === input.stripePriceId);
    if (found && input.quantity === 0) items.splice(items.indexOf(found), 1);
    else if (found) found.quantity = input.quantity;
    else if (input.quantity > 0) items.push({ ...items[0], price: { id: price.id, lookup_key: price.lookupKey }, quantity: input.quantity });
    return subscriptionSnapshot(sub)!;
  }

  async changePriceNow(input: PriceChangeInput & { idempotencyKey: string }) {
    const sub = this.requireSubscription(input.subscriptionId);
    sub.schedule = null;
    this.swapPrice(this.itemsOf(sub), input.fromStripePriceId, input.toStripePriceId);
    return subscriptionSnapshot(sub)!;
  }

  async schedulePriceChange(input: PriceChangeInput) {
    const sub = this.requireSubscription(input.subscriptionId);
    const items = this.itemsOf(sub);
    const next = structuredClone(items);
    this.swapPrice(next, input.fromStripePriceId, input.toStripePriceId);
    sub.schedule = {
      id: `sub_sched_fake_${input.subscriptionId}`,
      phases: [
        { start_date: items[0].current_period_start, items: items.map((i) => ({ price: i.price, quantity: i.quantity })) },
        { start_date: items[0].current_period_end, items: next.map((i) => ({ price: i.price, quantity: i.quantity })) },
      ],
    };
    return subscriptionSnapshot(sub)!;
  }

  async releaseSchedule(subscriptionId: string) {
    const sub = this.requireSubscription(subscriptionId);
    sub.schedule = null;
    return subscriptionSnapshot(sub)!;
  }

  async setCancelAtPeriodEnd(subscriptionId: string, cancel: boolean) {
    const sub = this.requireSubscription(subscriptionId);
    sub.cancel_at_period_end = cancel;
    return subscriptionSnapshot(sub)!;
  }

  async cancelSubscriptionNow(subscriptionId: string) {
    const sub = this.subscriptions.get(subscriptionId);
    if (sub) sub.status = 'canceled';
  }

  async creditBalance(input: { customerId: string; amountMinor: number; currency: string; description: string; idempotencyKey: string }) {
    if (!this.customers.has(input.customerId)) throw new Error(`No such customer: ${input.customerId}`);
    const existing = this.balanceCredits.find((c) => c.idempotencyKey === input.idempotencyKey);
    if (existing) return { id: existing.id };
    const credit = { id: `cbtxn_fake_${randomUUID().slice(0, 8)}`, ...input };
    this.balanceCredits.push(credit);
    return { id: credit.id };
  }

  async createPortalSession(input: { customerId: string; returnUrl: string }) {
    if (!this.customers.has(input.customerId)) throw new Error(`No such customer: ${input.customerId}`);
    this.portalSessions.push(input);
    return { url: `https://billing.stripe.test/${input.customerId}` };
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
          customer_details: { email: session.customerEmail ?? (session.customerId ? null : 'buyer@example.test') },
          amount_total: price.unitAmountMinor * session.quantity,
          currency: price.currency.toLowerCase(),
        },
      },
    };
  }

  /**
   * Pay a subscription Checkout: makes the Stripe Subscription (active, one month from `start`)
   * and returns the events Stripe would send, in the order it usually sends them.
   */
  completeSubscription(sessionId: string, start: Date): { subscriptionId: string; events: StripeEvent[] } {
    const session = this.sessions.get(sessionId);
    if (!session || session.kind !== 'subscription') throw new Error(`No fake subscription session ${sessionId}`);
    const price = [...this.prices.values()].find((p) => p.id === session.stripePriceId)!;
    const subscriptionId = `sub_fake_${randomUUID().slice(0, 8)}`;
    const item = this.item(price, session.quantity, start);
    // A trial runs from now to its end; the first paid month starts then.
    if (session.trialEnd) item.current_period_end = Math.floor(session.trialEnd.getTime() / 1000);
    this.subscriptions.set(subscriptionId, {
      object: 'subscription',
      id: subscriptionId,
      customer: session.customerId,
      status: session.trialEnd ? 'trialing' : 'active',
      cancel_at_period_end: false,
      metadata: checkoutMetadata(session),
      items: { data: [item] },
    });
    const completed: StripeEvent = {
      id: `evt_${randomUUID().slice(0, 8)}`,
      type: 'checkout.session.completed',
      data: { object: { id: sessionId, mode: 'subscription', client_reference_id: session.ref, metadata: checkoutMetadata(session), payment_status: 'paid', subscription: subscriptionId } },
    };
    return { subscriptionId, events: [completed, this.invoicePaidEvent(subscriptionId, 'subscription_create')] };
  }

  /**
   * Move a subscription to its next month (as Stripe does at renewal, or when a trial ends) with
   * `status`; returns `customer.subscription.updated`.
   */
  renewSubscription(subscriptionId: string, status = 'active'): StripeEvent {
    const sub = this.requireSubscription(subscriptionId);
    // A waiting plan change applies at the renewal, and its schedule is released.
    const schedule = sub.schedule as { phases: Array<{ items: Array<Record<string, unknown>> }> } | null | undefined;
    if (schedule) {
      const items = this.itemsOf(sub);
      (sub.items as { data: Array<Record<string, unknown>> }).data = schedule.phases[1].items.map((i) => ({ ...items[0], price: i.price, quantity: i.quantity }));
      sub.schedule = null;
    }
    for (const item of this.itemsOf(sub)) {
      const end = item.current_period_end as number;
      item.current_period_start = end;
      item.current_period_end = Math.floor(addMonth(new Date(end * 1000)).getTime() / 1000);
    }
    sub.status = status;
    return this.subscriptionEvent('customer.subscription.updated', subscriptionId);
  }

  /** `cancel_at_period_end` set (as the Customer Portal does); returns `customer.subscription.updated`. */
  scheduleCancel(subscriptionId: string): StripeEvent {
    this.requireSubscription(subscriptionId).cancel_at_period_end = true;
    return this.subscriptionEvent('customer.subscription.updated', subscriptionId);
  }

  /** The subscription ended (cancelled, or Stripe gave up retrying); returns `customer.subscription.deleted`. */
  endSubscription(subscriptionId: string): StripeEvent {
    this.requireSubscription(subscriptionId).status = 'canceled';
    return this.subscriptionEvent('customer.subscription.deleted', subscriptionId);
  }

  /** `invoice.paid` for the subscription's current period. */
  invoicePaidEvent(subscriptionId: string, billingReason = 'subscription_cycle'): StripeEvent {
    const sub = this.requireSubscription(subscriptionId);
    const item = (sub.items as { data: Array<Record<string, unknown>> }).data[0];
    return {
      id: `evt_${randomUUID().slice(0, 8)}`,
      type: 'invoice.paid',
      data: {
        object: {
          object: 'invoice',
          id: `in_fake_${randomUUID().slice(0, 8)}`,
          billing_reason: billingReason,
          parent: { type: 'subscription_details', subscription_details: { subscription: subscriptionId, metadata: sub.metadata } },
          lines: { data: [{ period: { start: item.current_period_start, end: item.current_period_end } }] },
        },
      },
    };
  }

  private item(price: FakePrice, quantity: number, start: Date): Record<string, unknown> {
    return {
      price: { id: price.id, lookup_key: price.lookupKey },
      quantity,
      current_period_start: Math.floor(start.getTime() / 1000),
      current_period_end: Math.floor(addMonth(start).getTime() / 1000),
    };
  }

  private itemsOf(sub: Record<string, unknown>): Array<Record<string, unknown>> {
    return (sub.items as { data: Array<Record<string, unknown>> }).data;
  }

  private swapPrice(items: Array<Record<string, unknown>>, from: string, to: string): void {
    const price = [...this.prices.values()].find((p) => p.id === to && p.active);
    if (!price) throw new Error(`No such active price: ${to}`);
    const item = items.find((i) => (i.price as { id: string }).id === from);
    if (!item) throw new Error(`No item with price ${from}`);
    item.price = { id: price.id, lookup_key: price.lookupKey };
  }

  private requireSubscription(subscriptionId: string): Record<string, unknown> {
    const sub = this.subscriptions.get(subscriptionId);
    if (!sub) throw new Error(`No fake subscription ${subscriptionId}`);
    return sub;
  }

  private subscriptionEvent(type: string, subscriptionId: string): StripeEvent {
    return { id: `evt_${randomUUID().slice(0, 8)}`, type, data: { object: structuredClone(this.requireSubscription(subscriptionId)) } };
  }

  /** The event Stripe sends when the cardholder disputes a payment. */
  disputeEvent(paymentIntentId: string, eventId = `evt_${randomUUID().slice(0, 8)}`): StripeEvent {
    return { id: eventId, type: 'charge.dispute.created', data: { object: { id: `dp_fake`, payment_intent: paymentIntentId, charge: 'ch_fake' } } };
  }

  /** The event Stripe sends once a refund has gone through. */
  refundedEvent(paymentIntentId: string, eventId = `evt_${randomUUID().slice(0, 8)}`): StripeEvent {
    return { id: eventId, type: 'charge.refunded', data: { object: { id: `ch_fake`, payment_intent: paymentIntentId, refunded: true } } };
  }
}

function addMonth(date: Date): Date {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
}
