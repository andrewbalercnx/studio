import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth-error';
import { toUserSafeMessage } from '@/lib/ai-error-map';
import { isAppError } from '../errors';

/**
 * The error shape the speech and voice routes answer, kept from before they moved onto the harness:
 * `{ ok: false, errorMessage, code?, details? }` with the error's status.
 */
export function speechError(e: unknown, where: string): NextResponse {
  if (e instanceof AuthError) return NextResponse.json({ ok: false, errorMessage: e.message }, { status: e.status });
  if (isAppError(e)) {
    return NextResponse.json({ ok: false, errorMessage: e.message, code: e.code, details: e.details ?? null }, { status: e.status });
  }
  console.error(`${where} Error:`, e);
  // User-safe copy only — the raw provider error stays in the log above.
  return NextResponse.json({ ok: false, errorMessage: toUserSafeMessage(e) }, { status: 500 });
}
