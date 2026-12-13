/**
 * Personal Styles: a Style a family makes from its own reference pictures
 * (docs/sprints/personal-styles/PLAN.md).
 *
 * They live in their own collection, `personalStyles`, never in `imageStyles`:
 * `GET /api/imageStyles`, the admin Styles page and the scene-exemplar backfill
 * read every `imageStyles` document, so a family's upload stored there would
 * reach other families and shared tooling by default. Here it is private unless
 * code names it. Ids carry the `ps_` prefix, so a Book's `styleId` says which
 * collection to read and a curated id can never resolve to a family's Style.
 *
 * Reference files are stored without download tokens and referenced by
 * `gs://` URL; only the server reads them (`fetchImageAsDataUri`).
 *
 * Documents are server-written only (Firestore rules). The upload routes that
 * write them arrive in Sprint 2; this module holds the shape, the write-side
 * validation they will use, and the read used by every Book path.
 */
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { imageSourceInputSchema, readImageSource, type ImageLicence, type ImageSource } from '@/lib/image-provenance';

export const PERSONAL_STYLES_COLLECTION = 'personalStyles';
export const PERSONAL_STYLE_ID_PREFIX = 'ps_';
/** Decision 3 (PLAN.md): three personal Styles per family during the beta. */
export const MAX_PERSONAL_STYLES_PER_FAMILY = 3;
/** Same cap as curated Styles: every reference is sent with every picture. */
export const MAX_PERSONAL_STYLE_IMAGES = 5;

/**
 * draft     - being made; pictures can be added and removed
 * checking  - submitted; the pictures are being checked and the Style described
 * ready     - usable for Books
 * held      - a check was unsure; waiting for an admin
 * rejected  - a check or an admin refused it; never usable
 * suspended - stopped after a report or review; Books made with it keep their pictures
 * deleted   - removed by the family; reference files are gone
 */
export const PERSONAL_STYLE_STATUSES = ['draft', 'checking', 'ready', 'held', 'rejected', 'suspended', 'deleted'] as const;
export type PersonalStyleStatus = (typeof PERSONAL_STYLE_STATUSES)[number];

/**
 * The parent's answer to "Where is this picture from?" (DRAFT-TEXTS.md §2).
 * "I found it online" is not an answer the server accepts.
 */
export const PERSONAL_IMAGE_ORIGINS = ['made-it', 'permission', 'bought-licence', 'out-of-copyright'] as const;
export type PersonalImageOrigin = (typeof PERSONAL_IMAGE_ORIGINS)[number];

/** The licence each answer is recorded as in the shared provenance shape (image-provenance.ts). */
export const LICENCE_FOR_ORIGIN: Record<PersonalImageOrigin, ImageLicence> = {
  'made-it': 'own-work',
  permission: 'licensed',
  'bought-licence': 'licensed',
  'out-of-copyright': 'public-domain',
};

/**
 * Version id of the upload statement the parent ticks. Stored with each
 * picture so a later wording change does not change what was agreed.
 * Draft until solicitor sign-off (docs/legal/personal-styles/DRAFT-TEXTS.md).
 */
export const CURRENT_ATTESTATION_VERSION = 'ps-attest-v0-draft';

export type PersonalStyleAttestation = {
  textVersion: string;
  origin: PersonalImageOrigin;
  uid: string;
  acceptedAt: unknown;
};

export type PersonalImageCheck = {
  verdict: 'pass' | 'hold' | 'reject';
  /** Plain words for the parent, one per finding. */
  reasons: string[];
  model: string | null;
  checkedAt: unknown;
  /** The model's one-line description of the picture, for the admin. */
  summary?: string;
  /** Set when an admin decided a held picture; the verdict is then theirs. */
  reviewedBy?: string | null;
  reviewedAt?: unknown;
};

/** Where a held Style is waiting: its uploaded pictures, or the sample drawn from them. */
export type PersonalStyleHoldStage = 'pictures' | 'sample';

/** One admin decision on a held Style, kept on the document. */
export type PersonalStyleReview = {
  stage: PersonalStyleHoldStage;
  decision: 'approve' | 'reject';
  /** Pictures stage: the decision for each held picture. */
  images?: Array<{ imageId: string; decision: 'approve' | 'reject' }>;
  reason: string | null;
  reviewedBy: string;
  reviewedAt: unknown;
};

/**
 * One entry in a Style's audit trail (Sprint 5): every suspend, unsuspend and
 * removal by an admin, and every deletion, with who, when and why. Appended,
 * never rewritten, and kept on the document after its files are gone.
 */
export type PersonalStyleAuditAction = 'suspend' | 'unsuspend' | 'remove' | 'delete' | 'purge';
export type PersonalStyleAuditEntry = {
  action: PersonalStyleAuditAction;
  /** uid of the admin or parent who acted. */
  by: string;
  role: 'admin' | 'parent';
  at: unknown;
  reason: string | null;
  /** The content report that led to it, when there is one. */
  reportId: string | null;
};

export type PersonalStyleImage = {
  id: string;
  /** `gs://bucket/users/{uid}/styles/{styleId}/{imageId}.{ext}`: no download token. */
  url: string;
  storagePath: string;
  uploadedAt: unknown;
  source: ImageSource;
  attestation: PersonalStyleAttestation;
  /** Set by the check job (personalStyle.check); absent until the Style is submitted. */
  check?: PersonalImageCheck | null;
};

export type PersonalStyleDocument = {
  ownerUid: string;
  name: string;
  status: PersonalStyleStatus;
  /** Written by the describe step (personalStyle.make); empty until the Style is made. */
  stylePrompt: string | null;
  sampleImageUrl: string | null;
  ageFrom: number | null;
  ageTo: number | null;
  images: PersonalStyleImage[];
  /** Why it is held, rejected or suspended, for the parent and the admin. */
  statusReason: string | null;
  /** Counts submits; each check or make job carries it and stops if it has moved on. */
  submission: number;
  holdStage?: PersonalStyleHoldStage | null;
  /** Private file behind `sampleImageUrl`, and the check of that sample. */
  sampleStoragePath?: string | null;
  sampleCheck?: PersonalImageCheck | null;
  readyAt?: unknown;
  reviews?: PersonalStyleReview[];
  /** Status before a suspension, so unsuspending can restore it. */
  suspendedFrom?: PersonalStyleStatus | null;
  audit?: PersonalStyleAuditEntry[];
  createdAt: unknown;
  updatedAt: unknown;
};

export function isPersonalStyleId(styleId: string): boolean {
  return styleId.startsWith(PERSONAL_STYLE_ID_PREFIX);
}

export function newPersonalStyleId(): string {
  return `${PERSONAL_STYLE_ID_PREFIX}${randomBytes(10).toString('hex')}`;
}

/** Storage path of one reference: under the family's own folder, beside their children's photos. */
export function personalStyleImagePath(ownerUid: string, styleId: string, imageId: string, extension: string): string {
  return `users/${ownerUid}/styles/${styleId}/${imageId}.${extension}`;
}

/** Request shape for one picture's rights record (Sprint 2 upload route). */
export const personalImageRightsInputSchema = z.object({
  origin: z.enum(PERSONAL_IMAGE_ORIGINS, {
    errorMap: () => ({ message: 'Say where the picture is from: made-it, permission, bought-licence or out-of-copyright' }),
  }),
  /** The statement version the parent saw; must be the current one. */
  attestationVersion: z.literal(CURRENT_ATTESTATION_VERSION, {
    errorMap: () => ({ message: 'The upload statement has changed; reload and tick it again' }),
  }),
  /** The tick box: must be true. */
  attested: z.literal(true, { errorMap: () => ({ message: 'Tick the statement to upload this picture' }) }),
  source: imageSourceInputSchema.pick({ sourceUrl: true, rightsHolder: true, notes: true }).default({}),
});

export type PersonalImageRightsInput = z.infer<typeof personalImageRightsInputSchema>;

/** The `source` and `attestation` a picture is stored with, from a validated request. */
export function rightsRecordFor(
  input: PersonalImageRightsInput,
  uid: string,
  now: unknown
): { source: ImageSource; attestation: PersonalStyleAttestation } {
  return {
    source: {
      sourceUrl: input.source.sourceUrl ?? null,
      licence: LICENCE_FOR_ORIGIN[input.origin],
      rightsHolder: input.source.rightsHolder ?? null,
      attribution: null,
      notes: input.source.notes ?? null,
      recordedAt: now,
      recordedBy: uid,
    },
    attestation: { textVersion: input.attestationVersion, origin: input.origin, uid, acceptedAt: now },
  };
}

const storedImageSchema = z
  .object({
    id: z.string().min(1),
    url: z.string().min(1),
    storagePath: z.string().min(1),
    source: z.unknown(),
    attestation: z
      .object({ textVersion: z.string().min(1), origin: z.enum(PERSONAL_IMAGE_ORIGINS), uid: z.string().min(1) })
      .passthrough(),
    check: z.object({ verdict: z.enum(['pass', 'hold', 'reject']) }).passthrough().nullish(),
  })
  .passthrough();

const storedStyleSchema = z
  .object({
    ownerUid: z.string().min(1),
    name: z.string().optional(),
    status: z.enum(PERSONAL_STYLE_STATUSES),
    stylePrompt: z.string().nullish(),
    sampleImageUrl: z.string().nullish(),
    images: z.array(z.unknown()).optional(),
  })
  .passthrough();

export type PersonalStyleRead = {
  styleId: string;
  ownerUid: string;
  name: string;
  status: PersonalStyleStatus;
  stylePrompt: string | null;
  sampleImageUrl: string | null;
  /** Only pictures with a full rights record; a picture without one is never sent to a model. */
  images: Array<{ id: string; url: string; source: ImageSource; checkVerdict: PersonalImageCheck['verdict'] | null }>;
};

/** Parse a stored personal Style; null when its owner or status is unreadable. */
export function personalStyleFromDocument(styleId: string, raw: unknown): PersonalStyleRead | null {
  const parsed = storedStyleSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    console.error(`[catalog] personal Style ${styleId} is malformed`, parsed.error.issues);
    return null;
  }
  const doc = parsed.data;
  const images: PersonalStyleRead['images'] = [];
  for (const entry of doc.images ?? []) {
    const image = storedImageSchema.safeParse(entry);
    if (!image.success) continue;
    const source = readImageSource(image.data.source);
    if (!source) continue;
    images.push({ id: image.data.id, url: image.data.url, source, checkVerdict: image.data.check?.verdict ?? null });
  }
  return {
    styleId,
    ownerUid: doc.ownerUid,
    name: doc.name?.trim() || 'My style',
    status: doc.status,
    stylePrompt: doc.stylePrompt?.trim() || null,
    sampleImageUrl: doc.sampleImageUrl || null,
    images,
  };
}

/**
 * Why a personal Style cannot be used for a Book now, or null when it can.
 * Not found and another family's Style give the same answer, so a family
 * cannot learn that someone else's Style exists.
 */
export type PersonalStyleRefusal = 'STYLE_NOT_FOUND' | 'STYLE_NOT_READY' | 'STYLE_SUSPENDED' | 'STYLE_DELETED';

export function personalStyleRefusal(style: PersonalStyleRead | null, ownerUid: string | null): PersonalStyleRefusal | null {
  if (!style || !ownerUid || style.ownerUid !== ownerUid) return 'STYLE_NOT_FOUND';
  switch (style.status) {
    case 'ready':
      break;
    case 'suspended':
      return 'STYLE_SUSPENDED';
    case 'deleted':
      return 'STYLE_DELETED';
    case 'rejected':
      return 'STYLE_NOT_FOUND';
    default:
      return 'STYLE_NOT_READY';
  }
  // Ready but nothing to draw from: treat as not ready rather than draw an unguided picture.
  if (!style.stylePrompt || usableImages(style).length === 0) return 'STYLE_NOT_READY';
  return null;
}

/** Pictures that may be sent to a model: a rights record and no failed check. */
export function usableImages(style: PersonalStyleRead): string[] {
  return style.images.filter((image) => image.checkVerdict !== 'reject' && image.checkVerdict !== 'hold').map((image) => image.url);
}
