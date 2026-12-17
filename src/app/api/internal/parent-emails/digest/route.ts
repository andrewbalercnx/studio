import { z } from 'zod';
import { withRoute } from '@/server/http';
import { getDb } from '@/server/data/db';
import { defaultParentMailer } from '@/server/parent-email/mailer';
import { runDigest } from '@/server/parent-email/digest';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/internal/parent-emails/digest — Cloud Scheduler, once a day (`daily`) and once a week
 * (`weekly`), with an OIDC token for the job invoker service account. Sends the opt-in emails to
 * the families that switched them on. 200 `{ period, families, sent, skipped }`.
 */
export const POST = withRoute(
  { auth: 'internal', name: 'internal/parent-emails/digest', body: z.object({ period: z.enum(['daily', 'weekly']) }) },
  async ({ body }) => runDigest(await getDb(), await defaultParentMailer(), body.period, new Date())
);
