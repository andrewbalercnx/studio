/**
 * Emails to a parent (the parent journey's alerts): one place that knows the parent's address,
 * their switches (`users/{uid}.emailPrefs`) and the page layout. Every send is best effort and
 * after the change it reports has committed: a failed email never fails the action.
 *
 * Always sent: order changes (orders/emails.ts) and style changes (styleReadyEmail,
 * styleNeedsChangeEmail). Switchable: asks (on by default), the daily books email and the weekly
 * summary (both off by default; digest.ts).
 */
import type { Firestore } from 'firebase-admin/firestore';
import type { EmailPrefs } from '@storypic/shared-types';
import { BadRequestError } from '../errors';

export type EmailMessage = { to: string; subject: string; html: string };

export type ParentMailer = {
  send: (message: EmailMessage) => Promise<void>;
  /** The account's email address (Firebase Auth), or null. */
  emailOf: (uid: string) => Promise<string | null>;
  baseUrl: string;
};

export const DEFAULT_EMAIL_PREFS: EmailPrefs = { asks: true, dailyBooks: false, weeklySummary: false };
const PREF_KEYS = Object.keys(DEFAULT_EMAIL_PREFS) as Array<keyof EmailPrefs>;

/** The production mailer: Microsoft Graph (`send-email.ts`) and Firebase Auth for the address. */
export async function defaultParentMailer(): Promise<ParentMailer> {
  const [{ sendEmail }, { appBaseUrl }] = await Promise.all([import('@/lib/email/send-email'), import('../auth-email/password-reset')]);
  return {
    send: (message) => sendEmail(message),
    emailOf: async (uid) => {
      const { getAuth } = await import('firebase-admin/auth');
      return (await getAuth().getUser(uid)).email ?? null;
    },
    baseUrl: appBaseUrl(),
  };
}

export function readEmailPrefs(raw: unknown): EmailPrefs {
  const stored = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(PREF_KEYS.map((k) => [k, typeof stored[k] === 'boolean' ? stored[k] : DEFAULT_EMAIL_PREFS[k]])) as EmailPrefs;
}

export async function getEmailPrefs(db: Firestore, uid: string): Promise<EmailPrefs> {
  return readEmailPrefs((await db.collection('users').doc(uid).get()).data()?.emailPrefs);
}

/** Change some switches; the answer is all of them. Unknown keys are refused. */
export async function setEmailPrefs(db: Firestore, uid: string, change: Partial<EmailPrefs>): Promise<EmailPrefs> {
  const unknown = Object.keys(change).filter((k) => !PREF_KEYS.includes(k as keyof EmailPrefs));
  if (unknown.length) throw new BadRequestError('Unknown email switch', { code: 'UNKNOWN_EMAIL_PREF', details: { unknown } });
  const next = { ...(await getEmailPrefs(db, uid)), ...change };
  await db.collection('users').doc(uid).set({ emailPrefs: next }, { merge: true });
  return next;
}

/**
 * Send one email to the family's account, best effort. `pref` names the switch that must be on
 * (omit for emails that are always sent). Returns whether it was sent.
 */
export async function emailParent(
  db: Firestore,
  mailer: ParentMailer,
  uid: string,
  build: (baseUrl: string) => { subject: string; html: string },
  pref?: keyof EmailPrefs
): Promise<boolean> {
  try {
    if (pref && !(await getEmailPrefs(db, uid))[pref]) return false;
    const to = await mailer.emailOf(uid);
    if (!to) return false;
    await mailer.send({ to, ...build(mailer.baseUrl) });
    return true;
  } catch (error) {
    console.error(`[parent-email] could not email ${uid}:`, error instanceof Error ? error.message : error);
    return false;
  }
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/**
 * The StoryPic email page: a heading and the body. An email the parent can switch off (`switchable`)
 * ends with a link to the switches; the ones that are always sent don't offer it.
 */
export function emailLayout(title: string, body: string, baseUrl: string, switchable = false): string {
  const choose = switchable ? ` · <a href="${baseUrl}/parent/settings" style="color:#8a7560">Choose which emails you get</a>` : '';
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#3b2a16">
<h2 style="color:#b45309">${escapeHtml(title)}</h2>${body}
<p style="color:#8a7560;font-size:12px">StoryPic Kids${choose}</p></div>`;
}
