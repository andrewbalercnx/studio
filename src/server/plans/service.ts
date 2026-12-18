/**
 * Plans: monthly Stripe subscriptions (purchasing phase 3a, docs/sprints/purchasing/PLAN.md).
 *
 * A plan is a product in the Plans set, kind `subscription`, monthly (D20), with an active GBP
 * price published to Stripe. The family subscribes through Stripe Checkout, changes plan and
 * add-ons on our Plan page (D22: Stripe's Customer Portal cannot change a subscription with more
 * than one product), and handles card, invoices and cancelling on the portal. Stripe is the source of the
 * subscription's state: every event about it (`checkout.session.completed`, `invoice.paid`,
 * `customer.subscription.updated` / `.deleted`) brings `subscriptions/{id}` up to date and, while
 * the plan is live, makes sure the current month's lots exist:
 * - `per_period` grants: a lot per billing month, valid for that month (D4: unused units expire);
 * - other grants: one lot for the life of the subscription.
 * The plan stays live while Stripe retries a failed payment (`past_due`, D21). When the
 * subscription ends, its lots end too; what was made with them stays (D7).
 * Everything here is behind the `purchasing` flag.
 */
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import type { PlanOffer, PlansView, PlanView } from '@storypic/shared-types';
import type { EntitlementLot, Price, Product, ProductGrant } from '@/lib/types';
import { subscriptions } from '../data/repositories';
import type { WithId } from '../data/repository';
import { isLiveStatus, type Subscription } from '../data/schemas/subscription';
import { readLedgerIn, writeLedgerIn } from '../entitlements/ledger';
import { isLive, lotRemaining, lotsFromGrants } from '../entitlements/lots';
import { ConflictError, ForbiddenError, NotFoundError, PaymentRequiredError, ServiceUnavailableError } from '../errors';
import type { VerifiedUser } from '../http';
import { familyRemaining, grantView, historyIn } from '../purchases/ledger-history';
import { giftPlanOf } from '../gifts/service';
import { BILLING_ACCOUNTS, customerFor } from '../stripe/customers';
import { stripeIdMode, subscriptionSnapshot, type StripeEvent, type StripeGateway, type SubscriptionSnapshot } from '../stripe/gateway';
import { metadataOf, str, type StripeEventHandler } from '../stripe/webhook';

export type PlanDeps = {
  db: Firestore;
  stripe: () => Promise<StripeGateway | null>;
  now: () => Date;
  baseUrl: string;
  purchasingOn: (ownerUid: string) => Promise<boolean>;
};

/** Stripe Checkout refuses a trial ending sooner than 48 hours away; a minute's margin on top. */
const MIN_TRIAL_MS = 48 * 60 * 60 * 1000 + 60_000;

/** A plan chosen during a gift plan waits (a Stripe trial) until the gift ends: nothing to change until then. */
function refuseWhileWaiting(live: WithId<Subscription>): void {
  if (live.status === 'trialing') {
    throw new ConflictError(`Your plan starts on ${live.currentPeriodEnd.slice(0, 10)}, when your gift plan ends. You can change it from then.`, { code: 'PLAN_NOT_STARTED' });
  }
}

function isPlan(product: Product): boolean {
  return product.active && product.set === 'plans' && product.kind === 'subscription' && product.interval === 'month' && product.grants.length > 0;
}

/** A monthly add-on to a plan (Top-ups set, kind subscription), e.g. Extra child (D16, D17). */
function isAddOn(product: Product): boolean {
  return product.active && product.set === 'top_ups' && product.kind === 'subscription' && product.interval === 'month' && product.grants.length > 0;
}

function isPlanPrice(price: Price): boolean {
  return price.active && price.currency === 'GBP' && price.interval === 'month';
}

/** The family's live plan, if any (newest first, in case Stripe ever holds two). */
export async function livePlan(db: Firestore, ownerUid: string): Promise<WithId<Subscription> | null> {
  const all = await subscriptions.using(db).listByOwner(ownerUid);
  return all.filter((s) => !s.endedAt && isLiveStatus(s.status)).sort((a, b) => b.currentPeriodStart.localeCompare(a.currentPeriodStart))[0] ?? null;
}

async function productOf(db: Firestore, productId: string): Promise<Product | null> {
  const snap = await db.collection('products').doc(productId).get();
  return snap.exists ? ({ id: snap.id, ...snap.data() } as Product) : null;
}

/** The family's plan and the plans for sale. */
export async function getPlans(deps: PlanDeps, user: VerifiedUser): Promise<PlansView> {
  if (!(await deps.purchasingOn(user.uid))) return { enabled: false, current: null, offers: [], addOnOffers: [], giftPlan: null };
  const gateway = await deps.stripe();
  if (!gateway) return { enabled: false, current: null, offers: [], addOnOffers: [], giftPlan: null };
  const mode = stripeIdMode(gateway);
  const [productSnap, addOnSnap, priceSnap, live, giftPlan] = await Promise.all([
    deps.db.collection('products').where('set', '==', 'plans').get(),
    deps.db.collection('products').where('set', '==', 'top_ups').get(),
    deps.db.collection('prices').where('active', '==', true).get(),
    livePlan(deps.db, user.uid),
    giftPlanOf(deps.db, user.uid, deps.now()),
  ]);
  const products = productSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Product);
  const addOnProducts = addOnSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Product);
  const prices = priceSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Price);
  const offersOf = (list: Product[]): PlanOffer[] => {
    const out: PlanOffer[] = [];
    for (const product of list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))) {
      const price = prices.filter((p) => p.productId === product.id && isPlanPrice(p) && p.stripe?.[mode]?.priceId).sort((a, b) => a.amountMinor - b.amountMinor)[0];
      if (!price) continue;
      out.push({
      productId: product.id,
      name: product.name,
      description: product.description ?? '',
      grants: grantView(product.grants),
      priceId: price.id,
      amountMinor: price.amountMinor,
      currency: price.currency,
      interval: 'month',
      });
    }
    return out;
  };
  const offers = offersOf(products.filter(isPlan));
  const addOnOffers = live ? offersOf(addOnProducts.filter(isAddOn)) : [];
  let current: PlanView | null = null;
  if (live) {
    const product = products.find((p) => p.id === live.productId) ?? null;
    current = {
      subscriptionId: live.id,
      productId: live.productId,
      priceId: live.priceId,
      name: live.productName,
      status: live.status,
      cancelAtPeriodEnd: live.cancelAtPeriodEnd,
      currentPeriodEnd: live.currentPeriodEnd,
      grants: product ? grantView(product.grants) : [],
      addOns: live.addOns.map((a) => ({ productId: a.productId, priceId: a.priceId, name: a.productName, quantity: a.quantity })),
      pendingChange: live.pendingChange ? { priceId: live.pendingChange.priceId, name: live.pendingChange.productName, at: live.pendingChange.at } : null,
      startsAt: live.status === 'trialing' ? live.currentPeriodEnd : null,
    };
  }
  return { enabled: true, current, offers, addOnOffers, giftPlan };
}

/** Start Stripe Checkout for a plan; returns the URL to send the browser to. */
export async function startPlan(deps: PlanDeps, user: VerifiedUser, input: { priceId: string }): Promise<{ url: string }> {
  if (!(await deps.purchasingOn(user.uid))) throw new ForbiddenError('Plans are not open yet', { code: 'PURCHASING_OFF' });
  if (await livePlan(deps.db, user.uid)) {
    throw new ConflictError('You already have a plan. Change it on this page.', { code: 'PLAN_EXISTS' });
  }
  // During a gift plan the paid plan waits for it to end: a Stripe trial until then, so the first
  // payment and the first month's lots come when the gift's stop (#174). Stripe wants a trial to end
  // at least 48 hours ahead, so a gift ending sooner leaves a gap of under two days on Free.
  const giftPlan = await giftPlanOf(deps.db, user.uid, deps.now());
  const trialEnd = giftPlan ? new Date(Math.max(new Date(giftPlan.until).getTime(), deps.now().getTime() + MIN_TRIAL_MS)) : null;
  const priceSnap = await deps.db.collection('prices').doc(input.priceId).get();
  const price = priceSnap.exists ? ({ id: priceSnap.id, ...priceSnap.data() } as Price) : null;
  const product = price ? await productOf(deps.db, price.productId) : null;
  if (!price || !product || !isPlanPrice(price) || !isPlan(product)) throw new NotFoundError('That plan is not for sale', { code: 'PRICE_NOT_FOUND' });

  const gateway = await deps.stripe();
  if (!gateway) throw new ServiceUnavailableError('Card payments are not set up yet', { code: 'STRIPE_NOT_CONFIGURED' });
  const stripePriceId = price.stripe?.[stripeIdMode(gateway)]?.priceId;
  if (!stripePriceId) throw new ServiceUnavailableError("This plan isn't set up for card payment yet", { code: 'PRICE_NOT_PUBLISHED' });

  const customerId = await customerFor(deps.db, gateway, user.uid, user.email);
  // One Checkout per family, plan and ten minutes: a double tap opens the same page.
  const window = Math.floor(deps.now().getTime() / 600_000);
  const session = await gateway.createCheckoutSession({
    kind: 'subscription',
    ref: user.uid,
    stripePriceId,
    quantity: 1,
    customerId,
    allowPromotionCodes: true,
    trialEnd,
    successUrl: `${deps.baseUrl}/parent/plan?subscribed=1`,
    cancelUrl: `${deps.baseUrl}/parent/plan`,
    idempotencyKey: `plan:${user.uid}:${price.id}:${window}`,
  });
  return { url: session.url };
}

/** Stripe's Customer Portal for the family (card, invoices, cancel; plan changes are ours, D22); returns its URL. */
export async function billingPortal(deps: PlanDeps, user: VerifiedUser): Promise<{ url: string }> {
  if (!(await deps.purchasingOn(user.uid))) throw new ForbiddenError('Plans are not open yet', { code: 'PURCHASING_OFF' });
  const gateway = await deps.stripe();
  if (!gateway) throw new ServiceUnavailableError('Card payments are not set up yet', { code: 'STRIPE_NOT_CONFIGURED' });
  const account = (await deps.db.collection(BILLING_ACCOUNTS).doc(user.uid).get()).data();
  const customerId = account?.stripe?.[stripeIdMode(gateway)]?.customerId;
  if (typeof customerId !== 'string' || !customerId) throw new NotFoundError('Nothing has been bought yet', { code: 'NO_BILLING_ACCOUNT' });
  return gateway.createPortalSession({ customerId, returnUrl: `${deps.baseUrl}/parent/plan` });
}

/**
 * Set how many of a monthly add-on (e.g. Extra child) the family's plan has. More is charged now,
 * pro-rated; fewer credits the unused part of this month to the next bill. Stripe's billing page
 * cannot change a subscription with more than one product, so this is the only place to do it. The
 * ledger is brought up to date at once, the same way the webhook does it (which then finds nothing
 * to change).
 */
export async function setAddOn(deps: PlanDeps, user: VerifiedUser, input: { priceId: string; quantity: number }): Promise<PlansView> {
  if (!(await deps.purchasingOn(user.uid))) throw new ForbiddenError('Plans are not open yet', { code: 'PURCHASING_OFF' });
  const live = await livePlan(deps.db, user.uid);
  if (!live) throw new ConflictError('Add-ons come with a plan: choose a plan first', { code: 'NO_PLAN' });
  refuseWhileWaiting(live);
  const priceSnap = await deps.db.collection('prices').doc(input.priceId).get();
  const price = priceSnap.exists ? ({ id: priceSnap.id, ...priceSnap.data() } as Price) : null;
  const product = price ? await productOf(deps.db, price.productId) : null;
  if (!price || !product || !isPlanPrice(price) || !isAddOn(product)) throw new NotFoundError('That add-on is not for sale', { code: 'PRICE_NOT_FOUND' });
  const gateway = await deps.stripe();
  if (!gateway) throw new ServiceUnavailableError('Card payments are not set up yet', { code: 'STRIPE_NOT_CONFIGURED' });
  const stripePriceId = price.stripe?.[stripeIdMode(gateway)]?.priceId;
  if (!stripePriceId) throw new ServiceUnavailableError("This add-on isn't set up for card payment yet", { code: 'PRICE_NOT_PUBLISHED' });

  const quantity = input.quantity;
  const had = live.addOns.find((a) => a.priceId === price.id)?.quantity ?? 0;
  if (quantity === had) return getPlans(deps, user);
  // A waiting downgrade's schedule holds the add-ons as they were: drop it, change, and make it again.
  const waiting = live.pendingChange ? await planChangeIds(deps, gateway, live, live.pendingChange.priceId) : null;
  if (waiting) await gateway.releaseSchedule(live.id);
  let snapshot: SubscriptionSnapshot;
  try {
    snapshot = await gateway.setSubscriptionItemQuantity({
      subscriptionId: live.id,
      stripePriceId,
      quantity,
      charge: quantity > had ? 'now' : 'credit',
      idempotencyKey: `addon:${live.id}:${price.id}:${had}:${quantity}`,
    });
  } catch (error) {
    if ((error as { type?: string }).type === 'StripeCardError') {
      throw new PaymentRequiredError('The card was declined. Check it on the billing page and try again.', { code: 'PAYMENT_FAILED', cause: error });
    }
    throw error;
  } finally {
    if (waiting) snapshot = await gateway.schedulePriceChange({ subscriptionId: live.id, ...waiting });
  }
  return applyAndView(deps, user, snapshot, live.id);
}

async function applyAndView(deps: PlanDeps, user: VerifiedUser, snapshot: SubscriptionSnapshot, subscriptionId: string): Promise<PlansView> {
  const repo = subscriptions.using(deps.db);
  await deps.db.runTransaction((tx) => applySnapshotIn(tx, deps, repo, snapshot, subscriptionId));
  return getPlans(deps, user);
}

/** The Stripe price ids to swap the live plan's price for another plan's. */
async function planChangeIds(deps: PlanDeps, gateway: StripeGateway, live: WithId<Subscription>, toPriceId: string) {
  const mode = stripeIdMode(gateway);
  const [from, to] = await Promise.all([live.priceId, toPriceId].map((id) => deps.db.collection('prices').doc(id).get()));
  const fromStripePriceId = (from.data() as Price | undefined)?.stripe?.[mode]?.priceId;
  const toStripePriceId = (to.data() as Price | undefined)?.stripe?.[mode]?.priceId;
  if (!fromStripePriceId) throw new ServiceUnavailableError("Your plan isn't set up for card payment in this mode", { code: 'PRICE_NOT_PUBLISHED' });
  if (!toStripePriceId) throw new ServiceUnavailableError("This plan isn't set up for card payment yet", { code: 'PRICE_NOT_PUBLISHED' });
  return { fromStripePriceId, toStripePriceId };
}

/**
 * Change the family's plan (D6, D22). A plan costing the same or more applies now: Stripe invoices
 * the pro-rated difference at once and this month's units become the new plan's, less what was
 * used (D19). A cheaper plan applies at the renewal, through a Stripe subscription schedule; until
 * then the plan shows the change waiting. Choosing the current plan drops a waiting change.
 */
export async function changePlan(deps: PlanDeps, user: VerifiedUser, input: { priceId: string }): Promise<PlansView> {
  if (!(await deps.purchasingOn(user.uid))) throw new ForbiddenError('Plans are not open yet', { code: 'PURCHASING_OFF' });
  const live = await livePlan(deps.db, user.uid);
  if (!live) throw new ConflictError('Choose a plan first', { code: 'NO_PLAN' });
  refuseWhileWaiting(live);
  const gateway = await deps.stripe();
  if (!gateway) throw new ServiceUnavailableError('Card payments are not set up yet', { code: 'STRIPE_NOT_CONFIGURED' });

  if (input.priceId === live.priceId) {
    if (!live.pendingChange) return getPlans(deps, user);
    return applyAndView(deps, user, await gateway.releaseSchedule(live.id), live.id);
  }
  const [toSnap, fromSnap] = await Promise.all([input.priceId, live.priceId].map((id) => deps.db.collection('prices').doc(id).get()));
  const to = toSnap.exists ? ({ id: toSnap.id, ...toSnap.data() } as Price) : null;
  const product = to ? await productOf(deps.db, to.productId) : null;
  if (!to || !product || !isPlanPrice(to) || !isPlan(product)) throw new NotFoundError('That plan is not for sale', { code: 'PRICE_NOT_FOUND' });
  const ids = await planChangeIds(deps, gateway, live, to.id);
  const fromAmount = (fromSnap.data() as Price | undefined)?.amountMinor ?? 0;

  if (to.amountMinor < fromAmount) {
    return applyAndView(deps, user, await gateway.schedulePriceChange({ subscriptionId: live.id, ...ids }), live.id);
  }
  let snapshot: SubscriptionSnapshot;
  try {
    snapshot = await gateway.changePriceNow({ subscriptionId: live.id, ...ids, idempotencyKey: `plan-change:${live.id}:${live.priceId}:${to.id}:${live.currentPeriodStart}` });
  } catch (error) {
    if ((error as { type?: string }).type === 'StripeCardError') {
      throw new PaymentRequiredError('The card was declined. Check it on the billing page and try again.', { code: 'PAYMENT_FAILED', cause: error });
    }
    throw error;
  }
  return applyAndView(deps, user, snapshot, live.id);
}

// ---------------------------------------------------------------------------
// Stripe events
// ---------------------------------------------------------------------------

const SUBSCRIPTION_EVENTS = new Set(['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted']);

/** The subscription id an `invoice.paid` is for (Stripe API 2025+: `parent.subscription_details`). */
function invoiceSubscriptionId(invoice: Record<string, unknown>): string | null {
  const parent = invoice.parent as { subscription_details?: { subscription?: unknown } } | undefined;
  const fromParent = parent?.subscription_details?.subscription;
  if (typeof fromParent === 'string') return fromParent;
  return str(invoice.subscription);
}

/** Our price id from a published Stripe Price's lookup key (`sp_<price id>`). */
function ourPriceId(lookupKey: string | null): string | null {
  return lookupKey?.startsWith('sp_') ? lookupKey.slice(3) : null;
}

const iso = (d: Date) => d.toISOString();

/** The lots a live plan should have for its current period (ids make adding them idempotent). */
export function planLots(
  subscriptionId: string,
  product: Pick<Product, 'grants'>,
  quantity: number,
  periodStart: Date,
  periodEnd: Date,
  /** Add-ons: `addon:<product id>`, so each add-on's lots are its own. The plan's lots have none. */
  part: string | null = null
): EntitlementLot[] {
  const grants = (product.grants as ProductGrant[]).map((g) => ({ ...g, quantity: g.quantity * quantity }));
  const monthly = grants.filter((g) => g.reset === 'per_period');
  const once = grants.filter((g) => g.reset !== 'per_period');
  const sourceRef = subscriptionId;
  const base = part ? `plan:${subscriptionId}:${part}` : `plan:${subscriptionId}`;
  return [
    ...lotsFromGrants(monthly, { idPrefix: `${base}:${Math.floor(periodStart.getTime() / 1000)}`, source: 'plan', sourceRef, childId: null, now: periodStart, validTo: periodEnd }),
    ...lotsFromGrants(once, { idPrefix: `${base}:once`, source: 'plan', sourceRef, childId: null, now: periodStart }),
  ];
}

/**
 * Stripe events for plans. Every one brings `subscriptions/{id}` up to date from Stripe's state
 * (fetched for Checkout and invoice events, carried by subscription events), adds the current
 * period's lots while the plan is live, and ends the plan's lots once it has ended.
 */
export function planStripeEvents(deps: Pick<PlanDeps, 'db' | 'stripe' | 'now'>): StripeEventHandler {
  const snapshots = new Map<string, SubscriptionSnapshot>();
  const repo = subscriptions.using(deps.db);

  async function fetchSnapshot(id: string | null): Promise<SubscriptionSnapshot | null> {
    if (!id) return null;
    const gateway = await deps.stripe();
    return gateway ? gateway.getSubscription(id) : null;
  }

  async function snapshotFor(event: StripeEvent): Promise<SubscriptionSnapshot | null> {
    const object = event.data?.object ?? {};
    if (event.type === 'checkout.session.completed') {
      return metadataOf(object).kind === 'subscription' ? fetchSnapshot(str(object.subscription)) : null;
    }
    if (event.type === 'invoice.paid') return fetchSnapshot(invoiceSubscriptionId(object));
    if (SUBSCRIPTION_EVENTS.has(event.type)) return subscriptionSnapshot(object);
    return null;
  }

  return {
    kind: 'subscription',
    async resolve(event) {
      const snapshot = await snapshotFor(event);
      if (!snapshot || snapshot.metadata.kind !== 'subscription' || !snapshot.metadata.ownerUid) return null;
      if (event.type === 'customer.subscription.deleted') snapshot.status = 'canceled';
      snapshots.set(event.id, snapshot);
      return snapshot.id;
    },
    async applyIn(tx, event, subscriptionId) {
      const snapshot = snapshots.get(event.id);
      if (!snapshot) return { outcome: 'ignored_missing', after: null };
      return applySnapshotIn(tx, deps, repo, snapshot, subscriptionId);
    },
  };
}

async function applySnapshotIn(
  tx: Transaction,
  deps: Pick<PlanDeps, 'db' | 'stripe' | 'now'>,
  repo: ReturnType<typeof subscriptions.using>,
  snapshot: SubscriptionSnapshot,
  subscriptionId: string
): Promise<{ outcome: string; after: null }> {
  const now = deps.now();
  const ownerUid = snapshot.metadata.ownerUid;
  // Reads first (Firestore transactions read before they write): each item's price and product.
  const resolved: Array<{ item: SubscriptionSnapshot['items'][number]; price: Price; product: Product }> = [];
  for (const it of snapshot.items) {
    const id = ourPriceId(it.lookupKey);
    if (!id) continue;
    const priceSnap = await tx.get(deps.db.collection('prices').doc(id));
    if (!priceSnap.exists) continue;
    const price = { id: priceSnap.id, ...priceSnap.data() } as Price;
    const productSnap = await tx.get(deps.db.collection('products').doc(price.productId));
    if (productSnap.exists) resolved.push({ item: it, price, product: { id: productSnap.id, ...productSnap.data() } as Product });
  }
  const planEntry = resolved.find((r) => r.product.set === 'plans');
  if (!planEntry) return { outcome: 'ignored_unknown_price', after: null };
  // A plan change waiting for the renewal (a downgrade, D6): the next phase's plan price.
  let pendingChange: Subscription['pendingChange'] = null;
  for (const key of snapshot.nextPhase?.lookupKeys ?? []) {
    const id = ourPriceId(key);
    if (!id || id === planEntry.price.id) continue;
    const priceSnap = await tx.get(deps.db.collection('prices').doc(id));
    if (!priceSnap.exists) continue;
    const productSnap = await tx.get(deps.db.collection('products').doc((priceSnap.data() as Price).productId));
    if (productSnap.exists && (productSnap.data() as Product).set === 'plans') {
      pendingChange = { priceId: id, productName: (productSnap.data() as Product).name, at: iso(snapshot.nextPhase!.at) };
      break;
    }
  }
  const { item, product } = planEntry;
  const priceId = planEntry.price.id;
  const addOns = resolved.filter((r) => r !== planEntry && r.product.set === 'top_ups' && r.product.kind === 'subscription');
  const existing = await repo.getIn(tx, subscriptionId);
  const ledger = await readLedgerIn(tx, deps.db, ownerUid, now);
  const gateway = await deps.stripe();
  const mode = gateway ? stripeIdMode(gateway) : 'test';

  const live = isLiveStatus(snapshot.status);
  // A plan chosen during a gift plan waits as a Stripe trial until the gift ends: no lots until then.
  const waiting = snapshot.status === 'trialing';
  let outcome = 'synced';
  let ledgerChanged = false;

  if (live && !waiting) {
    // Make the current period's plan lots match the plan as it is now. A missing lot is added; a
    // lot whose quantity differs (the family changed plan mid-month, or the plan's grants were
    // edited) gets the new quantity and keeps what was spent, so an upgrade gives the new monthly
    // amount minus what was used this month (D19); a plan lot of a component the plan no longer
    // gives ends. Earlier months' lots are left alone.
    const wanted = [
      ...planLots(subscriptionId, product, item.quantity, item.periodStart, item.periodEnd),
      ...addOns.flatMap((a) => planLots(subscriptionId, a.product, a.item.quantity, a.item.periodStart, a.item.periodEnd, `addon:${a.product.id}`)),
    ];
    const nameOf = (lotId: string) => addOns.find((a) => lotId.includes(`:addon:${a.product.id}:`))?.product.name ?? product.name;
    const wantedIds = new Set(wanted.map((lot) => lot.id));
    const currentIds = new Set([
      ...wanted.map((lot) => lot.id),
      ...ledger.lots
        .filter((l) => l.source === 'plan' && l.sourceRef === subscriptionId && isLive(l, now) && (l.validTo === null || l.validFrom.getTime() === item.periodStart.getTime()))
        .map((l) => l.id),
    ]);
    const changes: Array<{ component: string; delta: number; reason: string }> = [];
    let lots = ledger.lots;
    for (const lot of wanted) {
      const found = lots.find((l) => l.id === lot.id);
      if (!found) {
        lots = [...lots, lot];
        changes.push({ component: lot.component, delta: lot.quantity, reason: lot.validTo ? `"${nameOf(lot.id)}", ${iso(item.periodStart).slice(0, 10)} to ${iso(item.periodEnd).slice(0, 10)}` : `"${nameOf(lot.id)}"` });
      } else if (found.quantity !== lot.quantity && !found.endedAt) {
        const delta = Math.max(lot.quantity, found.spent) - Math.max(found.quantity, found.spent);
        lots = lots.map((l) => (l.id === lot.id ? { ...l, quantity: lot.quantity } : l));
        changes.push({ component: lot.component, delta, reason: `Plan changed to "${product.name}"` });
      }
    }
    for (const id of currentIds) {
      if (wantedIds.has(id)) continue;
      const gone = lots.find((l) => l.id === id)!;
      lots = lots.map((l) => (l.id === id ? { ...l, endedAt: now } : l));
      changes.push({ component: gone.component, delta: -lotRemaining(gone), reason: `Plan changed to "${product.name}"` });
    }
    if (changes.length) {
      const before = new Map(changes.map((c) => [c.component, familyRemaining(ledger.lots, c.component, now)]));
      ledger.lots = lots;
      ledgerChanged = true;
      outcome = 'granted';
      for (const change of changes) {
        historyIn(tx, deps.db, ownerUid, {
          source: 'plan',
          byUid: null,
          byEmail: 'stripe',
          childId: null,
          childName: null,
          component: change.component,
          mode: 'add',
          quantity: change.delta,
          remainingBefore: before.get(change.component) ?? 0,
          remainingAfter: familyRemaining(ledger.lots, change.component, now),
          reason: change.reason,
          subscriptionId,
        });
      }
    }
  } else if (!existing?.endedAt && ['canceled', 'unpaid', 'incomplete_expired'].includes(snapshot.status)) {
    // The plan has ended: its lots end now (what was made with them stays, D7).
    const ending = ledger.lots.filter((lot) => lot.source === 'plan' && lot.sourceRef === subscriptionId && isLive(lot, now));
    if (ending.length) {
      const before = new Map(ending.map((lot) => [lot.component, familyRemaining(ledger.lots, lot.component, now)]));
      ledger.lots = ledger.lots.map((lot) => (ending.some((e) => e.id === lot.id) ? { ...lot, endedAt: now } : lot));
      ledgerChanged = true;
      for (const lot of ending) {
        historyIn(tx, deps.db, ownerUid, {
          source: 'plan',
          byUid: null,
          byEmail: 'stripe',
          childId: null,
          childName: null,
          component: lot.component,
          mode: 'add',
          quantity: -lotRemaining(lot),
          remainingBefore: before.get(lot.component) ?? 0,
          remainingAfter: familyRemaining(ledger.lots, lot.component, now),
          reason: `"${product.name}" plan ended`,
          subscriptionId,
        });
      }
    }
    outcome = 'ended';
  }

  if (ledgerChanged) writeLedgerIn(tx, ledger, now);
  const record = {
    ownerUid,
    productId: product.id,
    priceId,
    productName: product.name,
    status: snapshot.status,
    cancelAtPeriodEnd: snapshot.cancelAtPeriodEnd,
    currentPeriodStart: iso(item.periodStart),
    currentPeriodEnd: iso(item.periodEnd),
    mode,
    addOns: addOns.map((a) => ({ productId: a.product.id, priceId: a.price.id, productName: a.product.name, quantity: a.item.quantity })),
    pendingChange,
    endedAt: outcome === 'ended' ? iso(now) : (existing?.endedAt ?? null),
  };
  if (existing) await repo.updateIn(tx, subscriptionId, record);
  else await repo.createIn(tx, record, { id: subscriptionId });
  return { outcome, after: null };
}
