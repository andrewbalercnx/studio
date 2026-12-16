import { describe, expect, it } from 'vitest';
import type { VerifiedUser } from '../../http';
import { FakeFirestore } from '../../testing/fake-firestore';
import { seedFreePlan } from '../../testing/free-plan';
import { FakeStripeGateway } from '../../stripe/gateway';
import { publishProductToStripe } from '../../stripe/publish';
import { handleStripeWebhook } from '../../stripe/webhook';
import { getPurchase, listPurchases, purchaseStripeEvents, startPurchase, topUpOffers, type PurchaseDeps } from '../service';

const NOW = new Date('2026-12-16T09:00:00Z');
const parent = { uid: 'p1', email: 'p1@test.local' } as VerifiedUser;
const other = { uid: 'p2', email: 'p2@test.local' } as VerifiedUser;

async function setup(options: { publish?: boolean; flag?: boolean } = {}) {
  const db = new FakeFirestore(() => NOW.getTime()).asFirestore();
  const stripe = new FakeStripeGateway();
  await seedFreePlan(db);
  await db.collection('products').doc('books-3').set({
    name: '3 more books',
    description: 'Three extra storybooks',
    kind: 'one_time',
    set: 'top_ups',
    scope: 'family',
    active: true,
    sortOrder: 1,
    grants: [{ component: 'storybook_allowance', quantity: 3, reset: 'lifetime' }],
  });
  await db.collection('prices').doc('books-3-gbp').set({ productId: 'books-3', currency: 'GBP', amountMinor: 499, interval: null, active: true });
  if (options.publish !== false) await publishProductToStripe({ db, stripe: async () => stripe, now: () => NOW }, 'books-3', 'admin@test');
  const deps: PurchaseDeps = {
    db,
    stripe: async () => stripe,
    now: () => NOW,
    baseUrl: 'https://app.test',
    purchasingOn: async () => options.flag !== false,
  };
  const webhook = (body: unknown) => handleStripeWebhook({ db, stripe: deps.stripe }, [purchaseStripeEvents(deps)], JSON.stringify(body), 'fake');
  return { db, stripe, deps, webhook };
}

async function bookLots(db: FirebaseFirestore.Firestore) {
  const lots = ((await db.collection('entitlementLedgers').doc('p1').get()).data()?.lots ?? []) as Array<{ id: string; component: string; quantity: number; source: string; endedAt: unknown }>;
  return lots.filter((lot) => lot.component === 'storybook_allowance');
}

describe('top-ups', () => {
  it('offers published top-ups and nothing while the flag is off', async () => {
    const { deps } = await setup();
    expect(await topUpOffers(deps, parent)).toEqual({
      enabled: true,
      offers: [
        {
          productId: 'books-3',
          name: '3 more books',
          description: 'Three extra storybooks',
          grants: [{ component: 'storybook_allowance', label: expect.any(String), unit: expect.any(String), quantity: 3 }],
          priceId: 'books-3-gbp',
          amountMinor: 499,
          currency: 'GBP',
        },
      ],
    });
    expect(await topUpOffers({ ...deps, purchasingOn: async () => false }, parent)).toEqual({ enabled: false, offers: [] });
  });

  it('leaves out a top-up whose price is not published', async () => {
    const { deps } = await setup({ publish: false });
    expect((await topUpOffers(deps, parent)).offers).toEqual([]);
    await expect(startPurchase(deps, parent, { priceId: 'books-3-gbp' })).rejects.toMatchObject({ code: 'PRICE_NOT_PUBLISHED' });
  });

  it('refuses while purchasing is off, and odd quantities', async () => {
    const { deps } = await setup({ flag: false });
    await expect(startPurchase(deps, parent, { priceId: 'books-3-gbp' })).rejects.toMatchObject({ code: 'PURCHASING_OFF' });
    const on = { ...deps, purchasingOn: async () => true };
    await expect(startPurchase(on, parent, { priceId: 'books-3-gbp', quantity: 11 })).rejects.toMatchObject({ code: 'INVALID_QUANTITY' });
    await expect(startPurchase(on, parent, { priceId: 'nope' })).rejects.toMatchObject({ code: 'PRICE_NOT_FOUND' });
  });

  it('a paid Checkout adds lots once, and a full refund ends them', async () => {
    const { db, stripe, deps, webhook } = await setup();
    const { purchaseId, url } = await startPurchase(deps, parent, { priceId: 'books-3-gbp', quantity: 2 });
    expect(url).toMatch(/^https:\/\/checkout\.stripe\.test\//);
    const [sessionId, session] = [...stripe.sessions.entries()][0];
    expect(session).toMatchObject({ kind: 'purchase', ref: purchaseId, quantity: 2, allowPromotionCodes: true, successUrl: `https://app.test/parent/plan?purchase=${purchaseId}` });
    expect(await listPurchases(deps, parent)).toEqual([]); // pending is left out
    expect(await getPurchase(deps, parent, purchaseId)).toMatchObject({ status: 'pending' });

    const paid = stripe.completedEvent(sessionId);
    expect(await webhook(paid)).toMatchObject({ outcome: 'paid' });
    expect(await webhook(paid)).toMatchObject({ outcome: 'duplicate' });
    const bought = (await bookLots(db)).filter((lot) => lot.source === 'purchase');
    expect(bought).toEqual([expect.objectContaining({ quantity: 6, endedAt: null })]);
    expect(await listPurchases(deps, parent)).toEqual([expect.objectContaining({ id: purchaseId, status: 'paid', amountMinor: 998 })]);
    await expect(getPurchase(deps, other, purchaseId)).rejects.toMatchObject({ code: 'PURCHASE_NOT_FOUND' });

    // A partial refund leaves the lots alone.
    const partial = { ...stripe.refundedEvent(session.paymentIntentId), data: { object: { payment_intent: session.paymentIntentId, refunded: false } } };
    expect(await webhook(partial)).toMatchObject({ outcome: 'partial_refund' });

    expect(await webhook(stripe.refundedEvent(session.paymentIntentId))).toMatchObject({ outcome: 'refunded' });
    expect((await bookLots(db)).filter((lot) => lot.source === 'purchase').every((lot) => lot.endedAt)).toBe(true);
    expect(await getPurchase(deps, parent, purchaseId)).toMatchObject({ status: 'refunded' });
    const history = await db.collection('entitlementLedgers').doc('p1').collection('grants').get();
    expect(history.docs.map((d) => d.data().quantity).sort()).toEqual([-6, 6]);
  });
});
