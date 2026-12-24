/**
 * Closing a family's account (Andrew's decision 6, 2026-12-24): the parent asks, the account is
 * kept for 30 days with one email saying so, and the parent can keep it by signing in. After that
 * the daily run (`run.ts`) deletes everything except order and payment records, which are kept with
 * the child data taken out (`erase.ts`).
 *
 * `users/{uid}.closure`: `{ requestedAt, deleteAfter, planToResume }`, server-written. While it is
 * set, a live plan is set to stop at the end of its paid month, and keeping the account lets it
 * renew again.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { FieldValue } from 'firebase-admin/firestore';
import type { AccountClosure } from '@storypic/shared-types';
import { LEGAL } from '@/lib/legal';
import type { VerifiedUser } from '../http/auth';
import { ForbiddenError } from '../errors';
import { signedInRecently } from '../parent-pin/pin';
import { emailParent, type ParentMailer } from '../parent-email/mailer';
import { accountClosingEmail } from '../parent-email/templates';

export const CLOSURE_GRACE_DAYS = LEGAL.closureGraceDays;
const DAY_MS = 24 * 60 * 60_000;

/** What closing needs beyond Firestore: the family's live plan and Stripe. */
export type ClosureDeps = {
  db: Firestore;
  mailer: ParentMailer;
  /** The family's live plan that renews (not already set to stop), or null. */
  renewingPlanOf: (uid: string) => Promise<string | null>;
  setPlanStops: (subscriptionId: string, stops: boolean) => Promise<void>;
  now: () => Date;
};

type StoredClosure = { requestedAt: string; deleteAfter: string; planToResume: string | null };

function readStored(raw: unknown): StoredClosure | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.requestedAt !== 'string' || typeof c.deleteAfter !== 'string') return null;
  return { requestedAt: c.requestedAt, deleteAfter: c.deleteAfter, planToResume: typeof c.planToResume === 'string' ? c.planToResume : null };
}

/** The closure as the parent sees it, from the `users` doc's `closure` field. Pure. */
export function closureView(raw: unknown): AccountClosure | null {
  const stored = readStored(raw);
  return stored ? { requestedAt: stored.requestedAt, deletesOn: stored.deleteAfter } : null;
}

export async function readClosure(db: Firestore, uid: string): Promise<AccountClosure | null> {
  return closureView((await db.collection('users').doc(uid).get()).data()?.closure);
}

/**
 * Start closing the account. Needs a password sign-in in the last five minutes, as changing the PIN
 * without it does: a child holding a signed-in device must not be able to. Asking again while it is
 * closing changes nothing.
 */
export async function closeAccount(deps: ClosureDeps, user: VerifiedUser): Promise<AccountClosure> {
  const now = deps.now();
  if (!signedInRecently(user.claims.auth_time, now.getTime())) {
    throw new ForbiddenError('Sign in again with your password to close your account.', { code: 'REAUTH_REQUIRED' });
  }
  const ref = deps.db.collection('users').doc(user.uid);
  const existing = readStored((await ref.get()).data()?.closure);
  if (existing) return { requestedAt: existing.requestedAt, deletesOn: existing.deleteAfter };

  const plan = await deps.renewingPlanOf(user.uid);
  if (plan) await deps.setPlanStops(plan, true);
  const stored: StoredClosure = {
    requestedAt: now.toISOString(),
    deleteAfter: new Date(now.getTime() + CLOSURE_GRACE_DAYS * DAY_MS).toISOString(),
    planToResume: plan,
  };
  await ref.set({ closure: stored }, { merge: true });
  await emailParent(deps.db, deps.mailer, user.uid, accountClosingEmail(new Date(stored.deleteAfter)));
  return { requestedAt: stored.requestedAt, deletesOn: stored.deleteAfter };
}

/** Keep a closing account: the closure goes, and a plan that closing stopped renews again. */
export async function keepAccount(deps: ClosureDeps, user: VerifiedUser): Promise<void> {
  const ref = deps.db.collection('users').doc(user.uid);
  const existing = readStored((await ref.get()).data()?.closure);
  if (!existing) return;
  if (existing.planToResume) await deps.setPlanStops(existing.planToResume, false);
  await ref.update({ closure: FieldValue.delete() });
}
