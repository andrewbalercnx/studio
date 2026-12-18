/**
 * Stripe events for gifts. A paid Checkout Session (`metadata.kind: 'gift'`) gives the gift its code
 * and emails it to the buyer. A full refund (`charge.refunded`) or a dispute
 * (`charge.dispute.created`) voids the gift, used or not (`./undo.ts`).
 */
import { metadataOf, str, type StripeEventHandler } from '../stripe/webhook';
import { addMonths, GIFT_CODE_MONTHS, GIFT_CODES, GIFTS, giftEmail, newGiftCode, type GiftDeps, type GiftDoc } from './service';
import { takeBackCredit, voidGiftIn } from './undo';

export function giftStripeEvents(deps: Pick<GiftDeps, 'db' | 'stripe' | 'now' | 'baseUrl' | 'sendEmail'>): StripeEventHandler {
  return {
    kind: 'gift',
    async resolve(event) {
      const object = event.data?.object ?? {};
      if (event.type === 'checkout.session.completed') {
        const metadata = metadataOf(object);
        return metadata.kind === 'gift' ? (metadata.giftId ?? null) : null;
      }
      if (event.type === 'charge.refunded' || event.type === 'charge.dispute.created') {
        const intent = str(object.payment_intent);
        if (!intent) return null;
        const match = await deps.db.collection(GIFTS).where('paymentIntentId', '==', intent).limit(1).get();
        return match.empty ? null : match.docs[0].id;
      }
      return null;
    },
    async applyIn(tx, event, giftId) {
      const object = event.data?.object ?? {};
      const ref = deps.db.collection(GIFTS).doc(giftId);
      const snap = await tx.get(ref);
      if (!snap.exists) return { outcome: 'ignored_missing', after: null };
      const gift = snap.data() as GiftDoc;
      const now = deps.now();

      if (event.type === 'checkout.session.completed') {
        if (object.payment_status !== 'paid') return { outcome: 'unpaid', after: null };
        if (gift.status !== 'pending') return { outcome: `ignored_${gift.status}`, after: null };
        // A fresh code; in the unlikely event it is taken, draw again.
        let code = newGiftCode();
        for (let i = 0; i < 5 && (await tx.get(deps.db.collection(GIFT_CODES).doc(code))).exists; i++) code = newGiftCode();
        const details = (object.customer_details ?? {}) as Record<string, unknown>;
        const paid: Partial<GiftDoc> = {
          status: 'paid',
          code,
          buyerEmail: str(details.email) ?? str(object.customer_email),
          paymentIntentId: str(object.payment_intent),
          amountPaidMinor: typeof object.amount_total === 'number' ? object.amount_total : null,
          paidAt: now.toISOString(),
          expiresAt: addMonths(now, GIFT_CODE_MONTHS).toISOString(),
        };
        tx.set(deps.db.collection(GIFT_CODES).doc(code), { giftId });
        tx.update(ref, paid);
        const after = { ...gift, ...paid } as GiftDoc;
        const send = deps.sendEmail;
        return {
          outcome: 'paid',
          after:
            send && after.buyerEmail
              ? async () => {
                  await send(giftEmail(deps.baseUrl, after.buyerEmail!, after)).catch((error) => console.warn('[gifts] buyer email not sent', giftId, error));
                }
              : null,
        };
      }

      // A full refund or a dispute voids the gift, and takes back what a used one gave. A partial
      // refund (a goodwill discount) changes nothing.
      const dispute = event.type === 'charge.dispute.created';
      if (!dispute && object.refunded !== true) return { outcome: 'partial_refund', after: null };
      if (gift.status !== 'paid' && gift.status !== 'redeemed') return { outcome: `ignored_${gift.status}`, after: null };
      const used = gift.status === 'redeemed';
      const { patch, takeBack } = await voidGiftIn(tx, deps.db, giftId, gift, now, dispute ? 'dispute' : 'refund', { uid: null, email: null });
      tx.update(ref, patch);
      return {
        outcome: `${dispute ? 'disputed' : 'refunded'}${used ? '_used' : ''}`,
        after: takeBack ? async () => takeBackCredit(deps.db, await deps.stripe(), takeBack) : null,
      };
    },
  };
}
