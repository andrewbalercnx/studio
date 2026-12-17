import { z } from 'zod';
import { readPersonaFromRequest } from '@/lib/persona.server';
import { getDb } from '@/server/data/db';
import { ForbiddenError, withRoute, type VerifiedUser } from '@/server/http';
import { getEmailPrefs, setEmailPrefs } from '@/server/parent-email/mailer';

/**
 * The family's email switches (`users/{uid}.emailPrefs`), shown on /parent/settings.
 *   GET → `{ asks, dailyBooks, weeklySummary }`
 *   PUT `{ asks?, dailyBooks?, weeklySummary? }` → all three after the change
 * Defaults: asks on; the daily books email and the weekly summary off until the parent turns them
 * on. Order and picture-style emails are always sent and have no switch. Parent only (403
 * `PARENT_ONLY` in child mode); 400 `UNKNOWN_EMAIL_PREF` for any other key.
 */
async function refuseChildMode(user: VerifiedUser): Promise<void> {
  const persona = await readPersonaFromRequest();
  if (persona && persona.uid === user.uid) throw new ForbiddenError('Ask a grown-up to do this', { code: 'PARENT_ONLY' });
}

export const GET = withRoute({ auth: 'user', name: 'user.emailPrefs.get' }, async ({ user }) => {
  await refuseChildMode(user);
  return getEmailPrefs(await getDb(), user.uid);
});

export const PUT = withRoute(
  { auth: 'user', name: 'user.emailPrefs.set', body: z.record(z.string(), z.boolean()) },
  async ({ user, body }) => {
    await refuseChildMode(user);
    return setEmailPrefs(await getDb(), user.uid, body);
  }
);
