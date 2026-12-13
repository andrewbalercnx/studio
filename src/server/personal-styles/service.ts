/**
 * Personal Styles, the parent's side (Sprint 2 of
 * docs/sprints/personal-styles/PLAN.md): make a Style, add up to five
 * pictures each with its rights answer and the ticked statement, remove
 * pictures, rename, delete. Checking and describing the pictures, and
 * making the Style usable, is Sprint 3.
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
import {
  CURRENT_ATTESTATION_VERSION,
  MAX_PERSONAL_STYLE_IMAGES,
  MAX_PERSONAL_STYLES_PER_FAMILY,
  PERSONAL_IMAGE_ORIGINS,
  PERSONAL_STYLE_STATUSES,
  PERSONAL_STYLES_COLLECTION,
  isPersonalStyleId,
  newPersonalStyleId,
  personalStyleImagePath,
  rightsRecordFor,
  type PersonalImageOrigin,
  type PersonalImageRightsInput,
  type PersonalStyleImage,
  type PersonalStyleStatus,
} from '../catalog/personal-styles';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../errors';
import type { VerifiedUser } from '../http/auth';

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

function statusOf(raw: Raw): PersonalStyleStatus {
  return (PERSONAL_STYLE_STATUSES as readonly string[]).includes(raw.status as string) ? (raw.status as PersonalStyleStatus) : 'draft';
}

function imagesOf(raw: Raw): PersonalStyleImage[] {
  return Array.isArray(raw.images) ? (raw.images as PersonalStyleImage[]) : [];
}

function countsAgainstLimit(status: PersonalStyleStatus): boolean {
  return status !== 'deleted' && status !== 'rejected';
}

export function personalStyleView(styleId: string, raw: Raw): PersonalStyleView {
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
      };
    }),
    imageCount: images.length,
    maxImages: MAX_PERSONAL_STYLE_IMAGES,
    canAddImages: editable && images.length < MAX_PERSONAL_STYLE_IMAGES,
    canEdit: status !== 'deleted',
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

export async function listPersonalStyles(deps: PersonalStyleDeps, user: VerifiedUser): Promise<PersonalStyleListView> {
  await assertParent(deps, user);
  const snapshot = await deps.db.collection(PERSONAL_STYLES_COLLECTION).where('ownerUid', '==', user.uid).get();
  const styles = snapshot.docs
    .map((doc) => ({ id: doc.id, raw: (doc.data() ?? {}) as Raw }))
    .filter(({ raw }) => statusOf(raw) !== 'deleted')
    .map(({ id, raw }) => personalStyleView(id, raw))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const used = styles.filter((style) => countsAgainstLimit(style.status)).length;
  return {
    styles,
    used,
    maxStyles: MAX_PERSONAL_STYLES_PER_FAMILY,
    canCreate: used < MAX_PERSONAL_STYLES_PER_FAMILY,
    statement: { version: CURRENT_ATTESTATION_VERSION },
    origins: PERSONAL_IMAGE_ORIGINS.map((value) => ({ value, label: ORIGIN_LABEL[value] })),
  };
}

export async function getPersonalStyle(deps: PersonalStyleDeps, user: VerifiedUser, styleId: string): Promise<PersonalStyleView> {
  await assertParent(deps, user);
  const snapshot = await styleRef(deps, styleId).get();
  return personalStyleView(styleId, ownedOrNotFound(user, snapshot.data()));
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
    stylePrompt: null,
    sampleImageUrl: null,
    ageFrom: body.ageFrom ?? null,
    ageTo: body.ageTo ?? null,
    images: [],
    createdAt: now,
    updatedAt: now,
  };
  // The limit is counted and the Style created in one transaction, so two quick taps cannot pass it.
  await deps.db.runTransaction(async (tx) => {
    const existing = await tx.get(deps.db.collection(PERSONAL_STYLES_COLLECTION).where('ownerUid', '==', user.uid));
    const used = existing.docs.filter((d) => countsAgainstLimit(statusOf((d.data() ?? {}) as Raw))).length;
    if (used >= MAX_PERSONAL_STYLES_PER_FAMILY) {
      throw new ConflictError(`You can have ${MAX_PERSONAL_STYLES_PER_FAMILY} picture styles. Delete one to make another.`, {
        code: 'STYLE_LIMIT',
        details: { max: MAX_PERSONAL_STYLES_PER_FAMILY },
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
 * Delete a Style at the parent's request: the files go at once and the
 * document is kept as `deleted`, holding who ticked which statement for which
 * picture (no files), as evidence if a claim comes later. Books already made
 * keep their pictures; redrawing them is refused (catalog `checkStyle`).
 */
export async function deletePersonalStyle(deps: PersonalStyleDeps, user: VerifiedUser, styleId: string): Promise<{ styleId: string; status: 'deleted'; filesDeleted: number }> {
  await assertParent(deps, user);
  const ref = styleRef(deps, styleId);
  const paths = await deps.db.runTransaction(async (tx) => {
    const raw = ownedOrNotFound(user, (await tx.get(ref)).data());
    const images = imagesOf(raw);
    const now = deps.now();
    tx.update(ref, {
      status: 'deleted',
      statusReason: 'Deleted by the family',
      deletedAt: now,
      updatedAt: now,
      // The rights record stays; the file references go.
      images: images.map(({ id, source, attestation, uploadedAt }) => ({ id, source, attestation, uploadedAt, url: null, storagePath: null })),
    });
    return images.map((image) => image.storagePath).filter((path): path is string => typeof path === 'string' && path.length > 0);
  });
  await Promise.all(paths.map((path) => deps.files.delete(path).catch((error) => console.warn('[personal-styles] Could not delete a picture file', (error as Error)?.message))));
  return { styleId, status: 'deleted', filesDeleted: paths.length };
}
