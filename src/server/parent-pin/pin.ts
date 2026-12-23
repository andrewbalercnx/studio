/**
 * The parent PIN: how it is stored (scrypt with a random salt on `users/{uid}`) and "Forgot your
 * PIN?". A forgotten PIN is replaced only after the parent signs in again with their password: the
 * ID token's `auth_time` must be within `REAUTH_WINDOW_MS`, so an open session on a shared device
 * (a child holding it) cannot set a new PIN.
 */
import { randomBytes, scryptSync } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { ForbiddenError } from '../errors';
import type { VerifiedUser } from '../http';

const SALT_BYTE_LENGTH = 16;
const KEY_LENGTH = 64;

/** How recent the password check must be for "Forgot your PIN?". */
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

/**
 * "Forgot your PIN?": set a new PIN after a fresh password sign-in, and clear any lockout, so the
 * parent can unlock straight away.
 */
export async function resetPin(db: Firestore, user: VerifiedUser, pin: string, nowMs: number): Promise<void> {
  if (!signedInRecently(user.claims.auth_time, nowMs)) {
    throw new ForbiddenError('Enter your password again to set a new PIN.', { code: 'REAUTH_REQUIRED' });
  }
  await db
    .collection('users')
    .doc(user.uid)
    .set(
      { ...pinFields(pin), pinUpdatedAt: FieldValue.serverTimestamp(), pinFailedAttempts: FieldValue.delete(), pinLockedUntil: FieldValue.delete() },
      { merge: true }
    );
}
