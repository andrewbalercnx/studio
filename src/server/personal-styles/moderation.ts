/**
 * Takedown and moderation of personal Styles (Sprint 5 of
 * docs/sprints/personal-styles/PLAN.md, objectives 4 and 5).
 *
 * - Suspend: the Style stops at once for new Books, page redraws, print
 *   preparation and print orders (`checkStyle`, `stylePrintRefusal`). Books
 *   already made stay readable. The family is told by email and on the Style's
 *   page (notice `ps-suspend-v0-draft`, DRAFT-TEXTS.md §4).
 * - Unsuspend: back to `ready` if it was ready, otherwise to `draft` (a check
 *   that was running when it was suspended has been stopped).
 * - Remove: an admin deletes it after review, as a parent's delete does: files
 *   gone, the rights record kept.
 * - Purge: every Style of one family deleted, for an account closure or an
 *   erasure request.
 *
 * Every action is appended to the Style's `audit` with who, when and why.
 */
import { z } from 'zod';
import {
  PERSONAL_STYLES_COLLECTION,
  isPersonalStyleId,
  type PersonalStyleAuditAction,
  type PersonalStyleAuditEntry,
  type PersonalStyleStatus,
} from '../catalog/personal-styles';
import { ConflictError, NotFoundError } from '../errors';
import type { VerifiedUser } from '../http/auth';
import type { PersonalStyleReviewDeps } from './review';
import { deleteFiles, deletedStyleUpdate, imagesOf, personalStyleView, statusOf } from './service';
import { CONTENT_REPORTS_COLLECTION } from './reports';

export type SendEmail = (message: { to: string; subject: string; html: string }) => Promise<void>;

export type ModerationDeps = PersonalStyleReviewDeps & {
  sendEmail: SendEmail;
  /** The family's sign-in email, for the notice; null when there is none. */
  emailOf: (uid: string) => Promise<string | null>;
  baseUrl: string;
};

type Raw = Record<string, unknown>;

/** The notice's reason (DRAFT-TEXTS.md §4): a report from outside, or our own checks. */
export const SUSPEND_REASONS = ['report', 'check'] as const;
export type SuspendReason = (typeof SUSPEND_REASONS)[number];

const SUSPEND_TEXT: Record<SuspendReason, string> = {
  report: 'Someone has told us that a picture in this style may belong to them.',
  check: "Our checks think a picture in this style may show someone else's character, logo or brand.",
};
const WHILE_PAUSED =
  "While we look into it, you can't make new books, redraw pages or order prints in this style. Books you've already made stay in your library.";

export const suspendInputSchema = z.object({
  reason: z.enum(SUSPEND_REASONS),
  /** For the audit trail; never shown to the family. */
  note: z.string().trim().max(1000).optional(),
  reportId: z.string().trim().min(1).max(128).optional(),
});
export type SuspendInput = z.infer<typeof suspendInputSchema>;

export const moderationNoteSchema = z.object({
  note: z.string().trim().max(1000).optional(),
  reportId: z.string().trim().min(1).max(128).optional(),
});
export type ModerationNote = z.infer<typeof moderationNoteSchema>;

export const purgeInputSchema = z.object({
  ownerUid: z.string().trim().min(1).max(128),
  note: z.string().trim().max(1000).optional(),
});

// ---------------------------------------------------------------------------
// The admin's view of any Style
// ---------------------------------------------------------------------------

export type ModerationAuditView = {
  action: PersonalStyleAuditAction;
  by: string;
  role: 'admin' | 'parent';
  at: string | null;
  reason: string | null;
  reportId: string | null;
};

export type ModerationStyleView = {
  styleId: string;
  ownerUid: string;
  name: string;
  status: PersonalStyleStatus;
  statusLabel: string;
  statusReason: string | null;
  createdAt: string | null;
  /** Each picture with the parent's answer; `previewPath` is null once its file is deleted. */
  pictures: Array<{
    imageId: string;
    previewPath: string | null;
    originLabel: string;
    sourceUrl: string | null;
    rightsHolder: string | null;
    notes: string | null;
    statementVersion: string | null;
    attestedAt: string | null;
  }>;
  samplePath: string | null;
  bookCount: number;
  audit: ModerationAuditView[];
  canSuspend: boolean;
  canUnsuspend: boolean;
  canRemove: boolean;
};

function iso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  const withToDate = value as { toDate?: () => Date } | null;
  return typeof withToDate?.toDate === 'function' ? withToDate.toDate().toISOString() : null;
}

function auditOf(raw: Raw): PersonalStyleAuditEntry[] {
  return Array.isArray(raw.audit) ? (raw.audit as PersonalStyleAuditEntry[]) : [];
}

export function moderationStyleView(styleId: string, raw: Raw, bookCount: number): ModerationStyleView {
  const parent = personalStyleView(styleId, raw);
  const status = parent.status;
  return {
    styleId,
    ownerUid: String(raw.ownerUid ?? ''),
    name: parent.name,
    status,
    statusLabel: parent.statusLabel,
    statusReason: parent.statusReason,
    createdAt: parent.createdAt,
    pictures: imagesOf(raw).map((image, i) => ({
      imageId: image.id,
      previewPath: image.storagePath ? `/api/admin/personal-styles/${styleId}/images/${image.id}` : null,
      originLabel: parent.images[i].originLabel,
      sourceUrl: parent.images[i].sourceUrl,
      rightsHolder: parent.images[i].rightsHolder,
      notes: parent.images[i].notes,
      statementVersion: typeof image.attestation?.textVersion === 'string' ? image.attestation.textVersion : null,
      attestedAt: iso(image.attestation?.acceptedAt),
    })),
    samplePath: typeof raw.sampleStoragePath === 'string' && raw.sampleStoragePath ? `/api/admin/personal-styles/${styleId}/sample` : null,
    bookCount,
    audit: auditOf(raw).map((entry) => ({
      action: entry.action,
      by: entry.by,
      role: entry.role,
      at: iso(entry.at),
      reason: entry.reason ?? null,
      reportId: entry.reportId ?? null,
    })),
    canSuspend: status !== 'deleted' && status !== 'suspended',
    canUnsuspend: status === 'suspended',
    canRemove: status !== 'deleted',
  };
}

async function bookCounts(deps: Pick<ModerationDeps, 'db'>, styleIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  for (const styleId of styleIds) {
    const snapshot = await deps.db.collection('books').where('styleId', '==', styleId).get();
    counts.set(styleId, snapshot.size);
  }
  return counts;
}

async function viewsOf(deps: Pick<ModerationDeps, 'db'>, docs: Array<{ id: string; raw: Raw }>): Promise<ModerationStyleView[]> {
  const counts = await bookCounts(deps, docs.map((doc) => doc.id));
  return docs
    .map(({ id, raw }) => moderationStyleView(id, raw, counts.get(id) ?? 0))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

/**
 * Find Styles for an admin: by Style id (`ps_…`), by the id of a Book made in
 * one (`bk_…`, what a reporter is most likely to have seen), or by the
 * family's uid. With no query, the suspended Styles, which need a decision.
 */
export async function findPersonalStyles(deps: Pick<ModerationDeps, 'db'>, query: string | null): Promise<{ styles: ModerationStyleView[] }> {
  const collection = deps.db.collection(PERSONAL_STYLES_COLLECTION);
  const q = (query ?? '').trim();
  let docs: Array<{ id: string; raw: Raw }>;
  if (!q) {
    const snapshot = await collection.where('status', '==', 'suspended').get();
    docs = snapshot.docs.map((doc) => ({ id: doc.id, raw: (doc.data() ?? {}) as Raw }));
  } else if (isPersonalStyleId(q)) {
    const doc = await collection.doc(q).get();
    docs = doc.exists ? [{ id: doc.id, raw: (doc.data() ?? {}) as Raw }] : [];
  } else {
    const book = await deps.db.collection('books').doc(q).get();
    const styleId = book.exists ? book.data()?.styleId : null;
    if (typeof styleId === 'string' && isPersonalStyleId(styleId)) {
      const doc = await collection.doc(styleId).get();
      docs = doc.exists ? [{ id: doc.id, raw: (doc.data() ?? {}) as Raw }] : [];
    } else {
      const snapshot = await collection.where('ownerUid', '==', q).get();
      docs = snapshot.docs.map((doc) => ({ id: doc.id, raw: (doc.data() ?? {}) as Raw }));
    }
  }
  return { styles: await viewsOf(deps, docs) };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function styleRef(deps: Pick<ModerationDeps, 'db'>, styleId: string) {
  if (!isPersonalStyleId(styleId)) throw new NotFoundError('Style not found', { code: 'STYLE_NOT_FOUND' });
  return deps.db.collection(PERSONAL_STYLES_COLLECTION).doc(styleId);
}

function entry(action: PersonalStyleAuditAction, admin: VerifiedUser, at: Date, reason: string | null, reportId: string | null): PersonalStyleAuditEntry {
  return { action, by: admin.uid, role: 'admin', at, reason, reportId };
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** The notice to the family (DRAFT-TEXTS.md §4, `ps-suspend-v0-draft`). */
export function suspendNoticeEmail(to: string, name: string, reason: SuspendReason, baseUrl: string) {
  const title = `We've paused your picture style "${name}"`;
  return {
    to,
    subject: title,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#3b2a16">
<h2 style="color:#b45309">${escapeHtml(title)}</h2>
<p>${escapeHtml(SUSPEND_TEXT[reason])}</p>
<p>${escapeHtml(WHILE_PAUSED)}</p>
<p>If you think we've got it wrong, reply to this email and tell us where the pictures came from. You can also delete the style at any time from <a href="${baseUrl}/parent/styles">Your picture styles</a>.</p>
<p style="color:#8a7560;font-size:12px">StoryPic Kids</p></div>`,
  };
}

/** Link the Style to the report that led to the action, so the report shows what was done. */
async function linkReport(deps: Pick<ModerationDeps, 'db'>, reportId: string | null, styleId: string): Promise<void> {
  if (!reportId) return;
  const ref = deps.db.collection(CONTENT_REPORTS_COLLECTION).doc(reportId);
  await deps.db
    .runTransaction(async (tx) => {
      const report = (await tx.get(ref)).data();
      if (!report) return;
      const styleIds = Array.isArray(report.styleIds) ? (report.styleIds as string[]) : [];
      if (!styleIds.includes(styleId)) tx.update(ref, { styleIds: [...styleIds, styleId] });
    })
    .catch((error) => console.warn('[personal-styles] Could not link a report', (error as Error)?.message));
}

/** Pause a Style at once. 409 STYLE_NOT_SUSPENDABLE when it is deleted or already paused. */
export async function suspendPersonalStyle(
  deps: ModerationDeps,
  admin: VerifiedUser,
  styleId: string,
  input: SuspendInput
): Promise<{ style: ModerationStyleView; notified: boolean }> {
  const ref = styleRef(deps, styleId);
  const reportId = input.reportId ?? null;
  const raw = await deps.db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as Raw | undefined;
    if (!current) throw new NotFoundError('Style not found', { code: 'STYLE_NOT_FOUND' });
    const status = statusOf(current);
    if (status === 'deleted' || status === 'suspended') {
      throw new ConflictError(`This style is ${status}`, { code: 'STYLE_NOT_SUSPENDABLE', details: { status } });
    }
    const now = deps.now();
    const update: Raw = {
      status: 'suspended',
      suspendedFrom: status,
      statusReason: `${SUSPEND_TEXT[input.reason]} ${WHILE_PAUSED}`,
      holdStage: null,
      // Any check or make job still running stops.
      submission: (typeof current.submission === 'number' ? current.submission : 0) + 1,
      audit: [...auditOf(current), entry('suspend', admin, now, input.note?.trim() || input.reason, reportId)],
      updatedAt: now,
    };
    tx.update(ref, update as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    return { ...current, ...update };
  });
  await linkReport(deps, reportId, styleId);

  let notified = false;
  const to = await deps.emailOf(String(raw.ownerUid)).catch(() => null);
  if (to) {
    try {
      await deps.sendEmail(suspendNoticeEmail(to, personalStyleView(styleId, raw).name, input.reason, deps.baseUrl));
      notified = true;
    } catch (error) {
      console.error('[personal-styles] Could not send the suspend notice', (error as Error)?.message);
    }
  }
  const counts = await bookCounts(deps, [styleId]);
  return { style: moderationStyleView(styleId, raw, counts.get(styleId) ?? 0), notified };
}

/** Lift a suspension: `ready` again if it was ready, otherwise `draft`. 409 STYLE_NOT_SUSPENDED otherwise. */
export async function unsuspendPersonalStyle(deps: ModerationDeps, admin: VerifiedUser, styleId: string, input: ModerationNote): Promise<{ style: ModerationStyleView }> {
  const ref = styleRef(deps, styleId);
  const reportId = input.reportId ?? null;
  const raw = await deps.db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as Raw | undefined;
    if (!current) throw new NotFoundError('Style not found', { code: 'STYLE_NOT_FOUND' });
    if (statusOf(current) !== 'suspended') throw new ConflictError('This style is not paused', { code: 'STYLE_NOT_SUSPENDED' });
    const now = deps.now();
    const restored = current.suspendedFrom === 'ready' ? 'ready' : 'draft';
    const update: Raw = {
      status: restored,
      suspendedFrom: null,
      statusReason: null,
      audit: [...auditOf(current), entry('unsuspend', admin, now, input.note?.trim() || null, reportId)],
      updatedAt: now,
    };
    tx.update(ref, update as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    return { ...current, ...update };
  });
  await linkReport(deps, reportId, styleId);
  const counts = await bookCounts(deps, [styleId]);
  return { style: moderationStyleView(styleId, raw, counts.get(styleId) ?? 0) };
}

/** Delete a Style after review: the files go, the rights record stays. 409 STYLE_DELETED when already gone. */
export async function removePersonalStyle(
  deps: ModerationDeps,
  admin: VerifiedUser,
  styleId: string,
  input: ModerationNote
): Promise<{ style: ModerationStyleView; filesDeleted: number }> {
  const ref = styleRef(deps, styleId);
  const reportId = input.reportId ?? null;
  const { raw, paths } = await deps.db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as Raw | undefined;
    if (!current) throw new NotFoundError('Style not found', { code: 'STYLE_NOT_FOUND' });
    if (statusOf(current) === 'deleted') throw new ConflictError('This style is already deleted', { code: 'STYLE_DELETED' });
    const now = deps.now();
    const { update, paths } = deletedStyleUpdate(current, now, 'Removed by Storypic after a review', entry('remove', admin, now, input.note?.trim() || null, reportId));
    tx.update(ref, update as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    return { raw: { ...current, ...update }, paths };
  });
  await deleteFiles(deps.files, paths);
  await linkReport(deps, reportId, styleId);
  const counts = await bookCounts(deps, [styleId]);
  return { style: moderationStyleView(styleId, raw, counts.get(styleId) ?? 0), filesDeleted: paths.length };
}

/**
 * Delete every Style of one family (account closure or an erasure request):
 * files gone, each rights record kept for the evidence period the solicitor
 * sets. Styles already deleted are left as they are.
 */
export async function purgeFamilyPersonalStyles(
  deps: ModerationDeps,
  admin: VerifiedUser,
  ownerUid: string,
  note: string | null
): Promise<{ ownerUid: string; deleted: number; filesDeleted: number }> {
  const snapshot = await deps.db.collection(PERSONAL_STYLES_COLLECTION).where('ownerUid', '==', ownerUid).get();
  let deleted = 0;
  const allPaths: string[] = [];
  for (const doc of snapshot.docs) {
    const paths = await deps.db.runTransaction(async (tx) => {
      const current = (await tx.get(doc.ref)).data() as Raw | undefined;
      if (!current || statusOf(current) === 'deleted') return null;
      const now = deps.now();
      const { update, paths } = deletedStyleUpdate(current, now, 'Deleted with the family account', entry('purge', admin, now, note, null));
      tx.update(doc.ref, update as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
      return paths;
    });
    if (paths) {
      deleted += 1;
      allPaths.push(...paths);
    }
  }
  await deleteFiles(deps.files, allPaths);
  return { ownerUid, deleted, filesDeleted: allPaths.length };
}

