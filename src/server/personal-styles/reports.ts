/**
 * Content reports: the takedown route for personal Styles (Sprint 5 of
 * docs/sprints/personal-styles/PLAN.md; page text `ps-takedown-v0-draft`,
 * docs/legal/personal-styles/DRAFT-TEXTS.md §3).
 *
 * Anyone may report, signed in or not: a rights holder is not a Storypic
 * user. A report lands in the admin queue as `open`; the admin finds the Style
 * (by Book id, Style id or family), suspends or removes it with the report's
 * id, and closes the report with what was decided. The reporter's details are
 * kept for the reply and the evidence trail, and shown only to admins.
 */
import { createHash } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { ConflictError, NotFoundError } from '../errors';
import type { VerifiedUser } from '../http/auth';

export const CONTENT_REPORTS_COLLECTION = 'contentReports';
/** Version of the page text the reporter saw; draft until solicitor sign-off. */
export const CURRENT_TAKEDOWN_VERSION = 'ps-takedown-v0-draft';
/** Reports one address may send in a day before we stop storing them. */
export const MAX_REPORTS_PER_EMAIL_PER_DAY = 5;

export type ContentReportDeps = { db: Firestore; now: () => Date };

export const contentReportInputSchema = z.object({
  name: z.string().trim().min(1, 'Tell us your name').max(200),
  email: z.string().trim().email('Give an email address we can reply to').max(254),
  /** The work they own, with a link if they have one. */
  work: z.string().trim().min(10, 'Tell us about the work you own').max(4000),
  /** Where they saw it used on Storypic. */
  whereSeen: z.string().trim().min(5, 'Tell us where you saw it on Storypic').max(4000),
  link: z.string().trim().url().max(2000).optional().or(z.literal('').transform(() => undefined)),
  /** The good-faith statement: must be ticked. */
  statement: z.literal(true, { errorMap: () => ({ message: 'Tick the statement to send your report' }) }),
  textVersion: z.literal(CURRENT_TAKEDOWN_VERSION, { errorMap: () => ({ message: 'The page has changed; reload and send it again' }) }),
  /** Honeypot: left empty by people, filled by bots. */
  website: z.string().max(500).optional(),
});
export type ContentReportInput = z.infer<typeof contentReportInputSchema>;

export type ContentReportStatus = 'open' | 'closed';

export type ContentReportView = {
  reportId: string;
  status: ContentReportStatus;
  name: string;
  email: string;
  work: string;
  whereSeen: string;
  link: string | null;
  textVersion: string;
  createdAt: string | null;
  /** Styles an admin suspended or removed because of it. */
  styleIds: string[];
  outcome: string | null;
  closedBy: string | null;
  closedAt: string | null;
};

type Raw = Record<string, unknown>;

function iso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  const withToDate = value as { toDate?: () => Date } | null;
  return typeof withToDate?.toDate === 'function' ? withToDate.toDate().toISOString() : null;
}

function emailKey(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 32);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function contentReportView(reportId: string, raw: Raw): ContentReportView {
  return {
    reportId,
    status: raw.status === 'closed' ? 'closed' : 'open',
    name: str(raw.name),
    email: str(raw.email),
    work: str(raw.work),
    whereSeen: str(raw.whereSeen),
    link: typeof raw.link === 'string' ? raw.link : null,
    textVersion: str(raw.textVersion),
    createdAt: iso(raw.createdAt),
    styleIds: Array.isArray(raw.styleIds) ? raw.styleIds.filter((id): id is string => typeof id === 'string') : [],
    outcome: typeof raw.outcome === 'string' ? raw.outcome : null,
    closedBy: typeof raw.closedBy === 'string' ? raw.closedBy : null,
    closedAt: iso(raw.closedAt),
  };
}

/**
 * Store a report. Always answers `{ received: true }` for a valid body, so a
 * bot learns nothing: a filled honeypot or an address over its daily limit is
 * dropped without saying so.
 */
export async function submitContentReport(deps: ContentReportDeps, input: ContentReportInput): Promise<{ received: true }> {
  if (input.website) return { received: true };
  const collection = deps.db.collection(CONTENT_REPORTS_COLLECTION);
  const key = emailKey(input.email);
  const now = deps.now();
  const since = now.getTime() - 24 * 60 * 60 * 1000;
  const recent = await collection.where('emailKey', '==', key).get();
  const today = recent.docs.filter((doc) => {
    const at = iso(doc.data()?.createdAt);
    return at !== null && Date.parse(at) >= since;
  }).length;
  if (today >= MAX_REPORTS_PER_EMAIL_PER_DAY) {
    console.warn('[content-reports] Daily limit reached for one address; report dropped');
    return { received: true };
  }
  await collection.add({
    status: 'open',
    name: input.name,
    email: input.email,
    emailKey: key,
    work: input.work,
    whereSeen: input.whereSeen,
    link: input.link ?? null,
    statement: true,
    textVersion: input.textVersion,
    styleIds: [],
    outcome: null,
    closedBy: null,
    closedAt: null,
    createdAt: now,
  });
  return { received: true };
}

/** Reports for the admin: open ones first, oldest first (waited longest); then the latest 50 closed. */
export async function listContentReports(deps: ContentReportDeps): Promise<{ reports: ContentReportView[]; openCount: number }> {
  const collection = deps.db.collection(CONTENT_REPORTS_COLLECTION);
  const [open, closed] = await Promise.all([collection.where('status', '==', 'open').get(), collection.where('status', '==', 'closed').get()]);
  const openViews = open.docs.map((doc) => contentReportView(doc.id, doc.data() ?? {})).sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
  const closedViews = closed.docs
    .map((doc) => contentReportView(doc.id, doc.data() ?? {}))
    .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
    .slice(0, 50);
  return { reports: [...openViews, ...closedViews], openCount: openViews.length };
}

export const closeReportInputSchema = z.object({
  /** What was decided, for the record and the reply to the reporter. */
  outcome: z.string().trim().min(1, 'Say what was decided').max(2000),
});

/** Close a report with what was decided. 409 REPORT_CLOSED when it already is. */
export async function closeContentReport(deps: ContentReportDeps, admin: VerifiedUser, reportId: string, outcome: string): Promise<ContentReportView> {
  const ref = deps.db.collection(CONTENT_REPORTS_COLLECTION).doc(reportId);
  const raw = await deps.db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as Raw | undefined;
    if (!current) throw new NotFoundError('Report not found', { code: 'REPORT_NOT_FOUND' });
    if (current.status === 'closed') throw new ConflictError('This report is already closed', { code: 'REPORT_CLOSED' });
    const update = { status: 'closed', outcome, closedBy: admin.uid, closedAt: deps.now() };
    tx.update(ref, update);
    return { ...current, ...update };
  });
  return contentReportView(reportId, raw);
}

/** Open reports, for the admin dashboard's counted link. */
export async function openContentReportCount(deps: Pick<ContentReportDeps, 'db'>): Promise<number> {
  const snapshot = await deps.db.collection(CONTENT_REPORTS_COLLECTION).where('status', '==', 'open').get();
  return snapshot.size;
}
