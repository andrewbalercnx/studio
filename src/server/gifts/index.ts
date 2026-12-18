/** Gifts bought through Stripe Checkout (purchasing phase 4). */
import { getDb } from '../data/db';
import { getStripe } from '../stripe';
import { getFeatureFlag } from '@/lib/feature-flags.server';
import type { GiftDeps } from './service';

export * from './service';
export * from './redeem';
export * from './stripe-events';
export * from './undo';

export async function getGiftDeps(): Promise<GiftDeps> {
  const [{ appBaseUrl }, { sendEmail }] = await Promise.all([import('../auth-email/password-reset'), import('@/lib/email/send-email')]);
  return {
    db: await getDb(),
    stripe: getStripe,
    now: () => new Date(),
    baseUrl: appBaseUrl(),
    purchasingOn: (uid) => getFeatureFlag('purchasing', uid ? { uid } : {}),
    sendEmail: (message) => sendEmail(message),
  };
}
