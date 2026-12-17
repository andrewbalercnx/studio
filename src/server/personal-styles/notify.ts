/**
 * Tells the family when their picture Style changes in a way they wait for: it is ready to use, or
 * it went back to them to change (pictures refused, the sample refused, or the checks gave up).
 * Always sent (no switch): the family submitted the Style and is waiting for the answer. A Style
 * held for a person's look sends nothing; the review that follows does.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { emailParent, type ParentMailer } from '../parent-email/mailer';
import { styleNeedsChangeEmail, styleReadyEmail } from '../parent-email/templates';
import { personalStyleView } from './service';

export async function notifyStyleOutcome(db: Firestore, mailer: ParentMailer | undefined, styleId: string, raw: Record<string, unknown>): Promise<void> {
  if (!mailer || typeof raw.ownerUid !== 'string') return;
  const name = personalStyleView(styleId, raw).name;
  if (raw.status === 'ready') await emailParent(db, mailer, raw.ownerUid, styleReadyEmail(name));
  else if (raw.status === 'draft') await emailParent(db, mailer, raw.ownerUid, styleNeedsChangeEmail(name, typeof raw.statusReason === 'string' ? raw.statusReason : null));
}
