/**
 * Provenance of curated reference images (imageStyles.exampleImages[].source).
 *
 * Style example images are collected by hand, often from the internet, and are
 * sent to the image model as visual references. Each one records where it came
 * from and on what terms, so images whose rights we cannot show can be found and
 * dropped. The status is computed here, on the server, and returned to clients
 * (Server-First principle); the admin UI only renders it.
 */
import { z } from 'zod';

export const IMAGE_LICENCES = [
  'unknown',
  'public-domain',
  'cc0',
  'cc-by',
  'cc-by-sa',
  'cc-by-nc',
  'licensed',
  'own-work',
  'all-rights-reserved',
] as const;

export type ImageLicence = (typeof IMAGE_LICENCES)[number];

export const IMAGE_LICENCE_LABELS: Record<ImageLicence, string> = {
  unknown: 'Unknown',
  'public-domain': 'Public domain',
  cc0: 'CC0 (no rights reserved)',
  'cc-by': 'CC BY (attribution)',
  'cc-by-sa': 'CC BY-SA (attribution, share-alike)',
  'cc-by-nc': 'CC BY-NC (non-commercial only)',
  licensed: 'Licensed or permission granted',
  'own-work': 'Own work or commissioned',
  'all-rights-reserved': 'All rights reserved',
};

/** Licences that need a credit line before the image counts as cleared. */
const NEEDS_ATTRIBUTION: ReadonlySet<ImageLicence> = new Set(['cc-by', 'cc-by-sa']);
/** Licences that do not allow a commercial product to use the image. */
const RESTRICTED: ReadonlySet<ImageLicence> = new Set(['cc-by-nc', 'all-rights-reserved']);

export type ImageSource = {
  /** The page the image was found on (or the image URL it was fetched from). */
  sourceUrl: string | null;
  licence: ImageLicence;
  /** Who owns the rights: artist, museum, stock library. */
  rightsHolder: string | null;
  /** Credit line the licence requires, e.g. "Photo by X, CC BY 4.0". */
  attribution: string | null;
  notes: string | null;
  recordedAt?: unknown;
  recordedBy?: string | null;
};

/**
 * missing    - nothing recorded: we cannot say where the image came from
 * unverified - partly recorded: no licence, no source page, or a CC BY image without its credit line
 * restricted - recorded, and the licence does not allow commercial use
 * cleared    - recorded, with a licence that allows use
 */
export type ProvenanceStatus = 'missing' | 'unverified' | 'restricted' | 'cleared';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

/** Request shape for writing a source (upload and update routes). */
export const imageSourceInputSchema = z.object({
  sourceUrl: optionalText(2000).refine((value) => value === null || /^https?:\/\//i.test(value), {
    message: 'sourceUrl must be an http(s) URL',
  }),
  licence: z.enum(IMAGE_LICENCES).default('unknown'),
  rightsHolder: optionalText(300),
  attribution: optionalText(500),
  notes: optionalText(2000),
});

export type ImageSourceInput = z.infer<typeof imageSourceInputSchema>;

/** Reads a stored source leniently: old images have none, and bad values count as unknown. */
export function readImageSource(raw: unknown): ImageSource | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const text = (field: unknown) => (typeof field === 'string' && field.trim() ? field.trim() : null);
  const licence = (IMAGE_LICENCES as readonly string[]).includes(value.licence as string)
    ? (value.licence as ImageLicence)
    : 'unknown';
  return {
    sourceUrl: text(value.sourceUrl),
    licence,
    rightsHolder: text(value.rightsHolder),
    attribution: text(value.attribution),
    notes: text(value.notes),
    recordedAt: value.recordedAt ?? null,
    recordedBy: text(value.recordedBy),
  };
}

export function provenanceStatus(source: ImageSource | null): ProvenanceStatus {
  if (!source) return 'missing';
  const { sourceUrl, licence, rightsHolder, attribution } = source;
  if (!sourceUrl && licence === 'unknown' && !rightsHolder) return 'missing';
  if (RESTRICTED.has(licence)) return 'restricted';
  if (licence === 'unknown') return 'unverified';
  if (NEEDS_ATTRIBUTION.has(licence) && !attribution) return 'unverified';
  if (licence !== 'own-work' && !sourceUrl) return 'unverified';
  return 'cleared';
}

export const PROVENANCE_STATUS_ORDER: ProvenanceStatus[] = ['missing', 'restricted', 'unverified', 'cleared'];

/** Response shapes of GET /api/imageStyles/provenance. */
export type ProvenanceCounts = Record<ProvenanceStatus, number> & { total: number };

export type AuditedExampleImage = {
  id: string;
  url: string;
  uploadedAt: unknown;
  source: ImageSource | null;
  provenanceStatus: ProvenanceStatus;
};

export type StyleProvenance = {
  styleId: string;
  title: string;
  counts: ProvenanceCounts;
  images: AuditedExampleImage[];
};

export type ProvenanceAudit = {
  summary: ProvenanceCounts;
  styles: StyleProvenance[];
};
