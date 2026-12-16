/**
 * One Stripe Customer per family and Stripe mode, kept in
 * `billingAccounts/{ownerUid}.stripe.{test|live}.customerId` (server only), so
 * every Checkout (print orders, top-ups, later plans) and the Customer Portal
 * see the same customer and its history.
 */
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { stripeIdMode, type StripeGateway } from './gateway';

export const BILLING_ACCOUNTS = 'billingAccounts';

export async function customerFor(db: Firestore, gateway: StripeGateway, ownerUid: string, email: string | null): Promise<string> {
  const mode = stripeIdMode(gateway);
  const ref = db.collection(BILLING_ACCOUNTS).doc(ownerUid);
  const existing = (await ref.get()).data()?.stripe?.[mode]?.customerId;
  if (typeof existing === 'string' && existing) return existing;
  // The idempotency key makes two first purchases at once share one customer.
  const customer = await gateway.createCustomer({ ownerUid, email, idempotencyKey: `customer:${ownerUid}:${mode}` });
  await ref.set({ ownerUid, stripe: { [mode]: { customerId: customer.id } }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return customer.id;
}
