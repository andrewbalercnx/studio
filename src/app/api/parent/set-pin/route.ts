import { z } from 'zod';
import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { changePin } from '@/server/parent-pin/pin';

const Pin = z.string().regex(/^\d{4}$/, 'The PIN is 4 digits.');
const Body = z.object({ pin: Pin, currentPin: Pin.optional().nullable() });

/**
 * POST /api/parent/set-pin `{ pin, currentPin? }` — set the family's parent PIN. The first PIN needs
 * only a signed-in parent. Replacing one needs the current PIN, or an ID token from a password
 * sign-in in the last five minutes ("Forgot your PIN?", Settings' "Use my password"). A replaced PIN
 * clears any lockout. 403 `INCORRECT_PIN` (counts toward the lockout), 403 `PIN_PROOF_REQUIRED`,
 * 429 `PIN_LOCKED`.
 */
export const POST = withRoute<'user', typeof Body>({ auth: 'user', body: Body, name: 'parent.setPin' }, async ({ user, body }) => {
  await changePin(await getDb(), user, { pin: body.pin, currentPin: body.currentPin ?? null }, Date.now());
  return { set: true as const };
});
