import { describe, expect, it } from 'vitest';
import type { Price } from '@/lib/types';
import { FakeFirestore } from '../../testing/fake-firestore';
import { FakeStripeGateway, stripeIdMode } from '../gateway';
import { publishedPriceRefusal, publishProductToStripe, type PublishDeps } from '../publish';

const NOW = new Date('2026-12-15T19:00:00Z');

async function setup() {
  const db = new FakeFirestore(() => NOW.getTime()).asFirestore();
  const stripe = new FakeStripeGateway();
  const deps: PublishDeps = { db, stripe: async () => stripe, now: () => NOW };
  await db.collection('products').doc('topup-10').set({ name: '10 AI credits', description: '', kind: 'one_time', set: 'top_ups', scope: 'family', grants: [], active: true });
  await db.collection('prices').doc('p1').set({ productId: 'topup-10', currency: 'GBP', amountMinor: 299, interval: null, active: true });
  return { db, stripe, deps };
}

describe('Publish to Stripe', () => {
  it('makes the Stripe Product and Prices and saves their ids under the mode', async () => {
    const { db, stripe, deps } = await setup();
    const result = await publishProductToStripe(deps, 'topup-10', 'admin@test');

    expect(result.mode).toBe('test');
    expect(stripe.products.get('sp_topup-10')).toMatchObject({ name: '10 AI credits', active: true, metadata: { storypicProductId: 'topup-10' } });
    const price = stripe.prices.get('sp_p1')!;
    expect(price).toMatchObject({ unitAmountMinor: 299, currency: 'GBP', interval: null, active: true });
    expect((await db.collection('prices').doc('p1').get()).data()?.stripe).toEqual({ test: { priceId: price.id } });
    expect((await db.collection('products').doc('topup-10').get()).data()?.stripe).toEqual({
      test: { productId: 'sp_topup-10', publishedAt: NOW.toISOString(), publishedBy: 'admin@test' },
    });
  });

  it('publishing again finds the same Stripe Price and passes on a switch-off', async () => {
    const { db, stripe, deps } = await setup();
    const first = await publishProductToStripe(deps, 'topup-10', 'admin@test');
    await db.collection('prices').doc('p1').update({ active: false });
    const second = await publishProductToStripe(deps, 'topup-10', 'admin@test');

    expect(second.prices[0].stripePriceId).toBe(first.prices[0].stripePriceId);
    expect(stripe.prices.size).toBe(1);
    expect(stripe.prices.get('sp_p1')!.active).toBe(false);
  });

  it('refuses when Stripe already has the price at another amount', async () => {
    const { db, deps } = await setup();
    await publishProductToStripe(deps, 'topup-10', 'admin@test');
    // Written behind the admin route's back, which would refuse this edit.
    await db.collection('prices').doc('p1').update({ amountMinor: 399 });
    await expect(publishProductToStripe(deps, 'topup-10', 'admin@test')).rejects.toThrow(/can't change once published/);
  });

  it('refuses the free plan, a subscription price without an interval, and a missing key', async () => {
    const { db, deps } = await setup();
    await db.collection('products').doc('free').set({ name: 'Free', kind: 'free', grants: [], active: true });
    await expect(publishProductToStripe(deps, 'free', 'a')).rejects.toMatchObject({ code: 'FREE_PLAN' });

    await db.collection('products').doc('plan').set({ name: 'Plan', kind: 'subscription', interval: 'month', grants: [], active: true });
    await db.collection('prices').doc('p2').set({ productId: 'plan', currency: 'GBP', amountMinor: 499, interval: null, active: true });
    await expect(publishProductToStripe(deps, 'plan', 'a')).rejects.toMatchObject({ code: 'PRICE_INTERVAL' });

    await expect(publishProductToStripe({ ...deps, stripe: async () => null }, 'topup-10', 'a')).rejects.toMatchObject({ code: 'STRIPE_NOT_CONFIGURED' });
    await expect(publishProductToStripe(deps, 'nope', 'a')).rejects.toMatchObject({ code: 'PRODUCT_NOT_FOUND' });
  });

  it('publishes a subscription price as recurring', async () => {
    const { db, stripe, deps } = await setup();
    await db.collection('products').doc('plan').set({ name: 'Plan', kind: 'subscription', interval: 'month', grants: [], active: true });
    await db.collection('prices').doc('p2').set({ productId: 'plan', currency: 'GBP', amountMinor: 499, interval: 'month', active: true });
    await publishProductToStripe(deps, 'plan', 'a');
    expect(stripe.prices.get('sp_p2')).toMatchObject({ interval: 'month', unitAmountMinor: 499 });
  });
});

describe('editing a published price', () => {
  const before: Price = { id: 'p1', productId: 'x', currency: 'GBP', amountMinor: 299, interval: null, active: true, stripe: { test: { priceId: 'price_1' } } };

  it('lets only active change', () => {
    expect(publishedPriceRefusal(before, { ...before, active: false })).toBeNull();
    expect(publishedPriceRefusal(before, { ...before, amountMinor: 399 })).toMatch(/amountMinor can't change/);
    expect(publishedPriceRefusal({ ...before, stripe: undefined }, { ...before, amountMinor: 399 })).toBeNull();
  });
});

describe('which ids a gateway uses', () => {
  it('uses live ids only for a live key', () => {
    expect(stripeIdMode({ mode: 'live' })).toBe('live');
    expect(stripeIdMode({ mode: 'test' })).toBe('test');
    expect(stripeIdMode({ mode: 'fake' })).toBe('test');
  });
});
