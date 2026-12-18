import { describe, expect, it } from 'vitest';
import type { VerifiedUser } from '../../http';
import { FakeFirestore } from '../../testing/fake-firestore';
import { FakeStripeGateway } from '../../stripe/gateway';
import { publishProductToStripe } from '../../stripe/publish';
import { handleStripeWebhook } from '../../stripe/webhook';
import type { EmailMessage } from '../../parent-email/mailer';
import { giftForBuyer, giftOffers, listGifts, newGiftCode, normaliseGiftCode, startGift, type GiftDeps } from '../service';
import { giftStripeEvents } from '../stripe-events';
import { validateProduct } from '@/lib/catalog/validate';

const NOW = new Date('2026-12-17T19:30:00Z');
const parent = { uid: 'p1', email: 'p1@test.local' } as VerifiedUser;

async function setup(options: { flag?: boolean } = {}) {
  const db = new FakeFirestore(() => NOW.getTime()).asFirestore();
  const stripe = new FakeStripeGateway();
  await db.collection('products').doc('family-plan').set({
    name: 'Family plan',
    kind: 'subscription',
    set: 'plans',
    scope: 'family',
    interval: 'month',
    active: true,
    grants: [{ component: 'story_allowance', quantity: 10, reset: 'per_period' }],
  });
  await db.collection('products').doc('gift-3m').set({
    name: '3 months of stories',
    kind: 'one_time',
    set: 'gifts',
    scope: 'gift',
    active: true,
    sortOrder: 1,
    giftOf: 'family-plan',
    months: 3,
    grants: [],
  });
  await db.collection('products').doc('gift-bundle').set({
    name: 'Story bundle',
    kind: 'one_time',
    set: 'gifts',
    scope: 'gift',
    active: true,
    sortOrder: 2,
    grants: [{ component: 'storybook_allowance', quantity: 5, reset: 'lifetime' }],
  });
  await db.collection('prices').doc('gift-3m-gbp').set({ productId: 'gift-3m', currency: 'GBP', amountMinor: 2400, interval: null, active: true });
  await db.collection('prices').doc('gift-bundle-gbp').set({ productId: 'gift-bundle', currency: 'GBP', amountMinor: 999, interval: null, active: true });
  for (const id of ['gift-3m', 'gift-bundle']) await publishProductToStripe({ db, stripe: async () => stripe, now: () => NOW }, id, 'admin@test');
  const sent: EmailMessage[] = [];
  const deps: GiftDeps = {
    db,
    stripe: async () => stripe,
    now: () => NOW,
    baseUrl: 'https://app.test',
    purchasingOn: async () => options.flag !== false,
    sendEmail: async (message) => void sent.push(message),
  };
  const webhook = (body: unknown) => handleStripeWebhook({ db, stripe: deps.stripe }, [giftStripeEvents(deps)], JSON.stringify(body), 'fake');
  return { db, stripe, deps, webhook, sent };
}

describe('gifts', () => {
  it('codes are 8 characters that cannot be misread, and typing is forgiving', () => {
    const code = newGiftCode();
    expect(code).toMatch(/^STORY-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    expect(normaliseGiftCode(` story ${code.slice(6).toLowerCase()} `)).toBe(code);
    expect(normaliseGiftCode('STORY-0000-1111')).toBeNull(); // 0 and 1 are never used
    expect(normaliseGiftCode('STORY-ABC')).toBeNull();
  });

  it('a gift is plan months of a plan, or a bundle with its own grants', () => {
    const gift = { name: 'g', kind: 'one_time' as const, set: 'gifts' as const, scope: 'gift' as const, active: true };
    expect(validateProduct({ ...gift, giftOf: 'family-plan', months: 3, grants: [] })).toEqual([]);
    expect(validateProduct({ ...gift, grants: [{ component: 'story_allowance', quantity: 2, reset: 'lifetime' }] })).toEqual([]);
    expect(validateProduct({ ...gift, giftOf: 'family-plan', months: 30, grants: [] }).join()).toContain('months must be');
    expect(validateProduct({ ...gift, kind: 'subscription', interval: 'month', giftOf: 'family-plan', months: 3, grants: [] }).join()).toContain('bought once');
    expect(validateProduct({ ...gift, set: 'top_ups', scope: 'family', giftOf: 'family-plan', months: 3, grants: [] }).join()).toContain('only a gift');
  });

  it('offers published gifts to anyone, nothing while the flag is off', async () => {
    const { deps } = await setup();
    const { enabled, offers } = await giftOffers(deps, null);
    expect(enabled).toBe(true);
    expect(offers).toMatchObject([
      { productId: 'gift-3m', kind: 'plan_months', months: 3, planName: 'Family plan', amountMinor: 2400, grants: [{ component: 'story_allowance', quantity: 10 }] },
      { productId: 'gift-bundle', kind: 'bundle', months: null, amountMinor: 999, grants: [{ component: 'storybook_allowance', quantity: 5 }] },
    ]);
    expect(await giftOffers({ ...deps, purchasingOn: async () => false }, null)).toEqual({ enabled: false, offers: [] });
    await expect(startGift({ ...deps, purchasingOn: async () => false }, null, { priceId: 'gift-3m-gbp' })).rejects.toMatchObject({ code: 'PURCHASING_OFF' });
    await expect(startGift(deps, null, { priceId: 'nope' })).rejects.toMatchObject({ code: 'PRICE_NOT_FOUND' });
  });

  it('a guest buys a gift: the code appears once paid, is emailed to the buyer, and shows only to the Checkout', async () => {
    const { db, stripe, deps, webhook, sent } = await setup();
    const { giftId, url } = await startGift(deps, null, { priceId: 'gift-3m-gbp' });
    expect(url).toMatch(/^https:\/\/checkout\.stripe\.test\//);
    const [sessionId, session] = [...stripe.sessions.entries()][0];
    expect(session).toMatchObject({ kind: 'gift', ref: giftId, customerId: null, quantity: 1, allowPromotionCodes: true });
    expect(session.successUrl).toBe(`https://app.test/gifts/thanks?gift=${giftId}&session={CHECKOUT_SESSION_ID}`);
    expect(await giftForBuyer(deps, giftId, sessionId)).toMatchObject({ status: 'pending', code: null });
    await expect(giftForBuyer(deps, giftId, 'cs_someone_else')).rejects.toMatchObject({ code: 'GIFT_NOT_FOUND' });

    const paid = stripe.completedEvent(sessionId);
    expect(await webhook(paid)).toMatchObject({ outcome: 'paid' });
    expect(await webhook(paid)).toMatchObject({ outcome: 'duplicate' });
    const view = await giftForBuyer(deps, giftId, sessionId);
    expect(view).toMatchObject({ status: 'paid', expiresAt: '2028-12-17T19:30:00.000Z' });
    expect(view.code).toMatch(/^STORY-/);
    expect(view.link).toBe(`https://app.test/gift/${encodeURIComponent(view.code!)}`);
    expect((await db.collection('giftCodes').doc(view.code!).get()).data()).toEqual({ giftId });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: 'buyer@example.test', subject: 'Your StoryPic gift code' });
    expect(sent[0].html).toContain(view.code!);
    expect(sent[0].html).toContain('3 months of Family plan');
    expect(await listGifts(db, NOW)).toMatchObject([{ id: giftId, status: 'paid', code: view.code, buyerEmail: 'buyer@example.test', amountPaidMinor: 2400 }]);
  });

  it('a signed-in buyer gets their email filled in; a full refund voids an unredeemed code', async () => {
    const { stripe, deps, webhook } = await setup();
    const { giftId } = await startGift(deps, parent, { priceId: 'gift-bundle-gbp' });
    const [sessionId, session] = [...stripe.sessions.entries()][0];
    expect(session).toMatchObject({ customerId: null, customerEmail: 'p1@test.local' });
    await webhook(stripe.completedEvent(sessionId));
    const refund = { id: 'evt_refund', type: 'charge.refunded', data: { object: { payment_intent: session.paymentIntentId, refunded: true } } };
    expect(await webhook(refund)).toMatchObject({ outcome: 'refunded' });
    expect(await giftForBuyer(deps, giftId, sessionId)).toMatchObject({ status: 'void', code: null });
  });
});
