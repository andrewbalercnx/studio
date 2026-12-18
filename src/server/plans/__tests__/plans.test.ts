import { describe, expect, it } from 'vitest';
import type { VerifiedUser } from '../../http';
import { FakeFirestore } from '../../testing/fake-firestore';
import { seedFreePlan } from '../../testing/free-plan';
import { FakeStripeGateway, type StripeEvent } from '../../stripe/gateway';
import { publishProductToStripe } from '../../stripe/publish';
import { handleStripeWebhook } from '../../stripe/webhook';
import { orderStripeEvents } from '../../orders/service';
import { purchaseStripeEvents } from '../../purchases/service';
import { billingPortal, changePlan, getPlans, planStripeEvents, setAddOn, startPlan, type PlanDeps } from '../service';

const START = new Date('2026-12-16T09:00:00Z');
const parent = { uid: 'p1', email: 'p1@test.local' } as VerifiedUser;

type Lot = { id: string; component: string; quantity: number; source: string; validTo: unknown; endedAt: unknown };

async function setup(options: { flag?: boolean } = {}) {
  let now = START;
  const db = new FakeFirestore(() => now.getTime()).asFirestore();
  const stripe = new FakeStripeGateway();
  await seedFreePlan(db);
  await db.collection('products').doc('family').set({
    name: 'Family',
    description: 'For busy readers',
    kind: 'subscription',
    interval: 'month',
    set: 'plans',
    scope: 'family',
    active: true,
    sortOrder: 1,
    grants: [
      { component: 'storybook_allowance', quantity: 8, reset: 'per_period' },
      { component: 'child_slots', quantity: 2, reset: 'lifetime' },
    ],
  });
  await db.collection('prices').doc('family-gbp').set({ productId: 'family', currency: 'GBP', amountMinor: 799, interval: 'month', active: true });
  await publishProductToStripe({ db, stripe: async () => stripe, now: () => now }, 'family', 'admin@test');
  await db.collection('products').doc('bigger').set({
    name: 'Bigger',
    kind: 'subscription',
    interval: 'month',
    set: 'plans',
    scope: 'family',
    active: true,
    sortOrder: 2,
    grants: [
      { component: 'storybook_allowance', quantity: 20, reset: 'per_period' },
      { component: 'story_allowance', quantity: 10, reset: 'per_period' },
    ],
  });
  await db.collection('prices').doc('bigger-gbp').set({ productId: 'bigger', currency: 'GBP', amountMinor: 1499, interval: 'month', active: true });
  await publishProductToStripe({ db, stripe: async () => stripe, now: () => now }, 'bigger', 'admin@test');
  await db.collection('products').doc('extra-child').set({
    name: 'Extra child',
    kind: 'subscription',
    interval: 'month',
    set: 'top_ups',
    scope: 'family',
    active: true,
    sortOrder: 5,
    grants: [
      { component: 'child_slots', quantity: 1, reset: 'lifetime' },
      { component: 'storybook_allowance', quantity: 4, reset: 'per_period' },
    ],
  });
  await db.collection('prices').doc('extra-child-gbp').set({ productId: 'extra-child', currency: 'GBP', amountMinor: 299, interval: 'month', active: true });
  await publishProductToStripe({ db, stripe: async () => stripe, now: () => now }, 'extra-child', 'admin@test');
  const deps: PlanDeps = { db, stripe: async () => stripe, now: () => now, baseUrl: 'https://app.test', purchasingOn: async () => options.flag !== false };
  const webhook = (event: StripeEvent) =>
    handleStripeWebhook({ db, stripe: deps.stripe }, [orderStripeEvents({ db } as never), purchaseStripeEvents(deps), planStripeEvents(deps)], JSON.stringify(event), 'fake');
  const setNow = (d: Date) => {
    now = d;
  };
  return { db, stripe, deps, webhook, setNow };
}

async function planLots(db: FirebaseFirestore.Firestore): Promise<Lot[]> {
  const lots = ((await db.collection('entitlementLedgers').doc('p1').get()).data()?.lots ?? []) as Lot[];
  return lots.filter((lot) => lot.source === 'plan');
}

async function subscribe(ctx: Awaited<ReturnType<typeof setup>>) {
  const { url } = await startPlan(ctx.deps, parent, { priceId: 'family-gbp' });
  const sessionId = url.split('/').pop()!;
  const { subscriptionId, events } = ctx.stripe.completeSubscription(sessionId, START);
  const outcomes = [];
  for (const event of events) outcomes.push((await ctx.webhook(event)).outcome);
  return { subscriptionId, outcomes };
}

describe('plans', () => {
  it('offers published monthly plans; nothing while the flag is off', async () => {
    const { deps } = await setup();
    const view = await getPlans(deps, parent);
    expect(view).toMatchObject({ enabled: true, current: null, offers: [{ productId: 'family', priceId: 'family-gbp', amountMinor: 799, interval: 'month' }, { productId: 'bigger', amountMinor: 1499 }] });
    expect(await getPlans({ ...deps, purchasingOn: async () => false }, parent)).toEqual({ enabled: false, current: null, offers: [], addOnOffers: [], giftPlan: null });
    await expect(startPlan({ ...deps, purchasingOn: async () => false }, parent, { priceId: 'family-gbp' })).rejects.toMatchObject({ code: 'PURCHASING_OFF' });
  });

  it('subscribing adds the month and the plan lots once, and shows the plan', async () => {
    const ctx = await setup();
    const { subscriptionId, outcomes } = await subscribe(ctx);
    // Checkout grants the first month; the first invoice finds it there.
    expect(outcomes).toEqual(['granted', 'synced']);
    const lots = await planLots(ctx.db);
    expect(lots.map((l) => [l.component, l.quantity, l.validTo === null])).toEqual([
      ['storybook_allowance', 8, false],
      ['child_slots', 2, true],
    ]);
    const view = await getPlans(ctx.deps, parent);
    expect(view.current).toMatchObject({ subscriptionId, name: 'Family', status: 'active', cancelAtPeriodEnd: false, currentPeriodEnd: '2027-01-16T09:00:00.000Z' });
    await expect(startPlan(ctx.deps, parent, { priceId: 'family-gbp' })).rejects.toMatchObject({ code: 'PLAN_EXISTS' });
  });

  it('a renewal adds the next month (also while a payment is being retried); the once lots are not doubled', async () => {
    const ctx = await setup();
    const { subscriptionId } = await subscribe(ctx);
    ctx.setNow(new Date('2027-01-16T09:00:01Z'));
    expect((await ctx.webhook(ctx.stripe.renewSubscription(subscriptionId, 'past_due'))).outcome).toBe('granted');
    expect((await ctx.webhook(ctx.stripe.invoicePaidEvent(subscriptionId))).outcome).toBe('synced');
    const lots = await planLots(ctx.db);
    expect(lots.filter((l) => l.component === 'storybook_allowance')).toHaveLength(2);
    expect(lots.filter((l) => l.component === 'child_slots')).toHaveLength(1);
    expect((await getPlans(ctx.deps, parent)).current).toMatchObject({ status: 'past_due' });
  });

  it('cancelling at period end keeps the plan; the end of the subscription ends its lots', async () => {
    const ctx = await setup();
    const { subscriptionId } = await subscribe(ctx);
    expect((await ctx.webhook(ctx.stripe.scheduleCancel(subscriptionId))).outcome).toBe('synced');
    expect((await getPlans(ctx.deps, parent)).current).toMatchObject({ cancelAtPeriodEnd: true });
    ctx.setNow(new Date('2027-01-16T09:00:01Z'));
    expect((await ctx.webhook(ctx.stripe.endSubscription(subscriptionId))).outcome).toBe('ended');
    expect((await planLots(ctx.db)).find((l) => l.component === 'child_slots')?.endedAt).toBeTruthy();
    expect((await getPlans(ctx.deps, parent)).current).toBeNull();
    const sub = (await ctx.db.collection('subscriptions').doc(subscriptionId).get()).data();
    expect(sub).toMatchObject({ status: 'canceled', endedAt: '2027-01-16T09:00:01.000Z' });
  });

  it('an upgrade mid-month gives the new amount minus what was used (D19) and ends what the new plan lacks', async () => {
    const ctx = await setup();
    const { subscriptionId } = await subscribe(ctx);
    // The family used 5 of the 8 books this month.
    const ref = ctx.db.collection('entitlementLedgers').doc('p1');
    const stored = (await ref.get()).data()!.lots as Array<Record<string, unknown>>;
    await ref.update({ lots: stored.map((l) => (l.source === 'plan' && l.component === 'storybook_allowance' ? { ...l, spent: 5 } : l)) });

    ctx.setNow(new Date('2026-12-20T09:00:00Z'));
    const view = await changePlan(ctx.deps, parent, { priceId: 'bigger-gbp' });
    expect(view.current).toMatchObject({ productId: 'bigger', pendingChange: null });
    const lots = await planLots(ctx.db);
    const books = lots.find((l) => l.component === 'storybook_allowance') as Lot & { spent: number };
    expect([books.quantity, books.spent]).toEqual([20, 5]); // 15 left this month
    expect(lots.find((l) => l.component === 'story_allowance')?.quantity).toBe(10);
    expect(lots.find((l) => l.component === 'child_slots')?.endedAt).toBeTruthy();
    expect((await getPlans(ctx.deps, parent)).current).toMatchObject({ productId: 'bigger', name: 'Bigger' });
    // The webhook for the same change finds nothing to do.
    expect((await ctx.webhook(ctx.stripe.invoicePaidEvent(subscriptionId, 'subscription_update'))).outcome).toBe('synced');
  });

  it('a downgrade waits for the renewal (D6), can be dropped, and survives an add-on change', async () => {
    const ctx = await setup();
    const { subscriptionId } = await subscribe(ctx);
    await changePlan(ctx.deps, parent, { priceId: 'bigger-gbp' });
    let view = await changePlan(ctx.deps, parent, { priceId: 'family-gbp' });
    expect(view.current).toMatchObject({ productId: 'bigger', pendingChange: { priceId: 'family-gbp', name: 'Family' } });
    // Choosing the current plan drops the waiting change.
    view = await changePlan(ctx.deps, parent, { priceId: 'bigger-gbp' });
    expect(view.current?.pendingChange).toBeNull();
    // Downgrade again, then add an Extra child: the change still waits, and carries the add-on.
    await changePlan(ctx.deps, parent, { priceId: 'family-gbp' });
    view = await setAddOn(ctx.deps, parent, { priceId: 'extra-child-gbp', quantity: 1 });
    expect(view.current).toMatchObject({ productId: 'bigger', pendingChange: { priceId: 'family-gbp' } });
    // At the renewal Stripe applies it: Family plus the Extra child.
    ctx.setNow(new Date('2027-01-16T09:00:01Z'));
    await ctx.webhook(ctx.stripe.renewSubscription(subscriptionId));
    view = await getPlans(ctx.deps, parent);
    expect(view.current).toMatchObject({ productId: 'family', pendingChange: null, addOns: [{ productId: 'extra-child', quantity: 1 }] });
    const month = `:${Math.floor(new Date('2027-01-16T09:00:00Z').getTime() / 1000)}:`;
    const newMonth = (await planLots(ctx.db)).filter((l) => l.id.includes(month));
    expect(newMonth.filter((l) => l.component === 'story_allowance')).toEqual([]); // Bigger's stories are not given for the new month
    expect(newMonth.filter((l) => l.component === 'storybook_allowance').map((l) => l.quantity).sort((a, b) => a - b)).toEqual([4, 8]);
  });

  it('adds Extra child add-ons to the plan: a slot and its allowance each, at once and on renewal', async () => {
    const ctx = await setup();
    await expect(setAddOn(ctx.deps, parent, { priceId: 'extra-child-gbp', quantity: 1 })).rejects.toMatchObject({ code: 'NO_PLAN' });
    const { subscriptionId } = await subscribe(ctx);
    expect((await getPlans(ctx.deps, parent)).addOnOffers).toMatchObject([{ productId: 'extra-child', amountMinor: 299 }]);
    await setAddOn(ctx.deps, parent, { priceId: 'extra-child-gbp', quantity: 1 });
    const view = await setAddOn(ctx.deps, parent, { priceId: 'extra-child-gbp', quantity: 2 });
    expect(view.current?.addOns).toEqual([{ productId: 'extra-child', priceId: 'extra-child-gbp', name: 'Extra child', quantity: 2 }]);
    const slots = (await planLots(ctx.db)).filter((l) => l.component === 'child_slots' && !l.endedAt);
    expect(slots.map((l) => l.quantity).sort()).toEqual([2, 2]); // the plan's 2, and 2 extra
    const books = (await planLots(ctx.db)).filter((l) => l.component === 'storybook_allowance');
    expect(books.map((l) => l.quantity).sort((a, b) => a - b)).toEqual([8, 8]);
    // The webhook for the same change finds nothing to do; the renewal gives both again.
    ctx.setNow(new Date('2027-01-16T09:00:01Z'));
    await ctx.webhook(ctx.stripe.renewSubscription(subscriptionId));
    const renewedStart = `:${(ctx.stripe.subscriptions.get(subscriptionId)!.items as { data: Array<{ current_period_start: number }> }).data[0].current_period_start}:`;
    const renewed = (await planLots(ctx.db)).filter((l) => l.component === 'storybook_allowance' && l.id.includes(renewedStart));
    expect(renewed.map((l) => l.quantity).sort((a, b) => a - b)).toEqual([8, 8]);
    // Taking both off ends the extra slot; the plan's own lots stay.
    const off = await setAddOn(ctx.deps, parent, { priceId: 'extra-child-gbp', quantity: 0 });
    expect(off.current?.addOns).toEqual([]);
    const liveSlots = (await planLots(ctx.db)).filter((l) => l.component === 'child_slots' && !l.endedAt);
    expect(liveSlots.map((l) => l.quantity)).toEqual([2]);
  });

  it('opens the billing portal once the family has a Stripe customer', async () => {
    const ctx = await setup();
    await expect(billingPortal(ctx.deps, parent)).rejects.toMatchObject({ code: 'NO_BILLING_ACCOUNT' });
    await subscribe(ctx);
    expect(await billingPortal(ctx.deps, parent)).toEqual({ url: expect.stringMatching(/^https:\/\/billing\.stripe\.test\//) });
    expect(ctx.stripe.portalSessions[0].returnUrl).toBe('https://app.test/parent/plan');
  });
});
