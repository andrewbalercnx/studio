/**
 * The parent PIN: how it is stored (scrypt with a random salt on `users/{uid}`) and how it is
 * changed (`changePin`). An existing PIN is replaced only with the current PIN or after the parent
 * signs in again with their password (the ID token's `auth_time` within `REAUTH_WINDOW_MS`), so an
 * open session on a shared device (a child holding it) cannot set a new PIN.
 */
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { applyFailedAttempt, lockoutRemainingMs } from '@/lib/pin-lockout';
import { ForbiddenError, TooManyRequestsError } from '../errors';
import type { VerifiedUser } from '../http';

const SALT_BYTE_LENGTH = 16;
const KEY_LENGTH = 64;

/** How recent the password check must be to replace a PIN without the current one. */
export const REAUTH_WINDOW_MS = 5 * 60_000;

export function derivePinHash(pin: string, salt: string): string {
  return scryptSync(pin, salt, KEY_LENGTH).toString('hex');
}

/** The fields that store a new PIN. */
export function pinFields(pin: string): { pinHash: string; pinSalt: string } {
  const salt = randomBytes(SALT_BYTE_LENGTH).toString('hex');
  return { pinHash: derivePinHash(pin, salt), pinSalt: salt };
}

/** True when the token's sign-in (`auth_time`, seconds) is within the window. Pure. */
export function signedInRecently(authTimeSeconds: unknown, nowMs: number, windowMs = REAUTH_WINDOW_MS): boolean {
  if (typeof authTimeSeconds !== 'number' || !Number.isFinite(authTimeSeconds)) return false;
  const age = nowMs - authTimeSeconds * 1000;
  return age >= -60_000 && age <= windowMs;
}

export type ChangePinInput = {
  pin: string;
  /** The PIN being replaced, when the parent knows it. */
  currentPin?: string | null;
};

function matches(pin: string, stored: { pinHash?: unknown; pinSalt?: unknown }): boolean {
  if (typeof stored.pinHash !== 'string' || typeof stored.pinSalt !== 'string') return false;
  const computed = Buffer.from(derivePinHash(pin, stored.pinSalt), 'hex');
  const expected = Buffer.from(stored.pinHash, 'hex');
  return computed.length === expected.length && timingSafeEqual(computed, expected);
}

/**
 * Set the family's PIN. The first PIN needs only a signed-in parent. Replacing one needs proof that a
 * grown-up is asking: the current PIN (a wrong one counts toward the lockout, as at unlock), or a
 * password sign-in in the last five minutes ("Forgot your PIN?" and Settings' "Use my password").
 * A replaced PIN clears any lockout.
 */
export async function changePin(db: Firestore, user: VerifiedUser, input: ChangePinInput, nowMs: number): Promise<void> {
  const ref = db.collection('users').doc(user.uid);
  const failure = await db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data() ?? {};
    const write = () =>
      tx.set(
        ref,
        { ...pinFields(input.pin), pinUpdatedAt: FieldValue.serverTimestamp(), pinFailedAttempts: FieldValue.delete(), pinLockedUntil: FieldValue.delete() },
        { merge: true }
      );
    if (typeof data.pinHash !== 'string') {
      write();
      return null;
    }
    if (input.currentPin) {
      const locked = lockoutRemainingMs(data, nowMs);
      if (locked > 0) return { lockedForMs: locked };
      if (matches(input.currentPin, data)) {
        write();
        return null;
      }
      const transition = applyFailedAttempt(data, nowMs);
      if (transition.update) {
        tx.update(ref, {
          pinFailedAttempts: transition.update.pinFailedAttempts,
          ...(transition.update.pinLockedUntilMs !== undefined ? { pinLockedUntil: Timestamp.fromMillis(transition.update.pinLockedUntilMs) } : {}),
        });
      }
      return transition.lockedForMs !== null ? { lockedForMs: transition.lockedForMs } : { incorrect: true as const };
    }
    if (signedInRecently(user.claims.auth_time, nowMs)) {
      write();
      return null;
    }
    return { needsProof: true as const };
  });
  if (!failure) return;
  if ('lockedForMs' in failure) {
    const minutes = Math.max(1, Math.ceil((failure.lockedForMs ?? 0) / 60_000));
    throw new TooManyRequestsError(`Too many incorrect attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}, or use your password.`, { code: 'PIN_LOCKED' });
  }
  if ('incorrect' in failure) throw new ForbiddenError('That is not your current PIN.', { code: 'INCORRECT_PIN' });
  throw new ForbiddenError('Enter your current PIN, or your password, to set a new one.', { code: 'PIN_PROOF_REQUIRED' });
}
