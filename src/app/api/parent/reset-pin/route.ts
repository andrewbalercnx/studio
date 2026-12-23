import { z } from 'zod';
import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { resetPin } from '@/server/parent-pin/pin';

const Body = z.object({ pin: z.string().regex(/^\d{4}$/, 'The PIN is 4 digits.') });

/**
 * POST /api/parent/reset-pin `{ pin }` — "Forgot your PIN?". The ID token must come from a password
 * sign-in in the last five minutes (the client signs in again first); then the new PIN replaces the
 * old one and any lockout is cleared. 403 `REAUTH_REQUIRED` for an older sign-in.
 */
export const POST = withRoute<'user', typeof Body>({ auth: 'user', body: Body, name: 'parent.resetPin' }, async ({ user, body }) => {
  await resetPin(await getDb(), user, body.pin, Date.now());
  return { reset: true as const };
});
