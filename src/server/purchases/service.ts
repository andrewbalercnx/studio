/**
 * Top-ups: one-time products a family buys through Stripe Checkout (purchasing
 * phase 2, docs/sprints/purchasing/PLAN.md). Only products in the Top-ups set,
 * of kind `one_time` and scope `family`, with an active price published to
 * Stripe in this mode, are offered. Buying one makes a `pending` purchase and a
 * Checkout Session; the webhook (`purchaseStripeEvents`) marks it paid and adds
 * its grants to the ledger as `purchase` lots that never expire (D4), and a full
 * refund ends those lots (units already spent stay spent). Everything here is
 * behind the `purchasing` flag.
 */
import { randomUUID } from 'node:crypto';
import type { OfferGrant, PurchaseView, TopUpOffer, TopUpOffers } from '@storypic/shared-types';
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { ENTITLEMENT_COMPONENTS } from '@/lib/catalog/entitlement-components';
import type { EntitlementComponentKey, EntitlementLot, Price, Product, ProductGrant } from '@/lib/types';
import { purchases } from '../data/repositories';
import type { WithId } from '../data/repository';
import type { Purchase } from '../data/schemas/purchase';
import { readLedgerIn, writeLedgerIn, LEDGERS_COLLECTION } from '../entitlements/ledger';
import { isLive, lotRemaining, lotsFromGrants } from '../entitlements/lots';
import { BadRequestError, ForbiddenError, NotFoundError, ServiceUnavailableError } from '../errors';
import type { VerifiedUser } from '../http';
import { customerFor } from '../stripe/customers';
import { stripeIdMode, type StripeGateway } from '../stripe/gateway';
import { metadataOf, str, type StripeEventHandler } from '../stripe/webhook';

export type PurchaseDeps = {
  db: Firestore;
  stripe: () => Promise<StripeGateway | null>;
  now: () => Date;
  baseUrl: string;
  purchasingOn: (ownerUid: string) => Promise<boolean>;
};

export const MAX_PURCHASE_QUANTITY = 10;

function grantView(grants: Pick<ProductGrant, 'component' | 'quantity'>[], times = 1): OfferGrant[] {
  return grants
    .filter((g) => g.component in ENTITLEMENT_COMPONENTS)
    .map((g) => {
      const def = ENTITLEMENT_COMPONENTS[g.component as EntitlementComponentKey];
      return { component: def.key, label: def.label, unit: def.unit, quantity: g.quantity * times };
    });
}

function isTopUp(product: Product): boolean {
  return product.active && product.set === 'top_ups' && product.kind === 'one_time' && product.scope === 'family' && product.grants.length > 0;
}

async function requirePurchasing(deps: PurchaseDeps, user: VerifiedUser): Promise<void> {
  if (!(await deps.purchasingOn(user.uid))) throw new ForbiddenError('Buying top-ups is not open yet', { code: 'PURCHASING_OFF' });
}

/** The top-ups for sale: an active GBP one-off price published to Stripe in this mode, cheapest first. */
export async function topUpOffers(deps: PurchaseDeps, user: VerifiedUser): Promise<TopUpOffers> {
  if (!(await deps.purchasingOn(user.uid))) return { enabled: false, offers: [] };
  const gateway = await deps.stripe();
  if (!gateway) return { enabled: false, offers: [] };
  const mode = stripeIdMode(gateway);
  const [productSnap, priceSnap] = await Promise.all([
    deps.db.collection('products').where('set', '==', 'top_ups').get(),
    deps.db.collection('prices').where('active', '==', true).get(),
  ]);
  const products = productSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Product).filter(isTopUp);
  const prices = priceSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Price);
  const offers: TopUpOffer[] = [];
  for (const product of products) {
    const price = prices
      .filter((p) => p.productId === product.id && p.currency === 'GBP' && !p.interval && p.stripe?.[mode]?.priceId)
      .sort((a, b) => a.amountMinor - b.amountMinor)[0];
    if (!price) continue;
    offers.push({
      productId: product.id,
      name: product.name,
      description: product.description ?? '',
      grants: grantView(product.grants),
      priceId: price.id,
      amountMinor: price.amountMinor,
      currency: price.currency,
    });
  }
  offers.sort((a, b) => (products.find((p) => p.id === a.productId)?.sortOrder ?? 0) - (products.find((p) => p.id === b.productId)?.sortOrder ?? 0) || a.amountMinor - b.amountMinor);
  return { enabled: true, offers };
}

/** Start Stripe Checkout for a top-up; returns the purchase id and the URL to send the browser to. */
export async function startPurchase(
  deps: PurchaseDeps,
  user: VerifiedUser,
  input: { priceId: string; quantity?: number }
): Promise<{ purchaseId: string; url: string }> {
  await requirePurchasing(deps, user);
  const quantity = input.quantity ?? 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_PURCHASE_QUANTITY) {
    throw new BadRequestError(`Buy between 1 and ${MAX_PURCHASE_QUANTITY}`, { code: 'INVALID_QUANTITY' });
  }
  const priceSnap = await deps.db.collection('prices').doc(input.priceId).get();
  const price = priceSnap.exists ? ({ id: priceSnap.id, ...priceSnap.data() } as Price) : null;
  if (!price || !price.active) throw new NotFoundError('That top-up is not for sale', { code: 'PRICE_NOT_FOUND' });
  const productSnap = await deps.db.collection('products').doc(price.productId).get();
  const product = productSnap.exists ? ({ id: productSnap.id, ...productSnap.data() } as Product) : null;
  if (!product || !isTopUp(product) || price.interval) throw new NotFoundError('That top-up is not for sale', { code: 'PRICE_NOT_FOUND' });

  const gateway = await deps.stripe();
  if (!gateway) throw new ServiceUnavailableError('Card payments are not set up yet', { code: 'STRIPE_NOT_CONFIGURED' });
  const mode = stripeIdMode(gateway);
  const stripePriceId = price.stripe?.[mode]?.priceId;
  if (!stripePriceId) throw new ServiceUnavailableError("This top-up isn't set up for card payment yet", { code: 'PRICE_NOT_PUBLISHED' });

  const customerId = await customerFor(deps.db, gateway, user.uid, user.email);
  const purchaseId = `pu_${randomUUID().replace(/-/g, '').slice(0, 20)}`;
  await purchases.using(deps.db).create(
    {
      ownerUid: user.uid,
      productId: product.id,
      priceId: price.id,
      productName: product.name,
      grants: product.grants.map((g) => ({ component: g.component, quantity: g.quantity, reset: g.reset })),
      quantity,
      unitAmountMinor: price.amountMinor,
      currency: price.currency,
      status: 'pending',
      mode,
      checkoutSessionId: null,
      paymentIntentId: null,
      amountPaidMinor: null,
      paidAt: null,
      refundedAt: null,
    },
    { id: purchaseId }
  );
  const session = await gateway.createCheckoutSession({
    kind: 'purchase',
    ref: purchaseId,
    stripePriceId,
    quantity,
    customerId,
    allowPromotionCodes: true,
    successUrl: `${deps.baseUrl}/parent/plan?purchase=${encodeURIComponent(purchaseId)}`,
    cancelUrl: `${deps.baseUrl}/parent/plan`,
    idempotencyKey: `purchase:${purchaseId}`,
  });
  await purchases.using(deps.db).update(purchaseId, { checkoutSessionId: session.id });
  return { purchaseId, url: session.url };
}

function iso(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof (value as { toDate?: unknown }).toDate === 'function') return (value as { toDate: () => Date }).toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return null;
}

function view(purchase: WithId<Purchase>): PurchaseView {
  return {
    id: purchase.id,
    productName: purchase.productName,
    grants: grantView(purchase.grants as ProductGrant[], purchase.quantity),
    quantity: purchase.quantity,
    amountMinor: purchase.amountPaidMinor ?? purchase.unitAmountMinor * purchase.quantity,
    currency: purchase.currency,
    status: purchase.status,
    createdAt: iso(purchase.createdAt),
    paidAt: purchase.paidAt,
    refundedAt: purchase.refundedAt,
  };
}

/** The family's paid and refunded purchases, newest first (Checkouts never finished are left out). */
export async function listPurchases(deps: PurchaseDeps, user: VerifiedUser): Promise<PurchaseView[]> {
  const all = await purchases.using(deps.db).listByOwner(user.uid);
  return all
    .filter((p) => p.status !== 'pending')
    .map(view)
    .sort((a, b) => (b.paidAt ?? b.createdAt ?? '').localeCompare(a.paidAt ?? a.createdAt ?? ''));
}

/** One of the family's purchases (the page Checkout returns to polls it until the webhook lands). */
export async function getPurchase(deps: PurchaseDeps, user: VerifiedUser, purchaseId: string): Promise<PurchaseView> {
  const purchase = await purchases.using(deps.db).get(purchaseId);
  if (!purchase || purchase.ownerUid !== user.uid) throw new NotFoundError('Purchase not found', { code: 'PURCHASE_NOT_FOUND' });
  return view(purchase);
}

// ---------------------------------------------------------------------------
// Stripe events
// ---------------------------------------------------------------------------

function historyIn(tx: Transaction, db: Firestore, ownerUid: string, record: Record<string, unknown>): void {
  tx.set(db.collection(LEDGERS_COLLECTION).doc(ownerUid).collection('grants').doc(), { ...record, at: FieldValue.serverTimestamp() });
}

function familyRemaining(lots: EntitlementLot[], component: string, now: Date): number {
  return lots.filter((l) => l.component === component && l.scope === 'family' && isLive(l, now)).reduce((n, l) => n + lotRemaining(l), 0);
}

/**
 * Stripe events for top-ups: a paid Checkout Session (`metadata.kind: 'purchase'`) adds the
 * purchase's lots; a full refund (`charge.refunded` with `refunded: true`) ends them.
 */
export function purchaseStripeEvents(deps: Pick<PurchaseDeps, 'db' | 'now'>): StripeEventHandler {
  const repo = purchases.using(deps.db);
  return {
    kind: 'purchase',
    async resolve(event) {
      const object = event.data?.object ?? {};
      if (event.type === 'checkout.session.completed') {
        const metadata = metadataOf(object);
        return metadata.kind === 'purchase' ? (metadata.purchaseId ?? null) : null;
      }
      if (event.type === 'charge.refunded') {
        const intent = str(object.payment_intent);
        if (!intent) return null;
        const match = await deps.db.collection('purchases').where('paymentIntentId', '==', intent).limit(1).get();
        return match.empty ? null : match.docs[0].id;
      }
      return null;
    },
    async applyIn(tx, event, purchaseId) {
      const object = event.data?.object ?? {};
      const purchase = await repo.getIn(tx, purchaseId);
      if (!purchase) return { outcome: 'ignored_missing', after: null };
      const now = deps.now();

      if (event.type === 'checkout.session.completed') {
        if (object.payment_status !== 'paid') return { outcome: 'unpaid', after: null };
        if (purchase.status !== 'pending') return { outcome: `ignored_${purchase.status}`, after: null };
        const ledger = await readLedgerIn(tx, deps.db, purchase.ownerUid, now);
        const grants = (purchase.grants as ProductGrant[]).map((g) => ({ ...g, quantity: g.quantity * purchase.quantity }));
        const before = new Map(grants.map((g) => [g.component, familyRemaining(ledger.lots, g.component, now)]));
        ledger.lots = [...ledger.lots, ...lotsFromGrants(grants, { idPrefix: `purchase:${purchase.id}`, source: 'purchase', sourceRef: purchase.id, childId: null, now })];
        writeLedgerIn(tx, ledger, now);
        for (const g of grants) {
          historyIn(tx, deps.db, purchase.ownerUid, {
            source: 'purchase',
            byUid: purchase.ownerUid,
            byEmail: null,
            childId: null,
            childName: null,
            component: g.component,
            mode: 'add',
            quantity: g.quantity,
            remainingBefore: before.get(g.component) ?? 0,
            remainingAfter: familyRemaining(ledger.lots, g.component, now),
            reason: `Bought "${purchase.productName}" (${purchase.id})`,
            purchaseId: purchase.id,
          });
        }
        await repo.updateIn(tx, purchase.id, {
          status: 'paid',
          paidAt: now.toISOString(),
          paymentIntentId: str(object.payment_intent),
          amountPaidMinor: typeof object.amount_total === 'number' ? object.amount_total : null,
        });
        return { outcome: 'paid', after: null };
      }

      // charge.refunded: only a full refund ends what was bought.
      if (object.refunded !== true) return { outcome: 'partial_refund', after: null };
      if (purchase.status !== 'paid') return { outcome: `ignored_${purchase.status}`, after: null };
      const ledger = await readLedgerIn(tx, deps.db, purchase.ownerUid, now);
      const ended = ledger.lots.filter((lot) => lot.source === 'purchase' && lot.sourceRef === purchase.id && !lot.endedAt);
      const before = new Map(ended.map((lot) => [lot.component, familyRemaining(ledger.lots, lot.component, now)]));
      ledger.lots = ledger.lots.map((lot) => (ended.some((e) => e.id === lot.id) ? { ...lot, endedAt: now } : lot));
      writeLedgerIn(tx, ledger, now);
      for (const lot of ended) {
        historyIn(tx, deps.db, purchase.ownerUid, {
          source: 'purchase',
          byUid: null,
          byEmail: 'stripe',
          childId: null,
          childName: null,
          component: lot.component,
          mode: 'add',
          quantity: -lotRemaining(lot),
          remainingBefore: before.get(lot.component) ?? 0,
          remainingAfter: familyRemaining(ledger.lots, lot.component, now),
          reason: `Refunded "${purchase.productName}" (${purchase.id})`,
          purchaseId: purchase.id,
        });
      }
      await repo.updateIn(tx, purchase.id, { status: 'refunded', refundedAt: now.toISOString() });
      return { outcome: 'refunded', after: null };
    },
  };
}

