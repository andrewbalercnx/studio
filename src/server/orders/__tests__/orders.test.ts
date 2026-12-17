import { beforeEach, describe, expect, it, vi } from 'vitest';

const enforcePersonaScope = vi.fn();
vi.mock('@/lib/persona.server', () => ({
  enforcePersonaScope: (...args: unknown[]) => enforcePersonaScope(...args),
}));

import SampleLayouts from '@/data/print-layouts.json';
import type { PrintLayout } from '@/lib/types';
import { Timestamp } from 'firebase-admin/firestore';
import { createBook, setBookLayout } from '../../books/service';
import { createBench, seed, user, type Bench } from '../../books/__tests__/helpers';
import type { ConfigDefinition } from '../../config/config-service';
import { books, jobs, printOrders } from '../../data/repositories';
import type { OrderStatus } from '../../data/schemas/order';
import { canTransition, isForwardFulfilment, mixamStatusToOrder, transition } from '../lifecycle';
import {
  adminCancelOrder,
  applyMixamStatus,
  approveOrder,
  cancelOrder,
  checkout,
  createOrder,
  getOrder,
  getOrderSettings,
  listAdminOrders,
  listOrders,
  markOrderPaid,
  orderStripeEvents,
  payWithCredits,
  refreshFromMixam,
  retrySubmit,
  updateOrderSettings,
  type OrderDeps,
} from '../service';
import { FakeStripeGateway, type StripeEvent } from '../../stripe/gateway';
import { publishProductToStripe } from '../../stripe/publish';
import { handleStripeWebhook } from '../../stripe/webhook';
import { ledgerWith } from '../../testing/free-plan';

const p1 = { ...user('p1'), email: 'p1@test.local' };
const p2 = user('p2');
const admin = user('admin');
const address = { name: 'Ann Parent', line1: '1 High Street', city: 'London', postalCode: 'SW1A 1AA' };

let bench: Bench;
let stripe: FakeStripeGateway;
let deps: OrderDeps;
let sendEmail: ReturnType<typeof vi.fn>;
let ordersSettings: { requireAdminApproval: boolean; notifyEmails: string[] };

beforeEach(async () => {
  enforcePersonaScope.mockReset();
  enforcePersonaScope.mockResolvedValue({ ok: true, persona: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  bench = createBench();
  await seed(bench.db);
  const { id: _id, ...layout } = (SampleLayouts as { printLayouts: PrintLayout[] }).printLayouts[0];
  await bench.db.collection('printLayouts').doc('spread').set({ ...layout, printProductId: 'hardcover', pageConstraints: { maxPages: 48, pageMultiple: 4 } });
  await bench.db.collection('printProducts').doc('hardcover').set({
    name: 'Hardcover',
    spine: true,
    mixamSpec: {
      product: 'books',
      subProduct: 'hardcover_poth',
      cover: { type: 'COVER', pages: 4, material: { type: 'silk', weight: 150, units: 'GSM', color: 'WHITE' }, chromaticity: { front: 'CMYK', back: 'CMYK' } },
      interior: { type: 'CONTENT', material: { type: 'silk', weight: 170, units: 'GSM', color: 'WHITE' }, chromaticity: { front: 'CMYK', back: 'CMYK' } },
      binding: { type: 'case', edge: 'LEFT_RIGHT' },
      format: { minPageCount: 24, maxPageCount: 48, pageCountIncrement: 4, allowedTrimSizes: [], orientation: 'PORTRAIT', bleedRequired: 3.175 },
      files: { separateCoverAndInterior: true, colorSpace: 'CMYK', minDPI: 300, maxFileSize: 100000000 },
    },
  });
  await bench.db.collection('products').doc('book-hardcover').set({ active: true, printProductId: 'hardcover', name: 'Hardcover book' });
  await bench.db.collection('prices').doc('gbp').set({ active: true, productId: 'book-hardcover', currency: 'GBP', amountMinor: 2499 });
  stripe = new FakeStripeGateway();
  await publishProductToStripe({ db: bench.db, stripe: async () => stripe, now: () => new Date('2026-11-05T09:00:00Z') }, 'book-hardcover', 'admin@test');
  sendEmail = vi.fn(async () => undefined);
  ordersSettings = { requireAdminApproval: true, notifyEmails: ['ops@storypic.test'] };
  deps = {
    db: bench.db,
    runner: bench.runner,
    stripe: async () => stripe,
    mixam: async () => bench.mixam,
    sendEmail: sendEmail as unknown as OrderDeps['sendEmail'],
    config: {
      get: (async (definition: ConfigDefinition) =>
        definition.path === 'systemConfig/orders' ? ordersSettings : definition.defaults) as OrderDeps['config']['get'],
    },
    now: () => new Date('2026-11-05T10:00:00Z'),
    baseUrl: 'https://app.test',
  };
});

/** A finished Book; with a template, its print pictures are prepared too (fixtures, TEST_MODE). */
async function readyBook(layoutId: string | null = 'spread'): Promise<string> {
  const { bookId } = await createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'water' });
  await bench.drain();
  // The parent read it and said "Looks good" (ordering needs it).
  await books.using(bench.db).update(bookId, { checkedAt: Timestamp.fromMillis(0), checkedBy: 'p1' });
  if (layoutId) {
    bench.testMode.on = true;
    await setBookLayout(bench.services, p1, bookId, layoutId);
    await bench.drain();
    bench.testMode.on = false;
  }
  return bookId;
}

async function payableOrder(quantity = 1, key = 'order-key-1') {
  const bookId = await readyBook();
  const created = await createOrder(deps, p1, { bookId, layoutId: 'spread', quantity, shippingAddress: address, idempotencyKey: key });
  await bench.drain(); // the render
  return { bookId, orderId: created.id };
}

async function payByCard(orderId: string): Promise<StripeEvent> {
  await checkout(deps, p1, orderId);
  const session = [...stripe.sessions.entries()].find(([, s]) => s.ref === orderId)![0];
  const event = stripe.completedEvent(session);
  await handleStripeEvent(deps, JSON.stringify(event), 'fake');
  return event;
}

/** The webhook route with only the order handler. */
function handleStripeEvent(d: OrderDeps, rawBody: string, signature: string | null) {
  return handleStripeWebhook({ db: d.db, stripe: d.stripe }, [orderStripeEvents(d)], rawBody, signature);
}

async function status(orderId: string): Promise<OrderStatus> {
  return (await printOrders.using(bench.db).require(orderId)).status;
}

async function credits(): Promise<number> {
  const ledger = await bench.db.collection('entitlementLedgers').doc('p1').get();
  const lots = (ledger.data()?.lots ?? []) as Array<{ component: string; quantity: number; spent: number }>;
  return lots.filter((lot) => lot.component === 'print_credit').reduce((n, lot) => n + lot.quantity - lot.spent, 0);
}

describe('order lifecycle rules', () => {
  it('allows only the planned moves and records each in the history', () => {
    expect(canTransition('awaiting_payment', 'paid')).toBe(true);
    expect(canTransition('awaiting_payment', 'submitting')).toBe(false);
    expect(canTransition('delivered', 'cancelled')).toBe(false);
    expect(canTransition('cancelled', 'refunded')).toBe(true);
    const moved = transition({ status: 'paid', statusHistory: [] }, 'awaiting_approval', 'system', new Date('2026-11-05T00:00:00Z'));
    expect(moved.statusHistory).toEqual([{ status: 'awaiting_approval', at: '2026-11-05T00:00:00.000Z', by: 'system', note: null }]);
    expect(() => transition({ status: 'shipped', statusHistory: [] }, 'cancelled', 'x', new Date())).toThrow(/cannot become/);
  });

  it('maps Mixam statuses and only moves forward', () => {
    expect(mixamStatusToOrder('INPRODUCTION')).toBe('in_production');
    expect(mixamStatusToOrder('DISPATCHED')).toBe('shipped');
    expect(mixamStatusToOrder('ONHOLD')).toBeNull();
    expect(isForwardFulfilment('submitted', 'shipped')).toBe(true);
    expect(isForwardFulfilment('shipped', 'in_production')).toBe(false);
  });
});

describe('creating an order', () => {
  it('prices the order, renders it, and waits for payment once the files exist', async () => {
    const bookId = await readyBook();
    const created = await createOrder(deps, p1, { bookId, layoutId: 'spread', quantity: 2, shippingAddress: address, idempotencyKey: 'order-key-1' });
    expect(created).toMatchObject({ status: 'rendering', quantity: 2, unitAmountMinor: 2499, amountMinor: 4998, currency: 'GBP', contactEmail: 'p1@test.local' });
    expect(created.actions).toEqual({ canPay: false, canPayWithCredits: false, canCancel: true });
    await bench.drain();
    const view = await getOrder(deps, p1, created.id);
    expect(view.status).toBe('awaiting_payment');
    expect(view.creditsAvailable).toBe(0);
    expect(view.actions).toEqual({ canPay: true, canPayWithCredits: false, canCancel: true });
    expect(view.render?.status).toBe('ready');
    expect(view.timeline.map((t) => t.status)).toEqual(['rendering', 'awaiting_payment']);
    // Same key → same order.
    const again = await createOrder(deps, p1, { bookId, layoutId: 'spread', quantity: 2, shippingAddress: address, idempotencyKey: 'order-key-1' });
    expect(again.id).toBe(created.id);
    expect(await listOrders(deps, p1)).toHaveLength(1);
    await expect(getOrder(deps, p2, created.id)).rejects.toThrow();
  });

  it('refuses a book the parent has not checked', async () => {
    const bookId = await readyBook();
    await books.using(bench.db).update(bookId, { checkedAt: null, checkedBy: null });
    await expect(createOrder(deps, p1, { bookId, layoutId: 'spread', quantity: 1, shippingAddress: address, idempotencyKey: 'order-key-9' })).rejects.toMatchObject({
      status: 409,
      code: 'BOOK_NOT_CHECKED',
    });
  });

  it('refuses a bad address, a template without a price, and too many copies', async () => {
    const bookId = await readyBook();
    await expect(
      createOrder(deps, p1, { bookId, layoutId: 'spread', quantity: 1, shippingAddress: { ...address, postalCode: 'NOPE' }, idempotencyKey: 'order-key-2' })
    ).rejects.toMatchObject({ code: 'INVALID_ADDRESS' });
    const prepared = (await books.using(bench.db).require(bookId)).print!;
    await books.using(bench.db).update(bookId, { layoutId: 'square', print: { ...prepared, layoutId: 'square' } });
    await expect(createOrder(deps, p1, { bookId, layoutId: 'square', quantity: 1, shippingAddress: address, idempotencyKey: 'order-key-3' })).rejects.toMatchObject({
      code: 'NO_PRICE',
    });
    await books.using(bench.db).update(bookId, { layoutId: 'spread', print: prepared });
    await expect(createOrder(deps, p1, { bookId, layoutId: 'spread', quantity: 11, shippingAddress: address, idempotencyKey: 'order-key-4' })).rejects.toMatchObject({
      code: 'INVALID_QUANTITY',
    });
  });

  it("orders only in the Book's own template", async () => {
    const screenBook = await readyBook(null);
    await expect(createOrder(deps, p1, { bookId: screenBook, layoutId: 'spread', quantity: 1, shippingAddress: address, idempotencyKey: 'order-key-5' })).rejects.toMatchObject({
      status: 409,
      code: 'LAYOUT_NOT_SET',
    });
    const spreadBook = await readyBook();
    await expect(createOrder(deps, p1, { bookId: spreadBook, layoutId: 'square', quantity: 1, shippingAddress: address, idempotencyKey: 'order-key-6' })).rejects.toMatchObject({
      status: 409,
      code: 'LAYOUT_MISMATCH',
    });
    // The template is chosen but its print pictures are not ready.
    const prepared = (await books.using(bench.db).require(spreadBook)).print!;
    await books.using(bench.db).update(spreadBook, { print: { ...prepared, status: 'preparing' } });
    await expect(createOrder(deps, p1, { bookId: spreadBook, layoutId: 'spread', quantity: 1, shippingAddress: address, idempotencyKey: 'order-key-7' })).rejects.toMatchObject({
      status: 409,
      code: 'PRINT_NOT_READY',
    });
  });
});

describe("a book in a family's own Style that is paused (personal styles, objective 4)", () => {
  async function useFamilyStyle(bookId: string, status: string) {
    await bench.db.collection('personalStyles').doc('ps_paused').set({ ownerUid: 'p1', name: 'Crayons', status, images: [] });
    await books.using(bench.db).update(bookId, { styleId: 'ps_paused' });
  }

  it('refuses print preparation, new orders and payment while suspended; a deleted Style still prints', async () => {
    const { bookId, orderId } = await payableOrder();
    await useFamilyStyle(bookId, 'suspended');
    const suspended = { status: 409, code: 'STYLE_SUSPENDED' };
    await expect(createOrder(deps, p1, { bookId, layoutId: 'spread', quantity: 1, shippingAddress: address, idempotencyKey: 'order-key-2' })).rejects.toMatchObject(suspended);
    await expect(checkout(deps, p1, orderId)).rejects.toMatchObject(suspended);
    await expect(payWithCredits(deps, p1, orderId)).rejects.toMatchObject(suspended);
    await books.using(bench.db).update(bookId, { status: 'ready' });
    await expect(setBookLayout(bench.services, p1, bookId, 'spread')).rejects.toMatchObject(suspended);

    // Deleted by the family: the Book's own pictures still print.
    await useFamilyStyle(bookId, 'deleted');
    await expect(checkout(deps, p1, orderId)).resolves.toMatchObject({ url: expect.any(String) });
  });
});

describe('paying by card (Stripe)', () => {
  it('waits for approval when the switch is on, applies each event once, then submits on approval', async () => {
    const { orderId } = await payableOrder();
    const { url } = await checkout(deps, p1, orderId);
    expect(url).toMatch(/^https:\/\/checkout\.stripe\.test\//);
    const session = [...stripe.sessions.values()][0];
    expect(session).toMatchObject({ kind: 'order', ref: orderId, customerId: expect.stringMatching(/^cus_/), allowPromotionCodes: true, stripePriceId: stripe.prices.get('sp_gbp')!.id, quantity: 1, successUrl: `https://app.test/orders/${orderId}?paid=1` });

    const event = stripe.completedEvent([...stripe.sessions.keys()][0]);
    expect(await handleStripeEvent(deps, JSON.stringify(event), 'fake')).toMatchObject({ outcome: 'paid' });
    expect(await status(orderId)).toBe('awaiting_approval');
    expect(sendEmail.mock.calls.map(([m]) => m.to)).toEqual(['p1@test.local', 'ops@storypic.test']);

    // The same event again changes nothing.
    expect(await handleStripeEvent(deps, JSON.stringify(event), 'fake')).toMatchObject({ outcome: 'duplicate' });
    const order = await printOrders.using(bench.db).require(orderId);
    expect(order.statusHistory.map((s) => s.status)).toEqual(['rendering', 'awaiting_payment', 'paid', 'awaiting_approval']);
    expect(order.payment).toMatchObject({ method: 'stripe', paymentIntentId: expect.stringMatching(/^pi_fake_/) });

    // Nothing goes to Mixam until an admin approves.
    await bench.drain();
    expect(bench.mixam.submitted).toHaveLength(0);
    expect((await listAdminOrders(deps, { status: 'awaiting_approval' }))[0]).toMatchObject({ id: orderId, nextAction: 'approve' });
    await approveOrder(deps, admin, orderId);
    await bench.drain();
    expect(await status(orderId)).toBe('submitted');
    expect(bench.mixam.submitted).toHaveLength(1);
    expect(bench.mixam.submitted[0].metadata.externalOrderId).toBe(orderId);
  });

  it('submits straight away when approval is off', async () => {
    ordersSettings.requireAdminApproval = false;
    const { orderId } = await payableOrder();
    await payByCard(orderId);
    expect(await status(orderId)).toBe('paid');
    await bench.drain();
    expect(await status(orderId)).toBe('submitted');
  });

  it('rejects a bad signature and answers 503 without Stripe', async () => {
    await expect(handleStripeEvent(deps, '{}', 'wrong')).rejects.toMatchObject({ code: 'INVALID_SIGNATURE' });
    await expect(handleStripeEvent({ ...deps, stripe: async () => null }, '{}', 'fake')).rejects.toMatchObject({ code: 'STRIPE_NOT_CONFIGURED' });
    const { orderId } = await payableOrder();
    await expect(checkout({ ...deps, stripe: async () => null }, p1, orderId)).rejects.toMatchObject({ code: 'STRIPE_NOT_CONFIGURED' });
    // A price that isn't published in this mode can't be paid by card.
    await bench.db.collection('prices').doc('gbp').update({ stripe: { live: { priceId: 'price_live' } } });
    await expect(checkout(deps, p1, orderId)).rejects.toMatchObject({ code: 'PRICE_NOT_PUBLISHED' });
  });

  it('refunds a card order the parent cancels, and records the refund from the webhook', async () => {
    const { orderId, bookId } = await payableOrder();
    expect((await books.using(bench.db).require(bookId)).status).toBe('locked');
    await payByCard(orderId);
    const view = await cancelOrder(deps, p1, orderId);
    expect(view.status).toBe('cancelled');
    // No other order stands on the Book, so the parent can change it again.
    expect((await books.using(bench.db).require(bookId)).status).toBe('ready');
    expect(stripe.refunds).toHaveLength(1);
    const intent = stripe.refunds[0].paymentIntentId;
    sendEmail.mockClear();
    await handleStripeEvent(deps, JSON.stringify(stripe.refundedEvent(intent)), 'fake');
    expect(await status(orderId)).toBe('refunded');
    // The parent cancelled it themselves: the refund is no news.
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('emails the parent when a paid order is refunded from Stripe', async () => {
    ordersSettings.requireAdminApproval = true;
    const { orderId } = await payableOrder();
    await payByCard(orderId);
    const intent = (await printOrders.using(bench.db).require(orderId)).payment.paymentIntentId!;
    sendEmail.mockClear();
    await handleStripeEvent(deps, JSON.stringify(stripe.refundedEvent(intent)), 'fake');
    expect(await status(orderId)).toBe('refunded');
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'p1@test.local', subject: 'Your StoryPic book order was refunded' }));
  });
});

describe('paying with print credits', () => {
  it('spends one credit per copy in the paying transaction and returns them on cancel', async () => {
    const { orderId } = await payableOrder(2);
    await expect(payWithCredits(deps, p1, orderId)).rejects.toMatchObject({ code: 'ENTITLEMENT_LIMIT' });
    expect(await status(orderId)).toBe('awaiting_payment');

    await bench.db.collection('entitlementLedgers').doc('p1').set(ledgerWith('print_credit', 3, 0, 'admin'), { merge: true });
    expect(await getOrder(deps, p1, orderId)).toMatchObject({ creditsAvailable: 3, actions: { canPayWithCredits: true } });
    const paid = await payWithCredits(deps, p1, orderId);
    expect(paid.status).toBe('awaiting_approval');
    expect(await credits()).toBe(1);
    expect((await printOrders.using(bench.db).require(orderId)).payment).toMatchObject({ method: 'credit', credits: { quantity: 2, lots: [{ lotId: 'admin:test:print_credit', units: 2 }], returned: false } });

    await cancelOrder(deps, p1, orderId);
    expect(await credits()).toBe(3);
    expect(stripe.refunds).toHaveLength(0);
    // Cancelling twice gives nothing back twice.
    await cancelOrder(deps, p1, orderId);
    expect(await credits()).toBe(3);
  });
});

describe('submitting to Mixam', () => {
  beforeEach(() => {
    ordersSettings.requireAdminApproval = false;
  });

  it('never submits twice when the answer is lost: the retry finds the order at Mixam', async () => {
    const { orderId } = await payableOrder();
    bench.mixam.failNext = 'lost-response';
    await payByCard(orderId);
    await bench.drain();
    expect(bench.mixam.submitted).toHaveLength(1);
    const order = await printOrders.using(bench.db).require(orderId);
    expect(order).toMatchObject({ status: 'submitted', mixam: { orderId: 'mx_1', jobNumber: '1001' } });
  });

  it('stops when a lost answer cannot be checked, until an admin forces a retry', async () => {
    const { orderId } = await payableOrder();
    bench.mixam.failNext = 'lost-response';
    bench.mixam.supportsLookup = false;
    await payByCard(orderId);
    await bench.drain();
    expect(bench.mixam.submitted).toHaveLength(1);
    const stuck = await printOrders.using(bench.db).require(orderId);
    expect(stuck.status).toBe('submitting');
    expect(stuck.mixam.lastError).toMatch(/could not be found/);
    const submitJobs = await jobs.using(bench.db).where({ kind: 'order.submit' });
    expect(submitJobs[0]).toMatchObject({ status: 'failed', error: { code: 'SUBMIT_UNCERTAIN' } });
    expect((await listAdminOrders(deps))[0].nextAction).toBe('retry');

    await retrySubmit(deps, admin, orderId, true);
    await bench.drain();
    expect(await status(orderId)).toBe('submitted');
  });

  it('records a Mixam refusal without retrying, and resubmits on an admin retry', async () => {
    const { orderId } = await payableOrder();
    bench.mixam.failNext = 'rejected';
    await payByCard(orderId);
    await bench.drain();
    const refused = await printOrders.using(bench.db).require(orderId);
    expect(refused).toMatchObject({ status: 'submitting', mixam: { requestStartedAt: null, lastError: expect.stringContaining('400') } });
    expect(bench.mixam.submitted).toHaveLength(0);
    await retrySubmit(deps, admin, orderId, false);
    await bench.drain();
    expect(await status(orderId)).toBe('submitted');
    await expect(retrySubmit(deps, admin, orderId, false)).rejects.toMatchObject({ code: 'ALREADY_SUBMITTED' });
  });

  it('moves forward only on Mixam updates and emails on shipping', async () => {
    const { orderId } = await payableOrder();
    await payByCard(orderId);
    await bench.drain();
    sendEmail.mockClear();
    expect(await applyMixamStatus(deps, orderId, { mixamOrderId: 'mx_1', status: 'INPRODUCTION' })).toEqual({ outcome: 'in_production' });
    expect(await applyMixamStatus(deps, orderId, { mixamOrderId: 'mx_other', status: 'DISPATCHED' })).toEqual({ outcome: 'mixam_id_mismatch' });
    bench.mixam.statuses.set('mx_1', 'DISPATCHED');
    await refreshFromMixam(deps, orderId);
    expect(await status(orderId)).toBe('shipped');
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'p1@test.local', subject: expect.stringMatching(/on its way/) }));
    expect(await applyMixamStatus(deps, orderId, { mixamOrderId: 'mx_1', status: 'INPRODUCTION' })).toEqual({ outcome: 'not_forward' });
    expect(await applyMixamStatus(deps, orderId, { mixamOrderId: 'mx_1', status: 'ONHOLD' })).toEqual({ outcome: 'status_recorded' });
    expect(await status(orderId)).toBe('shipped');
    await expect(cancelOrder(deps, p1, orderId)).rejects.toMatchObject({ code: 'ORDER_NOT_CANCELLABLE' });
  });
});

describe('order settings', () => {
  it('reads the approval switch and the Stripe mode, and saves changes', async () => {
    const store: Record<string, unknown> = {};
    const configured: OrderDeps = {
      ...deps,
      config: { get: (async () => ({ requireAdminApproval: true, notifyEmails: [], ...store })) as OrderDeps['config']['get'] },
    };
    expect(await getOrderSettings(configured)).toEqual({ requireAdminApproval: true, notifyEmails: [], stripeMode: 'fake' });
    await updateOrderSettings(configured, { requireAdminApproval: false, notifyEmails: ['ops@storypic.test'] });
    const saved = await bench.db.doc('systemConfig/orders').get();
    expect(saved.data()).toEqual({ requireAdminApproval: false, notifyEmails: ['ops@storypic.test'] });
    expect(await getOrderSettings({ ...deps, stripe: async () => null })).toMatchObject({ stripeMode: null });
  });
});

describe('admin actions', () => {
  it('marks an order paid only with a note, and cancels a submitted order at Mixam first', async () => {
    ordersSettings.requireAdminApproval = false;
    const { orderId } = await payableOrder();
    await expect(markOrderPaid(deps, admin, orderId, ' ')).rejects.toMatchObject({ code: 'NOTE_REQUIRED' });
    const paid = await markOrderPaid(deps, admin, orderId, 'Bank transfer 123');
    expect(paid.paymentDetail).toMatchObject({ method: 'admin', markedPaidBy: 'admin', note: 'Bank transfer 123' });
    await bench.drain();
    expect(await status(orderId)).toBe('submitted');
    sendEmail.mockClear();
    const cancelled = await adminCancelOrder(deps, admin, orderId, 'Customer called');
    expect(cancelled.status).toBe('cancelled');
    expect(bench.mixam.cancelled).toEqual(['mx_1']);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ to: 'p1@test.local', subject: 'Your StoryPic book order was cancelled' });
    expect(sendEmail.mock.calls[0][0].html).toContain('We will be in touch about your payment.');
  });
});
