/**
 * The two emails a parent can ask for (both off by default, `users.emailPrefs`):
 *
 *   daily   – "New books are ready to check": the books that became "Ready to check" since the
 *             last daily email. Nothing new, nothing sent.
 *   weekly  – "Your week on StoryPic": each child's stories and books made in the last 7 days, how
 *             many books wait to be checked, and what the plan has left. A quiet week sends nothing.
 *
 * Cloud Scheduler calls POST /api/internal/parent-emails/digest once a day and once a week
 * (DEPLOYMENT.md). A second call in the same period sends nothing (`users.emailDigest`), so a
 * retried call never emails a family twice.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { listOwnedPeople, type Person } from '../characters/entities';
import { listBooks } from '../books/read';
import { readLots } from '../entitlements/ledger';
import { remaining } from '../entitlements/lots';
import type { VerifiedUser } from '../http';
import { librarySummary } from '../library/summary';
import { bookView } from '../parent-home/home';
import { emailParent, type ParentMailer } from './mailer';
import { dailyBooksEmail, weeklySummaryEmail } from './templates';

export type DigestPeriod = 'daily' | 'weekly';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A call this soon after the last send for the period is a repeat (a retry, or a second job). */
const REPEAT_WITHIN_MS: Record<DigestPeriod, number> = { daily: 20 * 60 * 60 * 1000, weekly: 6 * DAY_MS };
const PREF: Record<DigestPeriod, 'dailyBooks' | 'weeklySummary'> = { daily: 'dailyBooks', weekly: 'weeklySummary' };

type DigestState = {
  /** Books already named in a daily email that are still waiting to be checked. */
  dailyTold?: string[];
  dailySentAt?: string;
  weeklySentAt?: string;
};

export type DigestResult = { period: DigestPeriod; families: number; sent: number; skipped: number };

type Child = Extract<Person, { kind: 'child' }>;

/** The family's books that are "Ready to check", as the parent home shows them. */
async function booksToCheck(db: Firestore, uid: string, names: Map<string, string>) {
  const books = await listBooks(db, { uid } as VerifiedUser);
  return books
    .map((book) => bookView(book, names.get(book.childId) ?? null, null))
    .filter((view) => view.status === 'to_check');
}

/** One family's email for the period, or null when there is nothing to say. */
async function digestFor(db: Firestore, uid: string, period: DigestPeriod, state: DigestState, now: Date) {
  const children = (await listOwnedPeople(db, 'child', uid)) as Child[];
  const names = new Map(children.map((c) => [c.id, c.displayName]));
  const toCheck = await booksToCheck(db, uid, names);

  if (period === 'daily') {
    const told = new Set(state.dailyTold ?? []);
    const fresh = toCheck.filter((book) => !told.has(book.id));
    const update: DigestState = { dailyTold: toCheck.map((book) => book.id) };
    if (fresh.length === 0) return { build: null, update };
    return { build: dailyBooksEmail(fresh.map((book) => ({ title: book.title ?? 'Untitled book', childName: book.childName }))), update: { ...update, dailySentAt: now.toISOString() } };
  }

  const [week, lots] = await Promise.all([librarySummary(db, uid, { personalStyles: false, since: new Date(now.getTime() - 7 * DAY_MS) }), readLots(db, uid, now)]);
  if (week.totals.stories === 0 && week.totals.books === 0 && toCheck.length === 0) return { build: null, update: {} };
  const rows = [...children]
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
    .map((child) => ({ name: child.displayName, ...(week.byChild[child.id] ?? { stories: 0, books: 0, hidden: 0 }) }));
  const plan = { stories: remaining(lots, 'story_allowance', null, now), books: remaining(lots, 'storybook_allowance', null, now) };
  return { build: weeklySummaryEmail(rows, toCheck.length, plan), update: { weeklySentAt: now.toISOString() } };
}

/** Send the period's email to every family that switched it on. */
export async function runDigest(db: Firestore, mailer: ParentMailer, period: DigestPeriod, now: Date): Promise<DigestResult> {
  const snap = await db.collection('users').where(`emailPrefs.${PREF[period]}`, '==', true).get();
  const result: DigestResult = { period, families: snap.size, sent: 0, skipped: 0 };
  for (const doc of snap.docs) {
    const state = (doc.data().emailDigest ?? {}) as DigestState;
    const last = Date.parse((period === 'daily' ? state.dailySentAt : state.weeklySentAt) ?? '');
    if (Number.isFinite(last) && now.getTime() - last < REPEAT_WITHIN_MS[period]) {
      result.skipped += 1;
      continue;
    }
    try {
      const { build, update } = await digestFor(db, doc.id, period, state, now);
      // The send checks the switch again, so a parent who just turned it off gets nothing.
      const sent = build ? await emailParent(db, mailer, doc.id, build, PREF[period]) : false;
      if (sent) result.sent += 1;
      else result.skipped += 1;
      // What was told is remembered only once it was sent (or there was nothing new to send).
      if ((sent || !build) && Object.keys(update).length > 0) await doc.ref.set({ emailDigest: { ...state, ...update } }, { merge: true });
    } catch (error) {
      result.skipped += 1;
      console.error(`[parent-email] ${period} email for ${doc.id} failed:`, error instanceof Error ? error.message : error);
    }
  }
  return result;
}
