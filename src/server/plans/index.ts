/** Plans: monthly Stripe subscriptions (purchasing phase 3). */
import { getDb } from '../data/db';
import { getStripe } from '../stripe';
import { getFeatureFlag } from '@/lib/feature-flags.server';
import type { PlanDeps } from './service';

export * from './service';

export async function getPlanDeps(): Promise<PlanDeps> {
  const { appBaseUrl } = await import('../auth-email/password-reset');
  return {
    db: await getDb(),
    stripe: getStripe,
    now: () => new Date(),
    baseUrl: appBaseUrl(),
    purchasingOn: (ownerUid) => getFeatureFlag('purchasing', { uid: ownerUid }),
  };
}
