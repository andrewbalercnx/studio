import { describe, expect, it } from 'vitest';
import type { VerifiedUser } from '../../http';
import { FakeFirestore } from '../../testing/fake-firestore';
import { FakeStripeGateway } from '../../stripe/gateway';
import { customerFor } from '../../stripe/customers';
import { publishProductToStripe } from '../../stripe/publish';
import { handleStripeWebhook } from '../../stripe/webhook';
import { subscriptions } from '../../data/repositories';
import { getPlans } from '../../plans/service';
import { lotsFromDocument } from '../../entitlements/ledger';
import { capacity, remaining } from '../../entitlements/lots';
import type { EmailMessage } from '../../parent-email/mailer';
import { listGifts, startGift, type GiftDeps } from '../service';
import { redeemGift } from '../redeem';
import { giftStripeEvents } from '../stripe-events';
import { adminReissueGift, adminVoidGift } from '../undo';

const NOW = new Date('2026-12-18T09:00:00Z');
const family = { uid: 'fam1', email: 'fam1@test.local' } as VerifiedUser;
const admin = { uid: 'admin1', email: 'admin@test.local' };

async function setup() {
  let now = NOW;
  const db = new FakeFirestore(() => now.getTime()).asFirestore();
  const stripe = new FakeStripeGateway();
  await db.collection('products').doc('family-plan').set({
    name: 'Family plan',
    kind: 'subscription',
    set: 'plans',
    scope: 'family',
    interval: 'month',
    active: true,
    grants: [
      { component: 'story_allowance', quantity: 10, reset: 'per_period' },
      { component: 'child_slots', quantity: 2, reset: 'lifetime' },
    ],
  });
  await db.collection('products').doc('gift-3m').set({ name: '3 months', kind: 'one_time', set: 'gifts', scope: 'gift', active: true, giftOf: 'family-plan', months: 3, grants: [] });
  await db.collection('products').doc('gift-bundle').set({
    name: 'Story bundle',
    kind: 'one_time',
    set: 'gifts',
    scope: 'gift',
    active: true,
    grants: [{ component: 'storybook_allowance', quantity: 5, reset: 'lifetime' }],
  });
  await db.collection('prices').doc('gift-3m-gbp').set({ productId: 'gift-3m', currency: 'GBP', amountMinor: 2400, interval: null, active: true });
  await db.collection('prices').doc('gift-bundle-gbp').set({ productId: 'gift-bundle', currency: 'GBP', amountMinor: 999, interval: null, active: true });
  for (const id of ['gift-3m', 'gift-bundle']) await publishProductToStripe({ db, stripe: async () => stripe, now: () => now }, id, 'admin@test');
  const sent: EmailMessage[] = [];
  const deps: GiftDeps = {
    db,
    stripe: async () => stripe,
    now: () => now,
    baseUrl: 'https://app.test',
    purchasingOn: async () => true,
    sendEmail: async (m) => void sent.push(m),
  };
  const webhook = (body: unknown) => handleStripeWebhook({ db, stripe: deps.stripe }, [giftStripeEvents(deps)], JSON.stringify(body), 'fake');
  const buy = async (priceId: string) => {
    const { giftId } = await startGift(deps, null, { priceId });
    const [sessionId, session] = [...stripe.sessions.entries()].find(([, s]) => s.ref === giftId)!;
    await webhook(stripe.completedEvent(sessionId));
    const gift = (await db.collection('gifts').doc(giftId).get()).data()!;
    return { giftId, code: gift.code as string, paymentIntentId: session.paymentIntentId };
  };
  const lots = async () => lotsFromDocument((await db.collection('entitlementLedgers').doc(family.uid).get()).data());
  return { db, stripe, deps, webhook, buy, lots, sent, setNow: (d: Date) => (now = d) };
}

describe('undoing gifts', () => {
  it('a full refund of a used plan gift ends its lots, the ones still to come too', async () => {
    const { deps, webhook, buy, lots, stripe, db } = await setup();
    const { code, paymentIntentId, giftId } = await buy('gift-3m-gbp');
    await redeemGift(deps, family, { code });
    expect(remaining(await lots(), 'story_allowance', null, NOW)).toBe(10);
    expect(capacity(await lots(), 'child_slots', NOW)).toBe(2);

    expect(await webhook(stripe.refundedEvent(paymentIntentId))).toMatchObject({ outcome: 'refunded_used' });
    const after = await lots();
    expect(after.filter((l) => l.source === 'gift').every((l) => l.endedAt)).toBe(true);
    expect(remaining(after, 'story_allowance', null, new Date('2027-02-20T00:00:00Z'))).toBe(0);
    expect(capacity(after, 'child_slots', NOW)).toBe(0);
    expect((await db.collection('gifts').doc(giftId).get()).data()).toMatchObject({ status: 'void', voidReason: 'refund', planEndsAt: NOW.toISOString() });
    const planDeps = { db, stripe: deps.stripe, now: () => NOW, baseUrl: 'https://app.test', purchasingOn: async () => true };
    expect((await getPlans(planDeps, family)).giftPlan).toBeNull();
    const history = (await db.collection('entitlementLedgers').doc(family.uid).collection('grants').get()).docs.map((d) => d.data());
    expect(history).toEqual(expect.arrayContaining([expect.objectContaining({ source: 'gift', component: 'story_allowance', quantity: -10, byEmail: 'stripe' })]));
  });

  it('a dispute voids an unused code, which then cannot be used', async () => {
    const { deps, webhook, buy, stripe } = await setup();
    const { code, paymentIntentId } = await buy('gift-bundle-gbp');
    expect(await webhook(stripe.disputeEvent(paymentIntentId))).toMatchObject({ outcome: 'disputed' });
    await expect(redeemGift(deps, family, { code })).rejects.toMatchObject({ code: 'GIFT_VOID' });
  });

  it('voiding a credit gift takes the credit back off the Stripe balance', async () => {
    const { db, stripe, deps, webhook, buy } = await setup();
    const customerId = await customerFor(db, stripe, family.uid, family.email);
    await subscriptions.using(db).create(
      {
        ownerUid: family.uid,
        productId: 'family-plan',
        priceId: 'p',
        productName: 'Family plan',
        status: 'active',
        cancelAtPeriodEnd: false,
        currentPeriodStart: '2026-12-01T00:00:00.000Z',
        currentPeriodEnd: '2027-01-01T00:00:00.000Z',
        mode: 'test',
        addOns: [],
        pendingChange: null,
        endedAt: null,
      },
      { id: 'sub_1' }
    );
    const { code, paymentIntentId, giftId } = await buy('gift-3m-gbp');
    await redeemGift(deps, family, { code });
    expect(await webhook(stripe.refundedEvent(paymentIntentId))).toMatchObject({ outcome: 'refunded_used' });
    expect(stripe.balanceCredits.map((c) => [c.customerId, c.amountMinor])).toEqual([
      [customerId, 2400],
      [customerId, -2400],
    ]);
    expect((await db.collection('gifts').doc(giftId).get()).data()).toMatchObject({ status: 'void', creditTakeBack: 'done' });
  });

  it('an admin voids a used bundle, or gives an unused gift a new code emailed to the buyer', async () => {
    const { db, deps, buy, lots, sent } = await setup();
    const used = await buy('gift-bundle-gbp');
    await redeemGift(deps, family, { code: used.code });
    expect(await adminVoidGift(deps, admin, used.giftId, { reason: 'Bought with a stolen card' })).toMatchObject({
      status: 'void',
      voidReason: 'admin',
      canVoid: false,
      audit: [{ action: 'void', byEmail: 'admin@test.local', reason: 'Bought with a stolen card' }],
    });
    expect(remaining(await lots(), 'storybook_allowance', null, NOW)).toBe(0);
    await expect(adminVoidGift(deps, admin, used.giftId, { reason: 'again' })).rejects.toMatchObject({ code: 'GIFT_NOT_VOIDABLE' });

    const lost = await buy('gift-bundle-gbp');
    sent.length = 0;
    const view = await adminReissueGift(deps, admin, lost.giftId, { reason: 'Buyer lost the email' });
    expect(view.code).not.toBe(lost.code);
    expect(view.canReissue).toBe(true);
    expect((await db.collection('giftCodes').doc(lost.code).get()).exists).toBe(false);
    await expect(redeemGift(deps, family, { code: lost.code })).rejects.toMatchObject({ code: 'GIFT_NOT_FOUND' });
    expect(sent).toMatchObject([{ to: 'buyer@example.test', subject: 'Your new StoryPic gift code' }]);
    expect(sent[0].html).toContain(view.code!);
    expect(await redeemGift(deps, family, { code: view.code! })).toMatchObject({ redeemedAs: 'lots' });
    await expect(adminReissueGift(deps, admin, lost.giftId, { reason: 'x' })).rejects.toMatchObject({ code: 'GIFT_NOT_REISSUABLE' });
  });

  it('shows a paid code past its 24 months as expired', async () => {
    const { db, buy, setNow } = await setup();
    await buy('gift-bundle-gbp');
    expect((await listGifts(db, NOW))[0]).toMatchObject({ expired: false, canReissue: true });
    setNow(new Date('2029-01-01T00:00:00Z'));
    expect((await listGifts(db, new Date('2029-01-01T00:00:00Z')))[0]).toMatchObject({ status: 'paid', expired: true });
  });
});
