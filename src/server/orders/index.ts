/**
 * Print orders and payment (slice 5.5b).
 * See docs/architecture/target/slices/5.5-print-orders.md.
 */
import { getDb } from '../data/db';
import { getJobRunner } from '../jobs';
import type { SubmitJobDeps } from './jobs';
import type { OrderDeps } from './service';
import { getStripe } from '../stripe';

export * from './service';
export { registerOrderJobs, SUBMIT_JOB_KIND, submitSpec } from './jobs';

async function mixam() {
  const { createMixamGateway } = await import('./mixam');
  return createMixamGateway();
}

export async function getOrderDeps(): Promise<OrderDeps> {
  const [{ configService }, { sendEmail }, { appBaseUrl }] = await Promise.all([
    import('../config/config-service'),
    import('@/lib/email/send-email'),
    import('../auth-email/password-reset'),
  ]);
  return {
    db: await getDb(),
    runner: getJobRunner(),
    stripe: getStripe,
    mixam,
    sendEmail: (message) => sendEmail(message),
    config: configService,
    now: () => new Date(),
    baseUrl: appBaseUrl(),
  };
}

export async function defaultSubmitJobDeps(): Promise<SubmitJobDeps> {
  return { mixam, now: () => new Date() };
}
