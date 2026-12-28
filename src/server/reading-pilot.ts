import { getFeatureFlag } from '@/lib/feature-flags.server';
import { isTestMode } from '@/lib/test-mode';

/** Only the locally emulated demo family can exercise the flow without the live account. */
export async function readingPilot(uid: string): Promise<boolean> {
  if (!uid) return false;
  if (isTestMode() && process.env.GCLOUD_PROJECT === 'demo-storypic-e2e' &&
      process.env.FIRESTORE_EMULATOR_HOST?.startsWith('127.0.0.1:') &&
      process.env.FIREBASE_AUTH_EMULATOR_HOST?.startsWith('127.0.0.1:')) return true;
  return getFeatureFlag('storypic_phase0', { uid });
}
