import { describe, expect, it } from 'vitest';
import type { VerifiedUser } from '../../http';
import { FakeFirestore } from '../../testing/fake-firestore';
import { FakeStripeGateway } from '../../stripe/gateway';
import { customerFor } from '../../stripe/customers';
import { publishProductToStripe } from '../../stripe/publish';
import { handleStripeWebhook } from '../../stripe/webhook';
import { subscriptions } from '../../data/repositories';
import { changePlan, getPlans, planStripeEvents, startPlan } from '../../plans/service';
import { lotsFromDocument } from '../../entitlements/ledger';
import { isLive, remaining } from '../../entitlements/lots';
import { listGifts, startGift, type GiftDeps } from '../service';
import { giftStripeEvents } from '../stripe-events';
import { REDEEM_TRIES_PER_HOUR, redeemGift } from '../redeem';

const NOW = new Date('2026-12-18T09:00:00Z');
const family = { uid: 'fam1', email: 'fam1@test.local' } as VerifiedUser;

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
  await db.collection('prices').doc('family-plan-gbp').set({ productId: 'family-plan', currency: 'GBP', amountMinor: 800, interval: 'month', active: true });
  for (const id of ['gift-3m', 'gift-bundle', 'family-plan']) await publishProductToStripe({ db, stripe: async () => stripe, now: () => now }, id, 'admin@test');
  const deps: GiftDeps = { db, stripe: async () => stripe, now: () => now, baseUrl: 'https://app.test', purchasingOn: async () => true };
  const webhook = (body: unknown) => handleStripeWebhook({ db, stripe: deps.stripe }, [giftStripeEvents(deps)], JSON.stringify(body), 'fake');
  /** Buy a gift as a guest and pay for it; returns its code. */
  const buy = async (priceId: string) => {
    const { giftId } = await startGift(deps, null, { priceId });
    const sessionId = [...stripe.sessions.entries()].find(([, s]) => s.ref === giftId)![0];
    await webhook(stripe.completedEvent(sessionId));
    const gift = (await db.collection('gifts').doc(giftId).get()).data()!;
    return { giftId, code: gift.code as string };
  };
  const lots = async () => lotsFromDocument((await db.collection('entitlementLedgers').doc(family.uid).get()).data());
  const planDeps = { db, stripe: deps.stripe, now: () => now, baseUrl: 'https://app.test', purchasingOn: async () => true };
  return { db, stripe, deps, buy, lots, planDeps, setNow: (d: Date) => (now = d) };
}

describe('redeeming gifts', () => {
  it('a bundle adds lots that never end, once', async () => {
    const { deps, buy, lots, db } = await setup();
    const { code, giftId } = await buy('gift-bundle-gbp');
    const result = await redeemGift(deps, family, { code: code.toLowerCase().replace(/-/g, ' ') });
    expect(result).toMatchObject({ kind: 'bundle', redeemedAs: 'lots', summary: '5 storybooks', startsAt: null, credit: null });
    const given = (await lots()).filter((l) => l.source === 'gift');
    expect(given).toMatchObject([{ id: `gift:${giftId}:storybook_allowance`, quantity: 5, validTo: null, sourceRef: giftId }]);
    const history = await db.collection('entitlementLedgers').doc(family.uid).collection('grants').get();
    expect(history.docs.map((d) => d.data())).toMatchObject([{ source: 'gift', component: 'storybook_allowance', quantity: 5, giftId }]);
    expect(await listGifts(db, NOW)).toMatchObject([{ status: 'redeemed', redeemedBy: family.uid, redeemedAs: 'lots' }]);

    await expect(redeemGift(deps, family, { code })).rejects.toMatchObject({ code: 'GIFT_USED', message: 'You have already used this gift code.' });
    await expect(redeemGift(deps, { uid: 'other' } as VerifiedUser, { code })).rejects.toMatchObject({ code: 'GIFT_USED' });
  });

  it('plan months give a lot a month and child slots for the whole span; a second gift follows the first', async () => {
    const { deps, buy, lots, planDeps } = await setup();
    const first = await buy('gift-3m-gbp');
    const result = await redeemGift(deps, family, { code: first.code });
    expect(result).toMatchObject({ kind: 'plan_months', summary: '3 months of Family plan', startsAt: NOW.toISOString(), endsAt: '2027-03-18T09:00:00.000Z' });

    const given = (await lots()).filter((l) => l.source === 'gift');
    const stories = given.filter((l) => l.component === 'story_allowance');
    expect(stories.map((l) => [l.validFrom.toISOString(), l.validTo?.toISOString(), l.quantity])).toEqual([
      ['2026-12-18T09:00:00.000Z', '2027-01-18T09:00:00.000Z', 10],
      ['2027-01-18T09:00:00.000Z', '2027-02-18T09:00:00.000Z', 10],
      ['2027-02-18T09:00:00.000Z', '2027-03-18T09:00:00.000Z', 10],
    ]);
    expect(given.filter((l) => l.component === 'child_slots')).toMatchObject([{ quantity: 2, validFrom: NOW, validTo: new Date('2027-03-18T09:00:00Z') }]);
    expect(remaining(given, 'story_allowance', null, NOW)).toBe(10); // only this month's lot is live
    expect(given.filter((l) => isLive(l, new Date('2027-02-20T00:00:00Z'))).map((l) => l.component).sort()).toEqual(['child_slots', 'story_allowance']);

    const second = await buy('gift-3m-gbp');
    expect(await redeemGift(deps, family, { code: second.code })).toMatchObject({ startsAt: '2027-03-18T09:00:00.000Z', endsAt: '2027-06-18T09:00:00.000Z' });

    // The Plan page shows the gift plan.
    expect((await getPlans(planDeps, family)).giftPlan).toEqual({ name: 'Family plan', until: '2027-06-18T09:00:00.000Z' });
  });

  it('a family on a gift plan subscribes now; the paid plan starts, and gives its lots, when the gift ends (#174)', async () => {
    const { deps, buy, lots, planDeps, stripe, db, setNow } = await setup();
    await redeemGift(deps, family, { code: (await buy('gift-3m-gbp')).code });
    const giftEnd = new Date('2027-03-18T09:00:00Z');

    await startPlan(planDeps, family, { priceId: 'family-plan-gbp' });
    const [sessionId, session] = [...stripe.sessions.entries()].find(([, s]) => s.kind === 'subscription')!;
    expect(session.trialEnd).toEqual(giftEnd);
    const planWebhook = (body: unknown) => handleStripeWebhook({ db, stripe: deps.stripe }, [planStripeEvents(planDeps)], JSON.stringify(body), 'fake');
    const { subscriptionId, events } = stripe.completeSubscription(sessionId, NOW);
    for (const event of events) await planWebhook(event);

    // Waiting: no plan lots, the Plan page says when it starts, and it can't be changed yet.
    expect((await lots()).filter((l) => l.source === 'plan')).toEqual([]);
    const waiting = await getPlans(planDeps, family);
    expect(waiting.current).toMatchObject({ status: 'trialing', startsAt: giftEnd.toISOString() });
    expect(waiting.giftPlan).toMatchObject({ until: giftEnd.toISOString() });
    await expect(changePlan(planDeps, family, { priceId: 'family-plan-gbp' })).rejects.toMatchObject({ code: 'PLAN_NOT_STARTED' });

    // The gift ends and the trial with it: the first paid month's lots, from the gift's end.
    setNow(giftEnd);
    await planWebhook(stripe.renewSubscription(subscriptionId, 'active'));
    const planLots = (await lots()).filter((l) => l.source === 'plan' && l.component === 'story_allowance');
    expect(planLots.map((l) => [l.validFrom.toISOString(), l.validTo?.toISOString(), l.quantity])).toEqual([[giftEnd.toISOString(), '2027-04-18T09:00:00.000Z', 10]]);
    expect((await getPlans(planDeps, family)).current).toMatchObject({ status: 'active', startsAt: null });
  });

  it('a gift ending within 48 hours still gets a trial Stripe accepts', async () => {
    const { deps, buy, planDeps, stripe, setNow } = await setup();
    await redeemGift(deps, family, { code: (await buy('gift-3m-gbp')).code });
    const nearEnd = new Date('2027-03-18T00:00:00Z');
    setNow(nearEnd);
    await startPlan(planDeps, family, { priceId: 'family-plan-gbp' });
    const session = [...stripe.sessions.values()].find((s) => s.kind === 'subscription')!;
    expect(session.trialEnd!.getTime()).toBeGreaterThanOrEqual(nearEnd.getTime() + 48 * 60 * 60 * 1000);
  });

  it('a family already paying for a plan gets what the buyer paid as Stripe credit (G3), and no lots', async () => {
    const { db, stripe, deps, buy, lots } = await setup();
    const customerId = await customerFor(db, stripe, family.uid, family.email);
    await subscriptions.using(db).create(
      {
        ownerUid: family.uid,
        productId: 'family-plan',
        priceId: 'family-plan-gbp',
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
    const { code, giftId } = await buy('gift-3m-gbp');
    const result = await redeemGift(deps, family, { code });
    expect(result).toMatchObject({ redeemedAs: 'credit', credit: { amountMinor: 2400, currency: 'GBP' }, startsAt: null });
    expect(stripe.balanceCredits).toMatchObject([{ customerId, amountMinor: 2400, currency: 'GBP', idempotencyKey: `gift-credit:${giftId}` }]);
    expect((await lots()).filter((l) => l.source === 'gift')).toEqual([]);
    expect((await db.collection('gifts').doc(giftId).get()).data()).toMatchObject({ status: 'redeemed', redeemedAs: 'credit', creditId: stripe.balanceCredits[0].id });

    // A bundle still adds lots for a paying family.
    const bundle = await buy('gift-bundle-gbp');
    expect(await redeemGift(deps, family, { code: bundle.code })).toMatchObject({ redeemedAs: 'lots' });
  });

  it('refuses expired and voided codes, and stops after 10 wrong codes an hour', async () => {
    const { deps, buy, db, setNow } = await setup();
    const { code, giftId } = await buy('gift-bundle-gbp');
    setNow(new Date('2029-01-01T00:00:00Z'));
    await expect(redeemGift(deps, family, { code })).rejects.toMatchObject({ code: 'GIFT_EXPIRED' });
    setNow(NOW);
    await db.collection('gifts').doc(giftId).update({ status: 'void' });
    await expect(redeemGift(deps, family, { code })).rejects.toMatchObject({ code: 'GIFT_VOID' });
    await expect(redeemGift(deps, family, { code: 'not a code' })).rejects.toMatchObject({ code: 'GIFT_CODE_INVALID' });
    for (let i = 3; i < REDEEM_TRIES_PER_HOUR; i++) await expect(redeemGift(deps, family, { code: 'STORY-AAAA-AAAA' })).rejects.toMatchObject({ code: 'GIFT_NOT_FOUND' });
    await expect(redeemGift(deps, family, { code: 'STORY-AAAA-AAAA' })).rejects.toMatchObject({ code: 'TOO_MANY_TRIES' });
    setNow(new Date(NOW.getTime() + 61 * 60 * 1000));
    await expect(redeemGift(deps, family, { code: 'STORY-AAAA-AAAA' })).rejects.toMatchObject({ code: 'GIFT_NOT_FOUND' });
  });
});
