/**
 * Closing an account: the parent's request and keep (`closure.ts`), the deletion (`erase.ts`) and
 * the daily run that deletes accounts whose 30 days are over (`runClosures`). Production wiring
 * here; the modules take their outside calls as deps so tests run on the emulator alone.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { getDb } from '../data/db';
import { subscriptions } from '../data/repositories';
import { isLiveStatus } from '../data/schemas/subscription';
import { livePlan } from '../plans/service';
import { getStripe } from '../stripe';
import { defaultParentMailer } from '../parent-email/mailer';
import type { VerifiedUser } from '../http/auth';
import type { ClosureDeps } from './closure';
import { eraseFamily, type ErasureDeps, type ErasureResult } from './erase';

export * from './closure';
export * from './erase';

/** The system acting in the personal Styles audit when a closed account is deleted. */
const SYSTEM_ACTOR: VerifiedUser = { uid: 'system:account-closure', email: null, claims: {} as VerifiedUser['claims'] };

export async function getClosureDeps(): Promise<ClosureDeps> {
  const db = await getDb();
  return {
    db,
    mailer: await defaultParentMailer(),
    renewingPlanOf: async (uid) => {
      const plan = await livePlan(db, uid);
      return plan && !plan.cancelAtPeriodEnd ? plan.id : null;
    },
    setPlanStops: async (subscriptionId, stops) => {
      const stripe = await getStripe();
      if (stripe) await stripe.setCancelAtPeriodEnd(subscriptionId, stops);
    },
    now: () => new Date(),
  };
}

export async function getErasureDeps(): Promise<ErasureDeps> {
  const db = await getDb();
  const [{ getAuth }, { getStoryBucket }, { getModerationDeps, purgeFamilyPersonalStyles }] = await Promise.all([
    import('firebase-admin/auth'),
    import('@/firebase/admin/storage'),
    import('../personal-styles'),
  ]);
  return {
    db,
    deletePrefix: async (prefix) => {
      await (await getStoryBucket()).deleteFiles({ prefix, force: true });
    },
    deleteAuthUser: async (uid) => {
      try {
        await getAuth().deleteUser(uid);
      } catch (e) {
        if ((e as { code?: string }).code !== 'auth/user-not-found') throw e;
      }
    },
    deleteVoice: async (voiceId) => {
      const apiKey = process.env.ELEVENLABS_API_KEY;
      if (!apiKey) throw new Error('ELEVENLABS_API_KEY is not set: cannot delete a cloned voice');
      const response = await fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voiceId)}`, { method: 'DELETE', headers: { 'xi-api-key': apiKey } });
      if (!response.ok && response.status !== 404) throw new Error(`ElevenLabs refused to delete voice ${voiceId}: ${response.status}`);
    },
    cancelPlans: async (uid) => {
      const live = (await subscriptions.using(db).listByOwner(uid)).filter((s) => !s.endedAt && isLiveStatus(s.status));
      if (live.length === 0) return;
      const stripe = await getStripe();
      if (!stripe) throw new Error('Stripe is not configured: cannot end the plan of a closed account');
      for (const plan of live) await stripe.cancelSubscriptionNow(plan.id);
    },
    purgeStyles: async (uid) => {
      await purgeFamilyPersonalStyles(await getModerationDeps(), SYSTEM_ACTOR, uid, 'Account closed');
    },
    now: () => new Date(),
  };
}

/** The families whose 30 days are over. */
export async function dueClosures(db: Firestore, now: Date): Promise<string[]> {
  const snap = await db.collection('users').where('closure.deleteAfter', '<=', now.toISOString()).get();
  return snap.docs.map((d) => d.id);
}

export type ClosureRun = { due: number; erased: ErasureResult[]; failed: Array<{ uid: string; error: string }> };

/** Delete every account whose 30 days are over. One failure does not stop the others; it is tried again the next day. */
export async function runClosures(deps: ErasureDeps): Promise<ClosureRun> {
  const due = await dueClosures(deps.db, deps.now());
  const erased: ErasureResult[] = [];
  const failed: ClosureRun['failed'] = [];
  for (const uid of due) {
    try {
      erased.push(await eraseFamily(deps, uid));
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      console.error(`[account-closure] could not delete ${uid}:`, error);
      failed.push({ uid, error });
    }
  }
  return { due: due.length, erased, failed };
}
