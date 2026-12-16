import { NextResponse } from 'next/server';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import type { DocumentReference } from 'firebase-admin/firestore';
import { initFirebaseAdminApp } from '@/firebase/admin/app';
import { readBearerToken } from '@/server/http/auth';
import { auth } from 'firebase-admin';
import { scryptSync, timingSafeEqual } from 'crypto';
import {
  LOCKOUT_MS,
  MAX_FAILED_ATTEMPTS,
  applyFailedAttempt,
  lockoutRemainingMs,
} from '@/lib/pin-lockout';

const KEY_LENGTH = 64;

function lockedResponse(remainingMs: number) {
  const minutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  return NextResponse.json(
    {
      ok: false,
      code: 'PIN_LOCKED',
      message: `Too many incorrect attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
      retryAfterMs: remainingMs,
    },
    { status: 429 },
  );
}

/**
 * Atomically record a failed attempt; returns the lock duration when this
 * failure tripped (or found) a lock, else null. Transactional so concurrent
 * guesses cannot bypass the counter. Decisions live in src/lib/pin-lockout.ts
 * (pure, unit-tested); this is just the Firestore plumbing.
 */
async function recordFailedAttempt(userRef: DocumentReference): Promise<number | null> {
  const firestore = getFirestore();
  return firestore.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    const transition = applyFailedAttempt(snap.data(), Date.now());
    if (transition.update) {
      tx.update(userRef, {
        pinFailedAttempts: transition.update.pinFailedAttempts,
        ...(transition.update.pinLockedUntilMs !== undefined
          ? { pinLockedUntil: Timestamp.fromMillis(transition.update.pinLockedUntilMs) }
          : {}),
      });
    }
    return transition.lockedForMs;
  });
}

type UnauthorizedReason = 'MISSING_TOKEN' | 'INVALID_TOKEN' | 'PROFILE_NOT_FOUND';

function respondUnauthorized(reason: UnauthorizedReason) {
  return NextResponse.json({ ok: false, code: reason, message: 'Please sign in again.' }, { status: 401 });
}

/** The caller's uid from the `Authorization: Bearer` ID token (header only: tokens in URLs or bodies end up in logs). */
async function resolveUserId(request: Request): Promise<{ uid: string } | { error: UnauthorizedReason }> {
  const token = readBearerToken(request);
  if (!token) return { error: 'MISSING_TOKEN' };
  try {
    const decoded = await auth().verifyIdToken(token);
    return { uid: decoded.uid };
  } catch (error: any) {
    console.warn('[verify-pin] ID token verification failed', error?.code ?? error?.message);
    return { error: 'INVALID_TOKEN' };
  }
}

function derivePinHash(pin: string, salt: string) {
  return scryptSync(pin, salt, KEY_LENGTH);
}

export async function POST(request: Request) {
  try {
    await initFirebaseAdminApp();
    let body: any = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const { pin } = body;
    // dryRun: validation-only introspection path for the regression suite —
    // reports the lockout configuration and current state WITHOUT comparing a
    // PIN or recording an attempt (non-destructive by design).
    const isDryRun = body?.dryRun === true;
    if (!isDryRun && (typeof pin !== 'string' || pin.length !== 4 || !/^\d{4}$/.test(pin))) {
      return NextResponse.json({ ok: false, code: 'INVALID_PIN_FORMAT', message: 'Invalid PIN format. Must be 4 digits.' }, { status: 400 });
    }

    const resolved = await resolveUserId(request);
    if ('error' in resolved) {
      return respondUnauthorized(resolved.error);
    }
    const userId = resolved.uid;

    const firestore = getFirestore();
    const userRef = firestore.collection('users').doc(userId);
    const userSnap = await userRef.get();

    if (!userSnap.exists) {
      return respondUnauthorized('PROFILE_NOT_FOUND');
    }

    const userData = userSnap.data() || {};

    if (isDryRun) {
      const remainingDry = lockoutRemainingMs(userData, Date.now());
      return NextResponse.json({
        ok: true,
        dryRun: true,
        lockout: { maxAttempts: MAX_FAILED_ATTEMPTS, lockoutMs: LOCKOUT_MS },
        locked: remainingDry > 0,
        retryAfterMs: remainingDry > 0 ? remainingDry : undefined,
        failedAttempts: typeof userData.pinFailedAttempts === 'number' ? userData.pinFailedAttempts : 0,
      });
    }

    // Lockout gate BEFORE any comparison: a locked account reveals nothing
    // about whether the supplied PIN was right.
    const remainingLockMs = lockoutRemainingMs(userData, Date.now());
    if (remainingLockMs > 0) {
      return lockedResponse(remainingLockMs);
    }

    const pinHash: string | undefined = userData.pinHash;
    const pinSalt: string | undefined = userData.pinSalt;

    if (!pinHash || !pinSalt) {
      return NextResponse.json({ ok: false, code: 'PIN_NOT_SET', message: 'No PIN configured for this account.' }, { status: 400 });
    }

    const computedHash = derivePinHash(pin, pinSalt);
    const storedHashBuffer = Buffer.from(pinHash, 'hex');

    // Length mismatch (corrupt stored hash) and a wrong PIN take the same
    // failure path: both count toward the lockout and return the same
    // user-facing code, so neither leaks which case occurred. The comparison
    // itself is timing-safe (scrypt output is fixed-length; see also
    // src/lib/internal-secret.ts for the shared-secret variant).
    const isMatch =
      storedHashBuffer.length === computedHash.length &&
      timingSafeEqual(computedHash, storedHashBuffer);
    if (!isMatch) {
      const lockedForMs = await recordFailedAttempt(userRef);
      if (lockedForMs !== null) {
        return lockedResponse(lockedForMs);
      }
      return NextResponse.json({ ok: false, code: 'INCORRECT_PIN', message: 'Incorrect PIN. Please try again.' }, { status: 401 });
    }

    // Success: reset the failure counter / any expired lock marker.
    if (userData.pinFailedAttempts || userData.pinLockedUntil) {
      await userRef.update({
        pinFailedAttempts: 0,
        pinLockedUntil: FieldValue.delete(),
      });
    }

    return NextResponse.json({ ok: true, message: 'PIN verified.' });
  } catch (error) {
    // The detail stays in the server log; the browser gets a code and a plain message only.
    console.error('[verify-pin] unhandled error', error);
    return NextResponse.json(
      { ok: false, code: 'INTERNAL', message: 'Could not check the PIN. Please try again.' },
      { status: 500 },
    );
  }
}
