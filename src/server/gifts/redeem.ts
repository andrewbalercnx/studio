/**
 * Redeeming a gift code (purchasing phase 4b, "Storypic gifts: design").
 *
 * The family types the code on their Plan page or opens its link (`/gift/{code}`), signed in. The
 * code is used up in one transaction:
 * - a bundle adds its grants as lots that never end, like a top-up;
 * - plan months add the plan's grants as dated lots, written all at once: each monthly grant one lot
 *   per month, everything else (child slots, Style slots, features) one lot for the whole span. They
 *   start today, or when the family's last gift plan ends, so two gifts never overlap. Nothing has to
 *   run each month: the lots go live and expire on their own.
 * - plan months for a family already paying for a plan become a credit on their Stripe balance for
 *   what the buyer paid, which pays their next invoices (G3); their plan and lots stay as they are.
 *
 * Wrong codes are limited to 10 an hour per account (`giftRedeemTries/{uid}`). Behind `purchasing`.
 */
import type { Firestore } from 'firebase-admin/firestore';
import type { GiftRedeemed } from '@storypic/shared-types';
import type { EntitlementLot, Product, ProductGrant } from '@/lib/types';
import { readLedgerIn, writeLedgerIn } from '../entitlements/ledger';
import { lotsFromGrants } from '../entitlements/lots';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError, TooManyRequestsError } from '../errors';
import type { VerifiedUser } from '../http';
import { livePlan } from '../plans/service';
import { familyRemaining, historyIn } from '../purchases/ledger-history';
import { BILLING_ACCOUNTS } from '../stripe/customers';
import { stripeIdMode } from '../stripe/gateway';
import { addMonths, GIFT_CODES, GIFTS, giftSummary, normaliseGiftCode, type GiftDeps, type GiftDoc } from './service';

/** Wrong codes allowed per account per hour. */
export const REDEEM_TRIES_PER_HOUR = 10;
export const GIFT_REDEEM_TRIES = 'giftRedeemTries';
const HOUR_MS = 60 * 60 * 1000;

type RedeemDeps = Pick<GiftDeps, 'db' | 'stripe' | 'now' | 'purchasingOn'>;

/** The wrong tries this account made in the last hour. */
async function recentTries(db: Firestore, uid: string, now: Date): Promise<string[]> {
  const tries = ((await db.collection(GIFT_REDEEM_TRIES).doc(uid).get()).data()?.tries ?? []) as string[];
  const since = new Date(now.getTime() - HOUR_MS).toISOString();
  return tries.filter((t) => t > since);
}

async function countWrongTry(db: Firestore, uid: string, now: Date, recent: string[]): Promise<void> {
  await db.collection(GIFT_REDEEM_TRIES).doc(uid).set({ tries: [...recent, now.toISOString()] });
}

/** A redeem refusal that counts as a wrong try. */
class WrongCode extends Error {
  constructor(readonly refusal: Error) {
    super(refusal.message);
  }
}

/** Lots for N months of a plan from `start`: monthly grants a lot a month, the rest one lot for the span. */
export function giftPlanLots(giftId: string, grants: ProductGrant[], months: number, start: Date): EntitlementLot[] {
  const end = addMonths(start, months);
  const monthly = grants.filter((g) => g.reset === 'per_period');
  const span = grants.filter((g) => g.reset !== 'per_period');
  const lots: EntitlementLot[] = [];
  for (let i = 0; i < months; i++) {
    lots.push(...lotsFromGrants(monthly, { idPrefix: `gift:${giftId}:${i}`, source: 'gift', sourceRef: giftId, childId: null, now: addMonths(start, i), validTo: addMonths(start, i + 1) }));
  }
  lots.push(...lotsFromGrants(span, { idPrefix: `gift:${giftId}:span`, source: 'gift', sourceRef: giftId, childId: null, now: start, validTo: end }));
  return lots;
}

/** When a new plan gift starts: today, or when the family's last gift plan lots end. */
export function giftPlanStart(lots: EntitlementLot[], now: Date): Date {
  const ends = lots.filter((l) => l.source === 'gift' && !l.endedAt && l.validTo && l.validTo.getTime() > now.getTime()).map((l) => l.validTo!.getTime());
  return ends.length ? new Date(Math.max(...ends)) : now;
}

/** Redeem a gift code for the signed-in family. */
export async function redeemGift(deps: RedeemDeps, user: VerifiedUser, input: { code: string }): Promise<GiftRedeemed> {
  if (!(await deps.purchasingOn(user.uid))) throw new ForbiddenError('Gift codes are not open yet', { code: 'PURCHASING_OFF' });
  const gateway = await deps.stripe();
  if (!gateway) throw new ServiceUnavailableError('Card payments are not set up yet', { code: 'STRIPE_NOT_CONFIGURED' });
  const mode = stripeIdMode(gateway);
  const now = deps.now();
  const recent = await recentTries(deps.db, user.uid, now);
  if (recent.length >= REDEEM_TRIES_PER_HOUR) {
    throw new TooManyRequestsError('Too many codes tried. Wait an hour and try again.', { code: 'TOO_MANY_TRIES' });
  }

  try {
    const code = normaliseGiftCode(input.code);
    if (!code) throw new WrongCode(new BadRequestError("That doesn't look like a gift code. It looks like STORY-ABCD-2345.", { code: 'GIFT_CODE_INVALID' }));
    const found = (await deps.db.collection(GIFT_CODES).doc(code).get()).data() as { giftId?: string } | undefined;
    const giftId = found?.giftId;
    if (!giftId) throw new WrongCode(new NotFoundError("We can't find that gift code. Check it and try again.", { code: 'GIFT_NOT_FOUND' }));

    // A paying family turns plan months into credit (G3); the plan is looked up before the transaction.
    const paying = await livePlan(deps.db, user.uid);

    const claimed = await deps.db.runTransaction(async (tx) => {
      const ref = deps.db.collection(GIFTS).doc(giftId);
      const snap = await tx.get(ref);
      const gift = snap.exists ? (snap.data() as GiftDoc) : null;
      if (!gift || gift.mode !== mode) throw new WrongCode(new NotFoundError("We can't find that gift code. Check it and try again.", { code: 'GIFT_NOT_FOUND' }));
      if (gift.status === 'redeemed') {
        const yours = gift.redeemedBy === user.uid;
        throw new WrongCode(new ConflictError(yours ? 'You have already used this gift code.' : 'This gift code has already been used.', { code: 'GIFT_USED' }));
      }
      if (gift.status !== 'paid') throw new WrongCode(new ConflictError('This gift code no longer works. Ask the person who gave it to you.', { code: 'GIFT_VOID' }));
      if (gift.expiresAt && gift.expiresAt <= now.toISOString()) {
        throw new WrongCode(new ConflictError('This gift code has expired.', { code: 'GIFT_EXPIRED' }));
      }

      const creditMinor = gift.amountPaidMinor ?? gift.unitAmountMinor;
      const asCredit = gift.kind === 'plan_months' && paying !== null && creditMinor > 0;
      const redeemed: Partial<GiftDoc> = { status: 'redeemed', redeemedBy: user.uid, redeemedAt: now.toISOString(), redeemedAs: asCredit ? 'credit' : 'lots' };
      if (asCredit) {
        tx.update(ref, redeemed);
        return { gift: { ...gift, ...redeemed } as GiftDoc, creditMinor };
      }

      // Reads first: the plan's grants as they are today (the design copies them at redemption).
      let grants = gift.grants;
      if (gift.kind === 'plan_months' && gift.giftOf) {
        const planSnap = await tx.get(deps.db.collection('products').doc(gift.giftOf));
        if (planSnap.exists) grants = (planSnap.data() as Product).grants;
      }
      const ledger = await readLedgerIn(tx, deps.db, user.uid, now);
      let lots: EntitlementLot[];
      if (gift.kind === 'plan_months') {
        const start = giftPlanStart(ledger.lots, now);
        lots = giftPlanLots(giftId, grants, gift.months ?? 1, start);
        redeemed.planStartsAt = start.toISOString();
        redeemed.planEndsAt = addMonths(start, gift.months ?? 1).toISOString();
      } else {
        lots = lotsFromGrants(grants, { idPrefix: `gift:${giftId}`, source: 'gift', sourceRef: giftId, childId: null, now });
      }
      const before = new Map(lots.map((l) => [l.component, familyRemaining(ledger.lots, l.component, now)]));
      ledger.lots = [...ledger.lots, ...lots];
      const span = redeemed.planStartsAt ? `, ${redeemed.planStartsAt.slice(0, 10)} to ${redeemed.planEndsAt!.slice(0, 10)}` : '';
      for (const component of new Set(lots.map((l) => l.component))) {
        historyIn(tx, deps.db, user.uid, {
          source: 'gift',
          byUid: user.uid,
          byEmail: user.email ?? null,
          childId: null,
          childName: null,
          component,
          mode: 'add',
          quantity: lots.filter((l) => l.component === component).reduce((n, l) => n + l.quantity, 0),
          remainingBefore: before.get(component) ?? 0,
          remainingAfter: familyRemaining(ledger.lots, component, now),
          reason: `Gift: ${giftSummary(gift)}${span}`,
          giftId,
        });
      }
      writeLedgerIn(tx, ledger, now);
      tx.update(ref, redeemed);
      return { gift: { ...gift, ...redeemed } as GiftDoc, creditMinor: null };
    });

    const { gift } = claimed;
    if (claimed.creditMinor === null) {
      return { productName: gift.productName, kind: gift.kind, summary: giftSummary(gift), redeemedAs: 'lots', startsAt: gift.planStartsAt, endsAt: gift.planEndsAt, credit: null };
    }

    // G3: put what the buyer paid on the family's Stripe balance. If Stripe refuses, the code is given back.
    try {
      const account = (await deps.db.collection(BILLING_ACCOUNTS).doc(user.uid).get()).data();
      const customerId = account?.stripe?.[mode]?.customerId;
      if (typeof customerId !== 'string' || !customerId) throw new Error(`no Stripe customer for ${user.uid} in ${mode}`);
      const credit = await gateway.creditBalance({
        customerId,
        amountMinor: claimed.creditMinor,
        currency: gift.currency,
        description: `StoryPic gift: ${giftSummary(gift)}`,
        idempotencyKey: `gift-credit:${giftId}`,
      });
      await deps.db.collection(GIFTS).doc(giftId).update({ creditId: credit.id });
    } catch (error) {
      await deps.db.collection(GIFTS).doc(giftId).update({ status: 'paid', redeemedBy: null, redeemedAt: null, redeemedAs: null });
      throw new ServiceUnavailableError("We couldn't add the gift to your plan just now. Try again in a few minutes.", { code: 'GIFT_CREDIT_FAILED', cause: error });
    }
    return {
      productName: gift.productName,
      kind: gift.kind,
      summary: giftSummary(gift),
      redeemedAs: 'credit',
      startsAt: null,
      endsAt: null,
      credit: { amountMinor: claimed.creditMinor, currency: gift.currency },
    };
  } catch (error) {
    if (error instanceof WrongCode) {
      await countWrongTry(deps.db, user.uid, now, recent);
      throw error.refusal;
    }
    throw error;
  }
}
