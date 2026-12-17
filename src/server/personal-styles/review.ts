/**
 * The admin's side of Personal Styles: the queue of held Styles, and the
 * decision on each (decision 2 of docs/sprints/personal-styles/PLAN.md: the
 * check refuses clear hits itself and holds uncertain ones for a person).
 *
 * A Style is held at one of two stages:
 * - `pictures`: some uploads might show a character, logo, person or the like.
 *   The admin decides each held picture. Any refused → back to `draft` with the
 *   reason on the picture, as the automatic check does; all approved → the look
 *   is described and the sample drawn (personalStyle.make).
 * - `sample`: the pictures were clean but the sample drawn from them might not
 *   be. Approve → `ready`; refuse → back to `draft`, the sample deleted.
 *
 * Every decision is appended to the Style's `reviews`, with who and when.
 */
import { z } from 'zod';
import type { Firestore } from 'firebase-admin/firestore';
import {
  PERSONAL_STYLES_COLLECTION,
  isPersonalStyleId,
  type PersonalImageCheck,
  type PersonalStyleHoldStage,
  type PersonalStyleImage,
  type PersonalStyleReview,
} from '../catalog/personal-styles';
import { BadRequestError, ConflictError, NotFoundError } from '../errors';
import type { VerifiedUser } from '../http/auth';
import type { JobRunner } from '../jobs/runner';
import type { ParentMailer } from '../parent-email/mailer';
import { makeSpec } from './jobs';
import { notifyStyleOutcome } from './notify';
import { holdStageOf, personalStyleView, type PersonalStyleView, type PrivateFileStore } from './service';

export type PersonalStyleReviewDeps = {
  db: Firestore;
  files: PrivateFileStore;
  runner: Pick<JobRunner, 'enqueueInTransaction'>;
  now: () => Date;
  /** Tells the family the outcome (ready, or needs a change). Omitted in tests that don't email. */
  mailer?: ParentMailer;
};

type Raw = Record<string, unknown>;

export type HeldPictureView = {
  imageId: string;
  /** Admin-only route to the file. */
  previewPath: string;
  /** The parent's answer and what they told us about the source. */
  originLabel: string;
  sourceUrl: string | null;
  rightsHolder: string | null;
  notes: string | null;
  check: { verdict: PersonalImageCheck['verdict']; reasons: string[]; summary: string | null; model: string | null } | null;
  /** Held pictures are the ones the admin must decide. */
  needsDecision: boolean;
};

export type HeldStyleView = {
  styleId: string;
  ownerUid: string;
  name: string;
  holdStage: PersonalStyleHoldStage;
  statusReason: string | null;
  submission: number;
  submittedAt: string | null;
  pictures: HeldPictureView[];
  /** Sample stage only. */
  sample: { previewPath: string; stylePrompt: string | null; reasons: string[]; summary: string | null } | null;
};

function iso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  const withToDate = value as { toDate?: () => Date } | null;
  return typeof withToDate?.toDate === 'function' ? withToDate.toDate().toISOString() : null;
}

function imagesOf(raw: Raw): PersonalStyleImage[] {
  return Array.isArray(raw.images) ? (raw.images as PersonalStyleImage[]) : [];
}

function heldStyleView(styleId: string, raw: Raw): HeldStyleView | null {
  const holdStage = holdStageOf(raw);
  if (raw.status !== 'held' || !holdStage) return null;
  const parentView = personalStyleView(styleId, raw);
  const sampleCheck = (raw.sampleCheck ?? null) as (PersonalImageCheck & { summary?: string }) | null;
  return {
    styleId,
    ownerUid: String(raw.ownerUid ?? ''),
    name: parentView.name,
    holdStage,
    statusReason: parentView.statusReason,
    submission: typeof raw.submission === 'number' ? raw.submission : 0,
    submittedAt: iso(raw.submittedAt),
    pictures: imagesOf(raw).map((image, i) => {
      const view = parentView.images[i];
      return {
        imageId: image.id,
        previewPath: `/api/admin/personal-styles/${styleId}/images/${image.id}`,
        originLabel: view.originLabel,
        sourceUrl: view.sourceUrl,
        rightsHolder: view.rightsHolder,
        notes: view.notes,
        check: image.check
          ? { verdict: image.check.verdict, reasons: image.check.reasons ?? [], summary: image.check.summary ?? null, model: image.check.model ?? null }
          : null,
        needsDecision: holdStage === 'pictures' && image.check?.verdict === 'hold',
      };
    }),
    sample:
      holdStage === 'sample'
        ? {
            previewPath: `/api/admin/personal-styles/${styleId}/sample`,
            stylePrompt: typeof raw.stylePrompt === 'string' ? raw.stylePrompt : null,
            reasons: sampleCheck?.reasons ?? [],
            summary: sampleCheck?.summary ?? null,
          }
        : null,
  };
}

/** Held Styles, oldest submit first (the family has waited longest). */
export async function listHeldPersonalStyles(deps: PersonalStyleReviewDeps): Promise<{ styles: HeldStyleView[]; count: number }> {
  const snapshot = await deps.db.collection(PERSONAL_STYLES_COLLECTION).where('status', '==', 'held').get();
  const styles = snapshot.docs
    .map((doc) => heldStyleView(doc.id, (doc.data() ?? {}) as Raw))
    .filter((view): view is HeldStyleView => view !== null)
    .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''));
  return { styles, count: styles.length };
}

async function loadStyle(deps: PersonalStyleReviewDeps, styleId: string): Promise<Raw> {
  if (!isPersonalStyleId(styleId)) throw new NotFoundError('Style not found', { code: 'STYLE_NOT_FOUND' });
  const raw = (await deps.db.collection(PERSONAL_STYLES_COLLECTION).doc(styleId).get()).data();
  if (!raw) throw new NotFoundError('Style not found', { code: 'STYLE_NOT_FOUND' });
  return raw;
}

/** A picture's file, for an admin (any family; deleted Styles have no files). */
export async function readPersonalStyleImageAsAdmin(deps: PersonalStyleReviewDeps, styleId: string, imageId: string) {
  const image = imagesOf(await loadStyle(deps, styleId)).find((entry) => entry.id === imageId);
  const file = image?.storagePath ? await deps.files.read(image.storagePath) : null;
  if (!file) throw new NotFoundError('Picture not found', { code: 'IMAGE_NOT_FOUND' });
  return file;
}

export async function readPersonalStyleSampleAsAdmin(deps: PersonalStyleReviewDeps, styleId: string) {
  const raw = await loadStyle(deps, styleId);
  const file = typeof raw.sampleStoragePath === 'string' && raw.sampleStoragePath ? await deps.files.read(raw.sampleStoragePath) : null;
  if (!file) throw new NotFoundError('No sample picture', { code: 'SAMPLE_NOT_FOUND' });
  return file;
}

export const reviewInputSchema = z.object({
  /** Sample stage: the decision on the sample. */
  decision: z.enum(['approve', 'reject']).optional(),
  /** Pictures stage: a decision for every held picture. */
  images: z.array(z.object({ imageId: z.string().min(1), decision: z.enum(['approve', 'reject']) })).max(10).optional(),
  /** Shown to the family when something is refused. */
  reason: z.string().trim().max(500).optional(),
});
export type ReviewInput = z.infer<typeof reviewInputSchema>;

function refusedReason(count: number): string {
  return `${count === 1 ? "One picture can't" : `${count} pictures can't`} be used. Remove ${count === 1 ? 'it' : 'them'} and submit again.`;
}

/** Decide a held Style. 409 STYLE_NOT_HELD when it has moved on (another admin, or the family deleted it). */
export async function reviewPersonalStyle(
  deps: PersonalStyleReviewDeps,
  admin: VerifiedUser,
  styleId: string,
  input: ReviewInput
): Promise<{ style: PersonalStyleView; outcome: 'ready' | 'draft' | 'making' }> {
  if (!isPersonalStyleId(styleId)) throw new NotFoundError('Style not found', { code: 'STYLE_NOT_FOUND' });
  const ref = deps.db.collection(PERSONAL_STYLES_COLLECTION).doc(styleId);
  const reason = input.reason?.trim() || null;

  const result = await deps.db.runTransaction(async (tx) => {
    const raw = (await tx.get(ref)).data() as Raw | undefined;
    if (!raw) throw new NotFoundError('Style not found', { code: 'STYLE_NOT_FOUND' });
    const stage = holdStageOf(raw);
    if (raw.status !== 'held' || !stage) throw new ConflictError('This style is no longer waiting for a review', { code: 'STYLE_NOT_HELD' });
    const now = deps.now();
    const reviews = Array.isArray(raw.reviews) ? (raw.reviews as PersonalStyleReview[]) : [];
    const ownerUid = String(raw.ownerUid);

    if (stage === 'pictures') {
      const images = imagesOf(raw);
      const held = images.filter((image) => image.check?.verdict === 'hold');
      const decisions = new Map((input.images ?? []).map((entry) => [entry.imageId, entry.decision]));
      const undecided = held.filter((image) => !decisions.has(image.id));
      if (undecided.length > 0) {
        throw new BadRequestError('Decide every held picture', { code: 'DECISIONS_MISSING', details: { imageIds: undecided.map((image) => image.id) } });
      }
      const updated = images.map((image) => {
        const decision = image.check?.verdict === 'hold' ? decisions.get(image.id) : undefined;
        if (!decision || !image.check) return image;
        const check: PersonalImageCheck = {
          ...image.check,
          verdict: decision === 'approve' ? 'pass' : 'reject',
          reasons: decision === 'approve' ? [] : reason ? [...image.check.reasons, reason] : image.check.reasons,
          reviewedBy: admin.uid,
          reviewedAt: now,
        };
        return { ...image, check };
      });
      const refused = updated.filter((image) => image.check?.verdict === 'reject').length;
      const review: PersonalStyleReview = {
        stage,
        decision: refused > 0 ? 'reject' : 'approve',
        images: held.map((image) => ({ imageId: image.id, decision: decisions.get(image.id)! })),
        reason,
        reviewedBy: admin.uid,
        reviewedAt: now,
      };
      if (refused > 0) {
        const update = { images: updated, status: 'draft', holdStage: null, statusReason: refusedReason(refused), reviews: [...reviews, review], updatedAt: now };
        tx.update(ref, update);
        return { raw: { ...raw, ...update }, outcome: 'draft' as const, pending: null, unused: null };
      }
      // All approved: a new submission, so any job left from the old one stops.
      const submission = (typeof raw.submission === 'number' ? raw.submission : 0) + 1;
      const pending = await deps.runner.enqueueInTransaction(tx, [makeSpec(styleId, ownerUid, submission)]);
      const update = { images: updated, status: 'checking', holdStage: null, statusReason: null, submission, reviews: [...reviews, review], updatedAt: now };
      tx.update(ref, update);
      return { raw: { ...raw, ...update }, outcome: 'making' as const, pending, unused: null };
    }

    // Sample stage.
    if (!input.decision) throw new BadRequestError('Approve or reject the sample', { code: 'DECISION_MISSING' });
    const review: PersonalStyleReview = { stage, decision: input.decision, reason, reviewedBy: admin.uid, reviewedAt: now };
    const sampleCheck = { ...((raw.sampleCheck ?? {}) as PersonalImageCheck), reviewedBy: admin.uid, reviewedAt: now };
    if (input.decision === 'approve') {
      const update = { status: 'ready', holdStage: null, statusReason: null, readyAt: now, sampleCheck: { ...sampleCheck, verdict: 'pass' }, reviews: [...reviews, review], updatedAt: now };
      tx.update(ref, update);
      return { raw: { ...raw, ...update }, outcome: 'ready' as const, pending: null, unused: null };
    }
    const update = {
      status: 'draft',
      holdStage: null,
      statusReason: `The sample picture drawn from these pictures couldn't be used${reason ? `: ${reason}` : ''}. Try changing some of the pictures.`,
      stylePrompt: null,
      sampleImageUrl: null,
      sampleStoragePath: null,
      sampleCheck: { ...sampleCheck, verdict: 'reject' },
      reviews: [...reviews, review],
      updatedAt: now,
    };
    tx.update(ref, update);
    return { raw: { ...raw, ...update }, outcome: 'draft' as const, pending: null, unused: typeof raw.sampleStoragePath === 'string' ? raw.sampleStoragePath : null };
  });

  if (result.pending) await result.pending.dispatch();
  if (result.unused) await deps.files.delete(result.unused).catch((error) => console.warn('[personal-styles] Could not delete a sample', (error as Error)?.message));
  await notifyStyleOutcome(deps.db, deps.mailer, styleId, result.raw);
  return { style: personalStyleView(styleId, result.raw), outcome: result.outcome };
}
