/**
 * Gifts (purchasing phase 4, "Storypic gifts: design"): a code anyone can buy, without an account,
 * that gives the family who redeems it some months of a plan or a bundle of stories and books.
 *
 *   /gifts ─▶ startGift: a `pending` gift + a guest Stripe Checkout (no Customer of ours)
 *          ─▶ webhook (`giftStripeEvents`, `./stripe-events.ts`): paid → a code (`giftCodes/{code}` → the gift), valid
 *             24 months (G4), and one email to the buyer with the code (never to the recipient, G2)
 *          ─▶ /gifts/thanks: the code, its link and a printable card, shown to whoever holds the
 *             Checkout Session id
 *
 * Redeeming is `./redeem.ts` (4b); a full refund, a dispute or an admin voids a gift, used or not,
 * and an admin can reissue an unused code (`./undo.ts`, 4c). Everything here is behind the `purchasing` flag.
 */
import { randomInt, randomUUID } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type { GiftAdminView, GiftOffer, GiftOffers, GiftStatus, GiftView } from '@storypic/shared-types';
import { grantsText } from '@/lib/catalog/grants-text';
import type { Price, Product, ProductGrant } from '@/lib/types';
import { ForbiddenError, NotFoundError, ServiceUnavailableError } from '../errors';
import type { VerifiedUser } from '../http';
import { escapeHtml, emailLayout, type EmailMessage } from '../parent-email/mailer';
import { grantView } from '../purchases/ledger-history';
import { stripeIdMode, type StripeGateway } from '../stripe/gateway';


export const GIFTS = 'gifts';
/** `giftCodes/{code}` → `{ giftId }`: one code, one gift, looked up without a query. */
export const GIFT_CODES = 'giftCodes';
/** An unredeemed code lasts this long after payment (G4). */
export const GIFT_CODE_MONTHS = 24;
/** No 0/O, 1/I/L: 31 characters that can't be misread on a printed card. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type GiftDeps = {
  db: Firestore;
  stripe: () => Promise<StripeGateway | null>;
  now: () => Date;
  baseUrl: string;
  /** Whether purchasing is open for this visitor (signed in: their uid; a guest: the global flag). */
  purchasingOn: (uid: string | null) => Promise<boolean>;
  /** The buyer's email, sent after the payment commits. Omitted in tests that don't email. */
  sendEmail?: (message: EmailMessage) => Promise<void>;
};

export type GiftDoc = {
  productId: string;
  priceId: string;
  productName: string;
  kind: 'plan_months' | 'bundle';
  giftOf: string | null;
  planName: string | null;
  months: number | null;
  /** A bundle's grants, or the plan's grants as they were at sale (shown; 4b copies the plan's at redemption). */
  grants: ProductGrant[];
  unitAmountMinor: number;
  currency: string;
  mode: string;
  status: GiftStatus;
  code: string | null;
  buyerUid: string | null;
  buyerEmail: string | null;
  checkoutSessionId: string | null;
  paymentIntentId: string | null;
  amountPaidMinor: number | null;
  createdAt: string;
  paidAt: string | null;
  expiresAt: string | null;
  redeemedBy: string | null;
  redeemedAt: string | null;
  /** `lots` (on the ledger) or `credit` (on a paying family's Stripe balance, G3). */
  redeemedAs: 'lots' | 'credit' | null;
  /** Plan months given as lots: the span they cover. */
  planStartsAt: string | null;
  planEndsAt: string | null;
  /** The Stripe balance transaction of a credit. */
  creditId: string | null;
  voidedAt: string | null;
  /** Why it was voided: a full refund, a dispute, or an admin. */
  voidReason: GiftVoidReason | null;
  /** A voided credit gift: whether the credit was taken back off the family's Stripe balance. */
  creditTakeBack: 'done' | 'failed' | null;
  /** Admin voids and reissues: who, when, why. */
  audit: GiftAuditEntry[];
};

export type GiftVoidReason = 'refund' | 'dispute' | 'admin';
export type GiftAuditEntry = { at: string; byEmail: string | null; action: 'void' | 'reissue'; reason: string };

/** A new code: `STORY-XXXX-XXXX`, 8 characters from 31 (about 850 billion). */
export function newGiftCode(): string {
  const pick = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
  return `STORY-${pick()}-${pick()}`;
}

/** Normalise what someone typed: case, spaces and dashes don't matter. */
export function normaliseGiftCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^STORY/, '');
  if (raw.length !== 8 || [...raw].some((c) => !CODE_ALPHABET.includes(c))) return null;
  return `STORY-${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}

function isGift(product: Product): boolean {
  return product.active && product.set === 'gifts' && product.kind === 'one_time' && product.scope === 'gift';
}

async function load(db: Firestore): Promise<{ products: Product[]; prices: Price[] }> {
  const [productSnap, priceSnap] = await Promise.all([db.collection('products').get(), db.collection('prices').where('active', '==', true).get()]);
  return {
    products: productSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Product),
    prices: priceSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Price),
  };
}

/** What a gift gives: a bundle's grants, or its plan's (null when the plan is gone). */
function giftContents(product: Product, products: Product[]): Pick<GiftDoc, 'kind' | 'giftOf' | 'planName' | 'months' | 'grants'> | null {
  if (!product.giftOf) return { kind: 'bundle', giftOf: null, planName: null, months: null, grants: product.grants };
  const plan = products.find((p) => p.id === product.giftOf && p.set === 'plans' && p.kind === 'subscription');
  if (!plan || !product.months) return null;
  return { kind: 'plan_months', giftOf: plan.id, planName: plan.name, months: product.months, grants: plan.grants };
}

function cheapestPublished(prices: Price[], productId: string, mode: 'test' | 'live'): Price | null {
  return prices.filter((p) => p.productId === productId && p.currency === 'GBP' && !p.interval && p.stripe?.[mode]?.priceId).sort((a, b) => a.amountMinor - b.amountMinor)[0] ?? null;
}

/** The gifts for sale: active, in the Gifts set, with a GBP one-off price published in this mode. */
export async function giftOffers(deps: GiftDeps, user: VerifiedUser | null): Promise<GiftOffers> {
  if (!(await deps.purchasingOn(user?.uid ?? null))) return { enabled: false, offers: [] };
  const gateway = await deps.stripe();
  if (!gateway) return { enabled: false, offers: [] };
  const mode = stripeIdMode(gateway);
  const { products, prices } = await load(deps.db);
  const offers: Array<GiftOffer & { sortOrder: number }> = [];
  for (const product of products.filter(isGift)) {
    const contents = giftContents(product, products);
    const price = cheapestPublished(prices, product.id, mode);
    if (!contents || !price) continue;
    offers.push({
      productId: product.id,
      name: product.name,
      description: product.description ?? '',
      kind: contents.kind,
      months: contents.months,
      planName: contents.planName,
      grants: grantView(contents.grants),
      priceId: price.id,
      amountMinor: price.amountMinor,
      currency: price.currency,
      sortOrder: product.sortOrder ?? 0,
    });
  }
  offers.sort((a, b) => a.sortOrder - b.sortOrder || a.amountMinor - b.amountMinor);
  return { enabled: true, offers: offers.map(({ sortOrder: _sortOrder, ...offer }) => offer) };
}

/** Start a guest Stripe Checkout for one gift; returns the gift id and the URL to send the browser to. */
export async function startGift(deps: GiftDeps, user: VerifiedUser | null, input: { priceId: string }): Promise<{ giftId: string; url: string }> {
  if (!(await deps.purchasingOn(user?.uid ?? null))) throw new ForbiddenError('Gifts are not on sale yet', { code: 'PURCHASING_OFF' });
  const { products, prices } = await load(deps.db);
  const price = prices.find((p) => p.id === input.priceId);
  const product = price ? products.find((p) => p.id === price.productId) : undefined;
  const contents = product && isGift(product) ? giftContents(product, products) : null;
  if (!price || !product || !contents || price.interval) throw new NotFoundError('That gift is not for sale', { code: 'PRICE_NOT_FOUND' });

  const gateway = await deps.stripe();
  if (!gateway) throw new ServiceUnavailableError('Card payments are not set up yet', { code: 'STRIPE_NOT_CONFIGURED' });
  const mode = stripeIdMode(gateway);
  const stripePriceId = price.stripe?.[mode]?.priceId;
  if (!stripePriceId) throw new ServiceUnavailableError("This gift isn't set up for card payment yet", { code: 'PRICE_NOT_PUBLISHED' });

  const giftId = `gf_${randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const doc: GiftDoc = {
    productId: product.id,
    priceId: price.id,
    productName: product.name,
    ...contents,
    unitAmountMinor: price.amountMinor,
    currency: price.currency,
    mode,
    status: 'pending',
    code: null,
    buyerUid: user?.uid ?? null,
    buyerEmail: null,
    checkoutSessionId: null,
    paymentIntentId: null,
    amountPaidMinor: null,
    createdAt: deps.now().toISOString(),
    paidAt: null,
    expiresAt: null,
    redeemedBy: null,
    redeemedAt: null,
    redeemedAs: null,
    planStartsAt: null,
    planEndsAt: null,
    creditId: null,
    voidedAt: null,
    voidReason: null,
    creditTakeBack: null,
    audit: [],
  };
  await deps.db.collection(GIFTS).doc(giftId).set(doc);
  const session = await gateway.createCheckoutSession({
    kind: 'gift',
    ref: giftId,
    stripePriceId,
    quantity: 1,
    customerId: null,
    customerEmail: user?.email ?? null,
    allowPromotionCodes: true,
    successUrl: `${deps.baseUrl}/gifts/thanks?gift=${encodeURIComponent(giftId)}&session={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${deps.baseUrl}/gifts`,
    idempotencyKey: `gift:${giftId}`,
  });
  await deps.db.collection(GIFTS).doc(giftId).update({ checkoutSessionId: session.id });
  return { giftId, url: session.url };
}

function redeemLink(baseUrl: string, code: string): string {
  return `${baseUrl}/gift/${encodeURIComponent(code)}`;
}

function buyerView(deps: Pick<GiftDeps, 'baseUrl'>, id: string, gift: GiftDoc): GiftView {
  const shown = gift.status === 'paid' || gift.status === 'redeemed';
  return {
    id,
    status: gift.status,
    productName: gift.productName,
    kind: gift.kind,
    months: gift.months,
    planName: gift.planName,
    grants: grantView(gift.grants),
    code: shown ? gift.code : null,
    link: shown && gift.code ? redeemLink(deps.baseUrl, gift.code) : null,
    expiresAt: shown ? gift.expiresAt : null,
  };
}

/**
 * The gift for the person who paid for it. Whoever holds the Checkout Session id Stripe returned
 * them with may see the code (the buyer may have no account); anyone else gets 404.
 */
export async function giftForBuyer(deps: Pick<GiftDeps, 'db' | 'baseUrl'>, giftId: string, sessionId: string): Promise<GiftView> {
  const snap = await deps.db.collection(GIFTS).doc(giftId).get();
  const gift = snap.exists ? (snap.data() as GiftDoc) : null;
  if (!gift || !sessionId || gift.checkoutSessionId !== sessionId) throw new NotFoundError('Gift not found', { code: 'GIFT_NOT_FOUND' });
  return buyerView(deps, giftId, gift);
}

/** A gift as Admin → Gifts shows it, with what an admin may do to it now. */
export function giftAdminView(id: string, gift: GiftDoc, now: Date): GiftAdminView {
  const expired = gift.status === 'paid' && !!gift.expiresAt && gift.expiresAt <= now.toISOString();
  return {
    id,
    productName: gift.productName,
    status: gift.status,
    expired,
    code: gift.code,
    buyerEmail: gift.buyerEmail,
    buyerUid: gift.buyerUid,
    amountPaidMinor: gift.amountPaidMinor,
    currency: gift.currency,
    mode: gift.mode,
    createdAt: gift.createdAt,
    paidAt: gift.paidAt,
    expiresAt: gift.expiresAt,
    redeemedBy: gift.redeemedBy,
    redeemedAt: gift.redeemedAt,
    redeemedAs: gift.redeemedAs ?? null,
    voidedAt: gift.voidedAt,
    voidReason: gift.voidReason ?? null,
    creditTakeBack: gift.creditTakeBack ?? null,
    audit: gift.audit ?? [],
    canVoid: gift.status === 'paid' || gift.status === 'redeemed',
    canReissue: gift.status === 'paid',
  };
}

/** Admin → Gifts: every gift that was paid for, newest first (Checkouts never finished are left out). */
export async function listGifts(db: Firestore, now: Date): Promise<GiftAdminView[]> {
  const snap = await db.collection(GIFTS).get();
  return snap.docs
    .filter((d) => (d.data() as GiftDoc).status !== 'pending')
    .map((d) => giftAdminView(d.id, d.data() as GiftDoc, now))
    .sort((a, b) => (b.paidAt ?? b.createdAt ?? '').localeCompare(a.paidAt ?? a.createdAt ?? ''));
}

/**
 * The plan a family has been given and is still running (or is still to start): the redeemed plan
 * gift that ends last. Gift plans follow one another (a second starts when the first ends), so its
 * end is the gift plan's last day.
 */
export async function giftPlanOf(db: Firestore, ownerUid: string, now: Date): Promise<{ name: string; until: string } | null> {
  const snap = await db.collection(GIFTS).where('redeemedBy', '==', ownerUid).get();
  const latest = snap.docs
    .map((d) => d.data() as GiftDoc)
    .filter((g) => g.status === 'redeemed' && g.redeemedAs === 'lots' && g.kind === 'plan_months' && g.planEndsAt && g.planEndsAt > now.toISOString())
    .sort((a, b) => b.planEndsAt!.localeCompare(a.planEndsAt!))[0];
  return latest ? { name: latest.planName ?? latest.productName, until: latest.planEndsAt! } : null;
}

/** What a gift gives, in words, for the email and the card. */
export function giftSummary(gift: Pick<GiftDoc, 'kind' | 'months' | 'planName' | 'grants'>): string {
  if (gift.kind === 'plan_months') return `${gift.months} month${gift.months === 1 ? '' : 's'} of ${gift.planName ?? 'a StoryPic plan'}`;
  return grantsText(grantView(gift.grants));
}

export function giftEmail(baseUrl: string, to: string, gift: GiftDoc, reissued = false): EmailMessage {
  const code = gift.code!;
  const link = redeemLink(baseUrl, code);
  const opening = reissued
    ? `<p>Your StoryPic gift (<strong>${escapeHtml(giftSummary(gift))}</strong>) has a new code. The old one no longer works.</p>`
    : `<p>Thank you for buying a StoryPic gift: <strong>${escapeHtml(giftSummary(gift))}</strong>.</p>`;
  const body = `${opening}
<p>Pass this code on to the family it's for:</p>
<p style="font-size:24px;font-weight:bold;letter-spacing:2px">${escapeHtml(code)}</p>
<p>They can open <a href="${link}">${escapeHtml(link)}</a>, or type the code on their Plan page. It works until ${escapeHtml(gift.expiresAt!.slice(0, 10))}.</p>
<p>You can forward this email, or print the card on the page you saw after paying.</p>`;
  return { to, subject: reissued ? 'Your new StoryPic gift code' : 'Your StoryPic gift code', html: emailLayout('Your StoryPic gift', body, baseUrl) };
}
