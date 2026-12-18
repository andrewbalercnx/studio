/**
 * Undoing a gift (purchasing phase 4c, "Storypic gifts: design").
 *
 * A gift is voided by a full refund, a dispute, or an admin. Voiding an unused gift stops its code.
 * Voiding a used one also takes back what it gave: its lots end (what was already made with them
 * stays, as with a refunded top-up), or the credit it put on a paying family's Stripe balance is
 * taken back off it (which their next invoice then charges, if they had spent it).
 *
 * An admin can also reissue an unused gift's code (the buyer lost it, or it leaked): the old code
 * stops working and the new one is emailed to the buyer.
 *
 * Codes expire 24 months after payment (G4): redeeming refuses them, and Admin → Gifts shows them
 * expired. Nothing needs to run for that.
 */
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import type { GiftAdminView } from '@storypic/shared-types';
import type { EntitlementLot } from '@/lib/types';
import { readLedgerIn, writeLedgerIn } from '../entitlements/ledger';
import { isLive, lotRemaining } from '../entitlements/lots';
import { ConflictError, NotFoundError } from '../errors';
import { familyRemaining, historyIn } from '../purchases/ledger-history';
import { BILLING_ACCOUNTS } from '../stripe/customers';
import type { StripeGateway } from '../stripe/gateway';
import { GIFT_CODES, GIFTS, giftAdminView, giftEmail, giftSummary, newGiftCode, type GiftDeps, type GiftDoc, type GiftVoidReason } from './service';

/** Taking a voided credit gift's credit back off the family's Stripe balance, after the transaction. */
export type CreditTakeBack = { giftId: string; customerId: string | null; amountMinor: number; currency: string; description: string };

/**
 * Void a paid or used gift in the caller's transaction (reads first, then writes). A used gift's
 * lots end here; a credit is returned as `takeBack` for `takeBackCredit` to do once this commits.
 */
export async function voidGiftIn(
  tx: Transaction,
  db: Firestore,
  giftId: string,
  gift: GiftDoc,
  now: Date,
  reason: GiftVoidReason,
  by: { uid: string | null; email: string | null }
): Promise<{ patch: Partial<GiftDoc>; takeBack: CreditTakeBack | null }> {
  const patch: Partial<GiftDoc> = { status: 'void', voidedAt: now.toISOString(), voidReason: reason };
  if (gift.status !== 'redeemed' || !gift.redeemedBy) return { patch, takeBack: null };

  const ownerUid = gift.redeemedBy;
  if (gift.redeemedAs === 'credit') {
    const account = (await tx.get(db.collection(BILLING_ACCOUNTS).doc(ownerUid))).data();
    const customerId = account?.stripe?.[gift.mode]?.customerId;
    return {
      patch,
      takeBack: {
        giftId,
        customerId: typeof customerId === 'string' && customerId ? customerId : null,
        amountMinor: gift.amountPaidMinor ?? gift.unitAmountMinor,
        currency: gift.currency,
        description: `StoryPic gift ${reason === 'admin' ? 'voided' : reason === 'dispute' ? 'disputed' : 'refunded'}: ${giftSummary(gift)}`,
      },
    };
  }

  // Lots: end every lot of this gift that hasn't finished, the ones still to start included.
  const ledger = await readLedgerIn(tx, db, ownerUid, now);
  const ending = ledger.lots.filter((lot) => lot.source === 'gift' && lot.sourceRef === giftId && !lot.endedAt && (lot.validTo === null || lot.validTo.getTime() > now.getTime()));
  if (ending.length) {
    const before = new Map(ending.map((lot) => [lot.component, familyRemaining(ledger.lots, lot.component, now)]));
    const ended = new Set(ending.map((lot) => lot.id));
    ledger.lots = ledger.lots.map((lot): EntitlementLot => (ended.has(lot.id) ? { ...lot, endedAt: now } : lot));
    for (const component of new Set(ending.map((lot) => lot.component))) {
      const live = ending.filter((lot) => lot.component === component && isLive(lot, now));
      historyIn(tx, db, ownerUid, {
        source: 'gift',
        byUid: by.uid,
        byEmail: by.email ?? (reason === 'admin' ? null : 'stripe'),
        childId: null,
        childName: null,
        component,
        mode: 'add',
        quantity: -live.reduce((n, lot) => n + lotRemaining(lot), 0),
        remainingBefore: before.get(component) ?? 0,
        remainingAfter: familyRemaining(ledger.lots, component, now),
        reason: `Gift ${reason === 'admin' ? 'voided' : reason === 'dispute' ? 'disputed' : 'refunded'}: ${giftSummary(gift)}`,
        giftId,
      });
    }
    writeLedgerIn(tx, ledger, now);
  }
  // A plan gift that has not finished ends now.
  if (gift.planEndsAt && gift.planEndsAt > now.toISOString()) patch.planEndsAt = now.toISOString();
  return { patch, takeBack: null };
}

/** Take a voided gift's credit back off the family's Stripe balance; records whether it worked. */
export async function takeBackCredit(db: Firestore, gateway: StripeGateway | null, takeBack: CreditTakeBack): Promise<void> {
  let result: 'done' | 'failed' = 'failed';
  try {
    if (!gateway || !takeBack.customerId) throw new Error(`no Stripe customer to take the credit back from (${takeBack.giftId})`);
    // A negative credit is a charge on the balance, paid by the family's next invoice.
    await gateway.creditBalance({
      customerId: takeBack.customerId,
      amountMinor: -takeBack.amountMinor,
      currency: takeBack.currency,
      description: takeBack.description,
      idempotencyKey: `gift-credit-back:${takeBack.giftId}`,
    });
    result = 'done';
  } catch (error) {
    console.error('[gifts] credit not taken back; do it in Stripe', takeBack.giftId, error);
  }
  await db.collection(GIFTS).doc(takeBack.giftId).update({ creditTakeBack: result });
}

type AdminDeps = Pick<GiftDeps, 'db' | 'stripe' | 'now' | 'baseUrl' | 'sendEmail'>;
type Admin = { uid: string; email?: string | null };

function auditEntry(now: Date, admin: Admin, action: 'void' | 'reissue', reason: string) {
  return { at: now.toISOString(), byEmail: admin.email ?? null, action, reason };
}

/** Admin: void a gift (paid or used). Doesn't refund the buyer: that is done in Stripe, which voids it too. */
export async function adminVoidGift(deps: AdminDeps, admin: Admin, giftId: string, input: { reason: string }): Promise<GiftAdminView> {
  const now = deps.now();
  const ref = deps.db.collection(GIFTS).doc(giftId);
  const { gift, takeBack } = await deps.db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new NotFoundError('Gift not found', { code: 'GIFT_NOT_FOUND' });
    const gift = snap.data() as GiftDoc;
    if (gift.status !== 'paid' && gift.status !== 'redeemed') throw new ConflictError(`A ${gift.status} gift can't be voided`, { code: 'GIFT_NOT_VOIDABLE' });
    const { patch, takeBack } = await voidGiftIn(tx, deps.db, giftId, gift, now, 'admin', { uid: admin.uid, email: admin.email ?? null });
    const audit = [...(gift.audit ?? []), auditEntry(now, admin, 'void', input.reason)];
    tx.update(ref, { ...patch, audit });
    return { gift: { ...gift, ...patch, audit } as GiftDoc, takeBack };
  });
  if (takeBack) {
    await takeBackCredit(deps.db, await deps.stripe(), takeBack);
    gift.creditTakeBack = ((await ref.get()).data() as GiftDoc).creditTakeBack;
  }
  return giftAdminView(giftId, gift, now);
}

/** Admin: give an unused gift a new code; the old one stops working. The buyer gets the new code by email. */
export async function adminReissueGift(deps: AdminDeps, admin: Admin, giftId: string, input: { reason: string }): Promise<GiftAdminView> {
  const now = deps.now();
  const ref = deps.db.collection(GIFTS).doc(giftId);
  const gift = await deps.db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new NotFoundError('Gift not found', { code: 'GIFT_NOT_FOUND' });
    const gift = snap.data() as GiftDoc;
    if (gift.status !== 'paid') throw new ConflictError('Only a paid, unused gift can have a new code', { code: 'GIFT_NOT_REISSUABLE' });
    let code = newGiftCode();
    for (let i = 0; i < 5 && (await tx.get(deps.db.collection(GIFT_CODES).doc(code))).exists; i++) code = newGiftCode();
    if (gift.code) tx.delete(deps.db.collection(GIFT_CODES).doc(gift.code));
    tx.set(deps.db.collection(GIFT_CODES).doc(code), { giftId });
    const audit = [...(gift.audit ?? []), auditEntry(now, admin, 'reissue', input.reason)];
    tx.update(ref, { code, audit });
    return { ...gift, code, audit } as GiftDoc;
  });
  if (deps.sendEmail && gift.buyerEmail) {
    await deps.sendEmail(giftEmail(deps.baseUrl, gift.buyerEmail, gift, true)).catch((error) => console.warn('[gifts] new code email not sent', giftId, error));
  }
  return giftAdminView(giftId, gift, now);
}
