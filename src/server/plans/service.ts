/**
 * Plans: monthly Stripe subscriptions (purchasing phase 3a, docs/sprints/purchasing/PLAN.md).
 *
 * A plan is a product in the Plans set, kind `subscription`, monthly (D20), with an active GBP
 * price published to Stripe. The family subscribes through Stripe Checkout and manages the
 * subscription (card, invoices, cancel) on Stripe's Customer Portal. Stripe is the source of the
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
import { ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError } from '../errors';
import type { VerifiedUser } from '../http';
import { familyRemaining, grantView, historyIn } from '../purchases/ledger-history';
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

function isPlan(product: Product): boolean {
  return product.active && product.set === 'plans' && product.kind === 'subscription' && product.interval === 'month' && product.grants.length > 0;
}

function isPlanPrice(price: Price): boolean {
  return price.active && price.currency === 'GBP' && price.interval === 'month';
}

/** The family's live plan, if any (newest first, in case Stripe ever holds two). */
async function livePlan(db: Firestore, ownerUid: string): Promise<WithId<Subscription> | null> {
  const all = await subscriptions.using(db).listByOwner(ownerUid);
  return all.filter((s) => !s.endedAt && isLiveStatus(s.status)).sort((a, b) => b.currentPeriodStart.localeCompare(a.currentPeriodStart))[0] ?? null;
}

async function productOf(db: Firestore, productId: string): Promise<Product | null> {
  const snap = await db.collection('products').doc(productId).get();
  return snap.exists ? ({ id: snap.id, ...snap.data() } as Product) : null;
}

/** The family's plan and the plans for sale. */
export async function getPlans(deps: PlanDeps, user: VerifiedUser): Promise<PlansView> {
  if (!(await deps.purchasingOn(user.uid))) return { enabled: false, current: null, offers: [] };
  const gateway = await deps.stripe();
  if (!gateway) return { enabled: false, current: null, offers: [] };
  const mode = stripeIdMode(gateway);
  const [productSnap, priceSnap, live] = await Promise.all([
    deps.db.collection('products').where('set', '==', 'plans').get(),
    deps.db.collection('prices').where('active', '==', true).get(),
    livePlan(deps.db, user.uid),
  ]);
  const products = productSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Product);
  const prices = priceSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Price);
  const offers: PlanOffer[] = [];
  for (const product of products.filter(isPlan).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))) {
    const price = prices.filter((p) => p.productId === product.id && isPlanPrice(p) && p.stripe?.[mode]?.priceId).sort((a, b) => a.amountMinor - b.amountMinor)[0];
    if (!price) continue;
    offers.push({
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
  let current: PlanView | null = null;
  if (live) {
    const product = products.find((p) => p.id === live.productId) ?? null;
    current = {
      subscriptionId: live.id,
      productId: live.productId,
      name: live.productName,
      status: live.status,
      cancelAtPeriodEnd: live.cancelAtPeriodEnd,
      currentPeriodEnd: live.currentPeriodEnd,
      grants: product ? grantView(product.grants) : [],
    };
  }
  return { enabled: true, current, offers };
}

/** Start Stripe Checkout for a plan; returns the URL to send the browser to. */
export async function startPlan(deps: PlanDeps, user: VerifiedUser, input: { priceId: string }): Promise<{ url: string }> {
  if (!(await deps.purchasingOn(user.uid))) throw new ForbiddenError('Plans are not open yet', { code: 'PURCHASING_OFF' });
  if (await livePlan(deps.db, user.uid)) {
    throw new ConflictError('You already have a plan. Change it on the billing page.', { code: 'PLAN_EXISTS' });
  }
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
    successUrl: `${deps.baseUrl}/parent/plan?subscribed=1`,
    cancelUrl: `${deps.baseUrl}/parent/plan`,
    idempotencyKey: `plan:${user.uid}:${price.id}:${window}`,
  });
  return { url: session.url };
}

/** Stripe's Customer Portal for the family (card, invoices, cancel); returns its URL. */
export async function billingPortal(deps: PlanDeps, user: VerifiedUser): Promise<{ url: string }> {
  if (!(await deps.purchasingOn(user.uid))) throw new ForbiddenError('Plans are not open yet', { code: 'PURCHASING_OFF' });
  const gateway = await deps.stripe();
  if (!gateway) throw new ServiceUnavailableError('Card payments are not set up yet', { code: 'STRIPE_NOT_CONFIGURED' });
  const account = (await deps.db.collection(BILLING_ACCOUNTS).doc(user.uid).get()).data();
  const customerId = account?.stripe?.[stripeIdMode(gateway)]?.customerId;
  if (typeof customerId !== 'string' || !customerId) throw new NotFoundError('Nothing has been bought yet', { code: 'NO_BILLING_ACCOUNT' });
  return gateway.createPortalSession({ customerId, returnUrl: `${deps.baseUrl}/parent/plan` });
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
export function planLots(subscriptionId: string, product: Pick<Product, 'grants'>, quantity: number, periodStart: Date, periodEnd: Date): EntitlementLot[] {
  const grants = (product.grants as ProductGrant[]).map((g) => ({ ...g, quantity: g.quantity * quantity }));
  const monthly = grants.filter((g) => g.reset === 'per_period');
  const once = grants.filter((g) => g.reset !== 'per_period');
  const sourceRef = subscriptionId;
  return [
    ...lotsFromGrants(monthly, { idPrefix: `plan:${subscriptionId}:${Math.floor(periodStart.getTime() / 1000)}`, source: 'plan', sourceRef, childId: null, now: periodStart, validTo: periodEnd }),
    ...lotsFromGrants(once, { idPrefix: `plan:${subscriptionId}:once`, source: 'plan', sourceRef, childId: null, now: periodStart }),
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
  const item = snapshot.items[0];
  const priceId = ourPriceId(item?.lookupKey ?? null);
  if (!item || !priceId) return { outcome: 'ignored_unknown_price', after: null };

  // Reads first (Firestore transactions read before they write).
  const priceSnap = await tx.get(deps.db.collection('prices').doc(priceId));
  const price = priceSnap.exists ? ({ id: priceSnap.id, ...priceSnap.data() } as Price) : null;
  const productSnap = price ? await tx.get(deps.db.collection('products').doc(price.productId)) : null;
  const product = productSnap?.exists ? ({ id: productSnap.id, ...productSnap.data() } as Product) : null;
  if (!price || !product) return { outcome: 'ignored_unknown_price', after: null };
  const existing = await repo.getIn(tx, subscriptionId);
  const ledger = await readLedgerIn(tx, deps.db, ownerUid, now);
  const gateway = await deps.stripe();
  const mode = gateway ? stripeIdMode(gateway) : 'test';

  const live = isLiveStatus(snapshot.status);
  let outcome = 'synced';
  let ledgerChanged = false;

  if (live) {
    // Make the current period's plan lots match the plan as it is now. A missing lot is added; a
    // lot whose quantity differs (the family changed plan mid-month, or the plan's grants were
    // edited) gets the new quantity and keeps what was spent, so an upgrade gives the new monthly
    // amount minus what was used this month (D19); a plan lot of a component the plan no longer
    // gives ends. Earlier months' lots are left alone.
    const wanted = planLots(subscriptionId, product, item.quantity, item.periodStart, item.periodEnd);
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
        changes.push({ component: lot.component, delta: lot.quantity, reason: lot.validTo ? `"${product.name}" plan, ${iso(item.periodStart).slice(0, 10)} to ${iso(item.periodEnd).slice(0, 10)}` : `"${product.name}" plan` });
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
    endedAt: outcome === 'ended' ? iso(now) : (existing?.endedAt ?? null),
  };
  if (existing) await repo.updateIn(tx, subscriptionId, record);
  else await repo.createIn(tx, record, { id: subscriptionId });
  return { outcome, after: null };
}
