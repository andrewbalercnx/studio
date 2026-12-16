/** Top-ups bought through Stripe Checkout (purchasing phase 2). */
import { getDb } from '../data/db';
import { getStripe } from '../stripe';
import { getFeatureFlag } from '@/lib/feature-flags.server';
import type { PurchaseDeps } from './service';

export * from './service';

export async function getPurchaseDeps(): Promise<PurchaseDeps> {
  const { appBaseUrl } = await import('../auth-email/password-reset');
  return {
    db: await getDb(),
    stripe: getStripe,
    now: () => new Date(),
    baseUrl: appBaseUrl(),
    purchasingOn: (ownerUid) => getFeatureFlag('purchasing', { uid: ownerUid }),
  };
}
