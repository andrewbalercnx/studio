
import { NextResponse } from 'next/server';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { initFirebaseAdminApp } from '@/firebase/admin/app';
import { readBearerToken } from '@/server/http/auth';
import { auth } from 'firebase-admin';
import { randomBytes, scryptSync } from 'crypto';

type UnauthorizedReason = 'MISSING_TOKEN' | 'INVALID_TOKEN';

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
    console.warn('[set-pin] ID token verification failed', error?.code ?? error?.message);
    return { error: 'INVALID_TOKEN' };
  }
}

const SALT_BYTE_LENGTH = 16;
const KEY_LENGTH = 64;

function derivePinHash(pin: string, salt: string): string {
  return scryptSync(pin, salt, KEY_LENGTH).toString('hex');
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
    if (typeof pin !== 'string' || pin.length !== 4 || !/^\d{4}$/.test(pin)) {
      return NextResponse.json({ ok: false, code: 'INVALID_PIN_FORMAT', message: 'Invalid PIN format. Must be 4 digits.' }, { status: 400 });
    }

    const resolved = await resolveUserId(request);
    if ('error' in resolved) {
      return respondUnauthorized(resolved.error);
    }
    const userId = resolved.uid;

    const firestore = getFirestore();
    const userRef = firestore.collection('users').doc(userId);

    const salt = randomBytes(SALT_BYTE_LENGTH).toString('hex');
    const pinHash = derivePinHash(pin, salt);

    // Using `set` with `merge: true` is safer as it won't overwrite the whole doc
    await userRef.set({
      pinHash,
      pinSalt: salt,
      pinUpdatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    return NextResponse.json({ ok: true, message: 'PIN set successfully' });

  } catch (error) {
    // The detail stays in the server log; the browser gets a code and a plain message only.
    console.error('[set-pin] unhandled error', error);
    return NextResponse.json(
      { ok: false, code: 'INTERNAL', message: 'Could not save the PIN. Please try again.' },
      { status: 500 },
    );
  }
}
