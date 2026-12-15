/**
 * Personal Styles, the parent's side (Sprint 2 of
 * docs/sprints/personal-styles/PLAN.md): make a Style, add up to five
 * pictures each with its rights answer and the ticked statement, remove
 * pictures, rename, delete, and submit it for checking (the jobs are in
 * ./jobs.ts; the admin's review of held Styles is in ./review.ts).
 *
 * Rules every function here keeps:
 * - Off unless the `personal_styles` flag is on for the caller (404, so the
 *   feature is invisible while dark).
 * - The parent only: refused in child mode (a child persona cookie for this
 *   family), because the statement is a legal promise a child cannot make.
 * - The family's own Styles only; another family's answers "not found".
 * - Files are stored without download tokens (`gs://` URLs); the parent sees
 *   them through `readPersonalStyleImage`.
 */
import { randomUUID } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type { JobRunner } from '../jobs/runner';
import {
  CURRENT_ATTESTATION_VERSION,
  MAX_PERSONAL_STYLE_IMAGES,
  PERSONAL_IMAGE_ORIGINS,
  PERSONAL_STYLE_STATUSES,
  PERSONAL_STYLES_COLLECTION,
  isPersonalStyleId,
  newPersonalStyleId,
  personalStyleImagePath,
  rightsRecordFor,
  type PersonalImageOrigin,
  type PersonalImageRightsInput,
  type PersonalImageCheck,
  type PersonalStyleHoldStage,
  type PersonalStyleAuditEntry,
  type PersonalStyleImage,
  type PersonalStyleStatus,
} from '../catalog/personal-styles';
import { checkSpec } from './jobs';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../errors';
import type { VerifiedUser } from '../http/auth';
import { readLedgerIn, readLots } from '../entitlements/ledger';
import { capacity } from '../entitlements/lots';

export const MAX_PERSONAL_IMAGE_BYTES = 8 * 1024 * 1024;

/** Storage without download tokens: only the server can read what it saves. */
export interface PrivateFileStore {
  save(storagePath: string, data: Buffer, contentType: string, metadata: Record<string, string>): Promise<{ url: string; storagePath: string }>;
  read(storagePath: string): Promise<{ data: Buffer; contentType: string } | null>;
  delete(storagePath: string): Promise<void>;
}

export type PersonalStyleDeps = {
  db: Firestore;
  files: PrivateFileStore;
  runner: Pick<JobRunner, 'enqueueInTransaction'>;
  now: () => Date;
  /** The `personal_styles` flag for this caller. */
  enabledFor: (user: VerifiedUser) => Promise<boolean>;
  /** The child profile id of an active child persona for this family, or null in parent mode. */
  activeChildPersona: (user: VerifiedUser) => Promise<string | null>;
};

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

const STATUS_LABEL: Record<PersonalStyleStatus, string> = {
  draft: 'Draft',
  checking: 'Being checked',
  ready: 'Ready',
  held: 'Waiting for a person to look',
  rejected: "Can't be used",
  suspended: 'Paused',
  deleted: 'Deleted',
};

const ORIGIN_LABEL: Record<PersonalImageOrigin, string> = {
  'made-it': 'I made it myself',
  permission: 'Someone gave me permission',
  'bought-licence': 'I bought a licence',
  'out-of-copyright': "It's old and out of copyright",
};

export type PersonalStyleImageView = {
  imageId: string;
  origin: PersonalImageOrigin;
  originLabel: string;
  sourceUrl: string | null;
  rightsHolder: string | null;
  notes: string | null;
  /** Route that returns the file to its owner (no public URL exists). */
  previewPath: string;
  /** The check's result, null until the Style is submitted. */
  check: { verdict: PersonalImageCheck['verdict']; reasons: string[] } | null;
};

export type PersonalStyleView = {
  styleId: string;
  name: string;
  status: PersonalStyleStatus;
  statusLabel: string;
  statusReason: string | null;
  ageFrom: number | null;
  ageTo: number | null;
  images: PersonalStyleImageView[];
  imageCount: number;
  maxImages: number;
  /** Pictures can be added or removed only while a draft, and up to the cap. */
  canAddImages: boolean;
  canEdit: boolean;
  /** A draft with at least one picture and none the check refused. */
  canSubmit: boolean;
  /** Owner-only route to the sample picture, once one is drawn. */
  samplePath: string | null;
  /** Books the family made in this Style, newest first, each linking to its parent Book page. */
  books: Array<{ bookId: string; title: string; href: string }>;
  createdAt: string | null;
};

export type PersonalStyleListView = {
  styles: PersonalStyleView[];
  /** Counts against the family limit: everything except deleted and rejected Styles. */
  used: number;
  maxStyles: number;
  canCreate: boolean;
  /** The upload statement the page must show and send back with each picture. */
  statement: { version: string };
  origins: Array<{ value: PersonalImageOrigin; label: string }>;
};

type Raw = Record<string, unknown>;

function iso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  const withToDate = value as { toDate?: () => Date } | null;
  return typeof withToDate?.toDate === 'function' ? withToDate.toDate().toISOString() : null;
}

export function statusOf(raw: Raw): PersonalStyleStatus {
  return (PERSONAL_STYLE_STATUSES as readonly string[]).includes(raw.status as string) ? (raw.status as PersonalStyleStatus) : 'draft';
}

export function imagesOf(raw: Raw): PersonalStyleImage[] {
  return Array.isArray(raw.images) ? (raw.images as PersonalStyleImage[]) : [];
}

/** Why a draft's pictures cannot be submitted yet, or null. */
function submitRefusal(images: PersonalStyleImage[]): { code: string; message: string } | null {
  if (images.length === 0) return { code: 'NO_IMAGES', message: 'Add at least one picture first' };
  const refused = images.filter((image) => image.check?.verdict === 'reject').length;
  if (refused > 0) {
    return { code: 'IMAGES_REFUSED', message: `Remove the ${refused === 1 ? "picture that can't" : `${refused} pictures that can't`} be used first` };
  }
  return null;
}

export function holdStageOf(raw: Raw): PersonalStyleHoldStage | null {
  return raw.holdStage === 'pictures' || raw.holdStage === 'sample' ? raw.holdStage : null;
}

function countsAgainstLimit(status: PersonalStyleStatus): boolean {
  return status !== 'deleted' && status !== 'rejected';
}

export function personalStyleView(styleId: string, raw: Raw, books: PersonalStyleView['books'] = []): PersonalStyleView {
  const status = statusOf(raw);
  const images = imagesOf(raw);
  const editable = status === 'draft';
  return {
    styleId,
    name: typeof raw.name === 'string' ? raw.name : '',
    status,
    statusLabel: STATUS_LABEL[status],
    statusReason: typeof raw.statusReason === 'string' ? raw.statusReason : null,
    ageFrom: typeof raw.ageFrom === 'number' ? raw.ageFrom : null,
    ageTo: typeof raw.ageTo === 'number' ? raw.ageTo : null,
    images: images.map((image) => {
      const origin = (PERSONAL_IMAGE_ORIGINS as readonly string[]).includes(image.attestation?.origin) ? image.attestation.origin : 'made-it';
      return {
        imageId: image.id,
        origin,
        originLabel: ORIGIN_LABEL[origin],
        sourceUrl: image.source?.sourceUrl ?? null,
        rightsHolder: image.source?.rightsHolder ?? null,
        notes: image.source?.notes ?? null,
        previewPath: `/api/personal-styles/${styleId}/images/${image.id}`,
        check: image.check ? { verdict: image.check.verdict, reasons: image.check.reasons ?? [] } : null,
      };
    }),
    imageCount: images.length,
    maxImages: MAX_PERSONAL_STYLE_IMAGES,
    canAddImages: editable && images.length < MAX_PERSONAL_STYLE_IMAGES,
    canEdit: status !== 'deleted',
    canSubmit: editable && submitRefusal(images) === null,
    samplePath: typeof raw.sampleStoragePath === 'string' && raw.sampleStoragePath ? `/api/personal-styles/${styleId}/sample` : null,
    books,
    createdAt: iso(raw.createdAt),
  };
}

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

async function assertParent(deps: PersonalStyleDeps, user: VerifiedUser): Promise<void> {
  if (!(await deps.enabledFor(user))) throw new NotFoundError('Not found', { code: 'FEATURE_OFF' });
  if (await deps.activeChildPersona(user)) {
    throw new ForbiddenError('Ask a grown-up to manage picture styles', { code: 'PARENT_ONLY' });
  }
}

function styleRef(deps: PersonalStyleDeps, styleId: string) {
  if (!isPersonalStyleId(styleId)) throw new NotFoundError('Style not found', { code: 'STYLE_NOT_FOUND' });
  return deps.db.collection(PERSONAL_STYLES_COLLECTION).doc(styleId);
}

/** The family's own, not deleted Style; anything else is "not found". */
function ownedOrNotFound(user: VerifiedUser, raw: Raw | undefined): Raw {
  if (!raw || raw.ownerUid !== user.uid || statusOf(raw) === 'deleted') {
    throw new NotFoundError('Style not found', { code: 'STYLE_NOT_FOUND' });
  }
  return raw;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/**
 * The family's Books per personal Style, titled from their Story. Only drafts
 * are ever changed through the other functions here, and a draft has never
 * made a Book, so only the reads need this.
 */
async function booksByStyle(deps: PersonalStyleDeps, ownerUid: string): Promise<Map<string, PersonalStyleView['books']>> {
  const bookSnap = await deps.db.collection('books').where('ownerUid', '==', ownerUid).get();
  const books = bookSnap.docs
    .map((doc) => ({ id: doc.id, data: doc.data() ?? {} }))
    .filter(({ data }) => typeof data.styleId === 'string' && isPersonalStyleId(data.styleId))
    .sort((a, b) => (b.data.createdAt?.toMillis?.() ?? 0) - (a.data.createdAt?.toMillis?.() ?? 0));
  const storyIds = [...new Set(books.map(({ data }) => data.storyId).filter((id): id is string => typeof id === 'string' && id.length > 0))];
  const stories = storyIds.length ? await deps.db.getAll(...storyIds.map((id) => deps.db.collection('stories').doc(id))) : [];
  const titles = new Map(stories.map((doc) => [doc.id, typeof doc.data()?.title === 'string' ? (doc.data()!.title as string) : null]));
  const byStyle = new Map<string, PersonalStyleView['books']>();
  for (const { id, data } of books) {
    const list = byStyle.get(data.styleId) ?? [];
    list.push({ bookId: id, title: titles.get(data.storyId) || 'Untitled book', href: `/parent/books/${id}` });
    byStyle.set(data.styleId, list);
  }
  return byStyle;
}

export async function listPersonalStyles(deps: PersonalStyleDeps, user: VerifiedUser): Promise<PersonalStyleListView> {
  await assertParent(deps, user);
  const now = deps.now();
  const [snapshot, books, lots] = await Promise.all([
    deps.db.collection(PERSONAL_STYLES_COLLECTION).where('ownerUid', '==', user.uid).get(),
    booksByStyle(deps, user.uid),
    readLots(deps.db, user.uid, now),
  ]);
  const maxStyles = capacity(lots, 'personal_style_slots', now);
  const styles = snapshot.docs
    .map((doc) => ({ id: doc.id, raw: (doc.data() ?? {}) as Raw }))
    .filter(({ raw }) => statusOf(raw) !== 'deleted')
    .map(({ id, raw }) => personalStyleView(id, raw, books.get(id) ?? []))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const used = styles.filter((style) => countsAgainstLimit(style.status)).length;
  return {
    styles,
    used,
    maxStyles,
    canCreate: used < maxStyles,
    statement: { version: CURRENT_ATTESTATION_VERSION },
    origins: PERSONAL_IMAGE_ORIGINS.map((value) => ({ value, label: ORIGIN_LABEL[value] })),
  };
}

export async function getPersonalStyle(deps: PersonalStyleDeps, user: VerifiedUser, styleId: string): Promise<PersonalStyleView> {
  await assertParent(deps, user);
  const [snapshot, books] = await Promise.all([styleRef(deps, styleId).get(), booksByStyle(deps, user.uid)]);
  return personalStyleView(styleId, ownedOrNotFound(user, snapshot.data()), books.get(styleId) ?? []);
}

/** One picture's file, for its owner only. */
export async function readPersonalStyleImage(
  deps: PersonalStyleDeps,
  user: VerifiedUser,
  styleId: string,
  imageId: string
): Promise<{ data: Buffer; contentType: string }> {
  await assertParent(deps, user);
  const raw = ownedOrNotFound(user, (await styleRef(deps, styleId).get()).data());
  const image = imagesOf(raw).find((entry) => entry.id === imageId);
  if (!image) throw new NotFoundError('Picture not found', { code: 'IMAGE_NOT_FOUND' });
  const file = await deps.files.read(image.storagePath);
  if (!file) throw new NotFoundError('Picture not found', { code: 'IMAGE_NOT_FOUND' });
  return file;
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

export type CreatePersonalStyleInput = { name: string; ageFrom?: number | null; ageTo?: number | null };

function checkAges(ageFrom: number | null | undefined, ageTo: number | null | undefined): void {
  if (ageFrom != null && ageTo != null && ageFrom > ageTo) {
    throw new BadRequestError('The youngest age must not be above the oldest', { code: 'INVALID_AGES' });
  }
}

export async function createPersonalStyle(deps: PersonalStyleDeps, user: VerifiedUser, body: CreatePersonalStyleInput): Promise<PersonalStyleView> {
  await assertParent(deps, user);
  checkAges(body.ageFrom, body.ageTo);
  const styleId = newPersonalStyleId();
  const ref = deps.db.collection(PERSONAL_STYLES_COLLECTION).doc(styleId);
  const now = deps.now();
  const doc = {
    ownerUid: user.uid,
    name: body.name,
    status: 'draft' as const,
    statusReason: null,
    submission: 0,
    stylePrompt: null,
    sampleImageUrl: null,
    ageFrom: body.ageFrom ?? null,
    ageTo: body.ageTo ?? null,
    images: [],
    createdAt: now,
    updatedAt: now,
  };
  // The limit (the family's `personal_style_slots`) is counted and the Style created in one
  // transaction, so two quick taps cannot pass it.
  await deps.db.runTransaction(async (tx) => {
    const existing = await tx.get(deps.db.collection(PERSONAL_STYLES_COLLECTION).where('ownerUid', '==', user.uid));
    const ledger = await readLedgerIn(tx, deps.db, user.uid, now);
    const max = capacity(ledger.lots, 'personal_style_slots', now);
    const used = existing.docs.filter((d) => countsAgainstLimit(statusOf((d.data() ?? {}) as Raw))).length;
    if (used >= max) {
      throw new ConflictError(max === 0 ? 'Your plan has no picture style slots.' : `You can have ${max} picture styles. Delete one to make another.`, {
        code: 'STYLE_LIMIT',
        details: { max },
      });
    }
    tx.create(ref, doc);
  });
  return personalStyleView(styleId, doc);
}

export type UpdatePersonalStyleInput = { name?: string; ageFrom?: number | null; ageTo?: number | null };

export async function updatePersonalStyle(deps: PersonalStyleDeps, user: VerifiedUser, styleId: string, body: UpdatePersonalStyleInput): Promise<PersonalStyleView> {
  await assertParent(deps, user);
  const ref = styleRef(deps, styleId);
  const next = await deps.db.runTransaction(async (tx) => {
    const raw = ownedOrNotFound(user, (await tx.get(ref)).data());
    const merged = {
      name: body.name ?? raw.name,
      ageFrom: body.ageFrom !== undefined ? body.ageFrom : (raw.ageFrom ?? null),
      ageTo: body.ageTo !== undefined ? body.ageTo : (raw.ageTo ?? null),
    };
    checkAges(merged.ageFrom as number | null, merged.ageTo as number | null);
    tx.update(ref, { ...merged, updatedAt: deps.now() });
    return { ...raw, ...merged };
  });
  return personalStyleView(styleId, next);
}

const ALLOWED_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** The type the bytes really are; the data URL's own label is not trusted. */
function sniffType(data: Buffer): string | null {
  if (data.length > 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return 'image/png';
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data.length > 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export function parsePictureDataUrl(dataUrl: string): { contentType: string; data: Buffer } {
  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(dataUrl.trim());
  if (!match) throw new BadRequestError('The picture is not a data URL', { code: 'INVALID_IMAGE' });
  const data = Buffer.from(match[2], 'base64');
  if (data.length === 0) throw new BadRequestError('The picture is empty', { code: 'INVALID_IMAGE' });
  if (data.length > MAX_PERSONAL_IMAGE_BYTES) {
    throw new BadRequestError('The picture is larger than 8 MB', { code: 'IMAGE_TOO_LARGE', details: { maxBytes: MAX_PERSONAL_IMAGE_BYTES } });
  }
  const contentType = sniffType(data);
  if (!contentType || !ALLOWED_TYPES[contentType]) {
    throw new BadRequestError('Use a JPEG, PNG or WebP picture', { code: 'INVALID_IMAGE_TYPE' });
  }
  return { contentType, data };
}

export type AddPersonalStyleImageInput = { dataUrl: string; rights: PersonalImageRightsInput };

export async function addPersonalStyleImage(
  deps: PersonalStyleDeps,
  user: VerifiedUser,
  styleId: string,
  body: AddPersonalStyleImageInput
): Promise<PersonalStyleView> {
  await assertParent(deps, user);
  const ref = styleRef(deps, styleId);
  const before = ownedOrNotFound(user, (await ref.get()).data());
  if (statusOf(before) !== 'draft') throw new ConflictError('Pictures can only be changed while the style is a draft', { code: 'STYLE_NOT_EDITABLE' });
  if (imagesOf(before).length >= MAX_PERSONAL_STYLE_IMAGES) {
    throw new ConflictError(`A style has at most ${MAX_PERSONAL_STYLE_IMAGES} pictures`, { code: 'TOO_MANY_IMAGES', details: { max: MAX_PERSONAL_STYLE_IMAGES } });
  }
  const { contentType, data } = parsePictureDataUrl(body.dataUrl);
  const now = deps.now();
  const imageId = randomUUID();
  const stored = await deps.files.save(personalStyleImagePath(user.uid, styleId, imageId, ALLOWED_TYPES[contentType]), data, contentType, {
    ownerUid: user.uid,
    styleId,
    attestationVersion: body.rights.attestationVersion,
  });
  const image: PersonalStyleImage = { id: imageId, url: stored.url, storagePath: stored.storagePath, uploadedAt: now, ...rightsRecordFor(body.rights, user.uid, now) };

  let next: Raw;
  try {
    next = await deps.db.runTransaction(async (tx) => {
      const raw = ownedOrNotFound(user, (await tx.get(ref)).data());
      const images = imagesOf(raw);
      // Checked again inside the transaction: two uploads at once must not make six.
      if (statusOf(raw) !== 'draft') throw new ConflictError('Pictures can only be changed while the style is a draft', { code: 'STYLE_NOT_EDITABLE' });
      if (images.length >= MAX_PERSONAL_STYLE_IMAGES) {
        throw new ConflictError(`A style has at most ${MAX_PERSONAL_STYLE_IMAGES} pictures`, { code: 'TOO_MANY_IMAGES', details: { max: MAX_PERSONAL_STYLE_IMAGES } });
      }
      const updated = [...images, image];
      tx.update(ref, { images: updated, updatedAt: now });
      return { ...raw, images: updated };
    });
  } catch (error) {
    // The file is not referenced by any document: remove it rather than leave an orphan upload.
    await deps.files.delete(stored.storagePath).catch(() => undefined);
    throw error;
  }
  return personalStyleView(styleId, next);
}

export async function removePersonalStyleImage(deps: PersonalStyleDeps, user: VerifiedUser, styleId: string, imageId: string): Promise<PersonalStyleView> {
  await assertParent(deps, user);
  const ref = styleRef(deps, styleId);
  let removedPath: string | null = null;
  const next = await deps.db.runTransaction(async (tx) => {
    const raw = ownedOrNotFound(user, (await tx.get(ref)).data());
    if (statusOf(raw) !== 'draft') throw new ConflictError('Pictures can only be changed while the style is a draft', { code: 'STYLE_NOT_EDITABLE' });
    const images = imagesOf(raw);
    const removed = images.find((image) => image.id === imageId);
    if (!removed) throw new NotFoundError('Picture not found', { code: 'IMAGE_NOT_FOUND' });
    removedPath = removed.storagePath;
    const updated = images.filter((image) => image.id !== imageId);
    tx.update(ref, { images: updated, updatedAt: deps.now() });
    return { ...raw, images: updated };
  });
  if (removedPath) await deps.files.delete(removedPath).catch((error) => console.warn('[personal-styles] Could not delete a picture file', (error as Error)?.message));
  return personalStyleView(styleId, next);
}

/**
 * The write that deletes a Style, shared by the parent's delete, an admin's
 * removal and a family purge: the file references go and the rights record
 * (who ticked which statement for which picture, no files) stays as evidence
 * if a claim comes later. Returns the files the caller must delete once the
 * write has committed. Books already made keep their pictures; redrawing them
 * is refused (catalog `checkStyle`).
 */
export function deletedStyleUpdate(raw: Raw, now: Date, reason: string, audit: PersonalStyleAuditEntry): { update: Raw; paths: string[] } {
  const images = imagesOf(raw);
  const previous = Array.isArray(raw.audit) ? (raw.audit as PersonalStyleAuditEntry[]) : [];
  const update: Raw = {
    status: 'deleted',
    statusReason: reason,
    deletedAt: now,
    updatedAt: now,
    images: images.map(({ id, source, attestation, uploadedAt }) => ({ id, source, attestation, uploadedAt, url: null, storagePath: null })),
    sampleImageUrl: null,
    sampleStoragePath: null,
    suspendedFrom: null,
    // Any check or make job still running for the old submission stops.
    submission: (typeof raw.submission === 'number' ? raw.submission : 0) + 1,
    audit: [...previous, audit],
  };
  const paths = [...images.map((image) => image.storagePath), raw.sampleStoragePath].filter(
    (path): path is string => typeof path === 'string' && path.length > 0
  );
  return { update, paths };
}

/** Delete files after the write that dropped them; a failure is logged, not thrown. */
export async function deleteFiles(files: PrivateFileStore, paths: string[]): Promise<void> {
  await Promise.all(paths.map((path) => files.delete(path).catch((error) => console.warn('[personal-styles] Could not delete a picture file', (error as Error)?.message))));
}

/** Delete a Style at the parent's request (see `deletedStyleUpdate`). */
export async function deletePersonalStyle(deps: PersonalStyleDeps, user: VerifiedUser, styleId: string): Promise<{ styleId: string; status: 'deleted'; filesDeleted: number }> {
  await assertParent(deps, user);
  const ref = styleRef(deps, styleId);
  const paths = await deps.db.runTransaction(async (tx) => {
    const raw = ownedOrNotFound(user, (await tx.get(ref)).data());
    const now = deps.now();
    const audit: PersonalStyleAuditEntry = { action: 'delete', by: user.uid, role: 'parent', at: now, reason: null, reportId: null };
    const { update, paths } = deletedStyleUpdate(raw, now, 'Deleted by the family', audit);
    tx.update(ref, update as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    return paths;
  });
  await deleteFiles(deps.files, paths);
  return { styleId, status: 'deleted', filesDeleted: paths.length };
}

/**
 * Send a draft to be checked. Every picture is checked (a picture an admin
 * already passed keeps that), then the look is described and a sample drawn;
 * the Style ends `ready`, `held` for an admin, or back in `draft` with a
 * reason on each refused picture. The job is queued in the same transaction
 * as the status change, so a Style is never `checking` with nothing running.
 */
export async function submitPersonalStyle(deps: PersonalStyleDeps, user: VerifiedUser, styleId: string): Promise<PersonalStyleView> {
  await assertParent(deps, user);
  const ref = styleRef(deps, styleId);
  const { next, pending } = await deps.db.runTransaction(async (tx) => {
    const raw = ownedOrNotFound(user, (await tx.get(ref)).data());
    if (statusOf(raw) !== 'draft') throw new ConflictError('Only a draft can be sent for checking', { code: 'STYLE_NOT_EDITABLE' });
    const refusal = submitRefusal(imagesOf(raw));
    if (refusal) throw new ConflictError(refusal.message, { code: refusal.code });
    const submission = (typeof raw.submission === 'number' ? raw.submission : 0) + 1;
    const queued = await deps.runner.enqueueInTransaction(tx, [checkSpec(styleId, user.uid, submission)]);
    const update = { status: 'checking', statusReason: null, holdStage: null, submission, submittedAt: deps.now(), updatedAt: deps.now() };
    tx.update(ref, update);
    return { next: { ...raw, ...update }, pending: queued };
  });
  await pending.dispatch();
  return personalStyleView(styleId, next);
}

/** The sample picture drawn in the Style, for its owner. */
export async function readPersonalStyleSample(deps: PersonalStyleDeps, user: VerifiedUser, styleId: string): Promise<{ data: Buffer; contentType: string }> {
  await assertParent(deps, user);
  const raw = ownedOrNotFound(user, (await styleRef(deps, styleId).get()).data());
  const path = typeof raw.sampleStoragePath === 'string' ? raw.sampleStoragePath : null;
  const file = path ? await deps.files.read(path) : null;
  if (!file) throw new NotFoundError('No sample picture yet', { code: 'SAMPLE_NOT_FOUND' });
  return file;
}
