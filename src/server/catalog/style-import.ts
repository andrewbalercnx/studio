/**
 * Creating a Style from public-domain reference images in one call
 * (POST /api/internal/image-styles). Each reference is fetched from its
 * holder, stored under the Style like an admin upload, and saved with its
 * source record (src/lib/image-provenance.ts), so the Style is born with
 * cleared provenance rather than having it recorded afterwards.
 */
import { randomUUID } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { imageSourceInputSchema, provenanceStatus, type ImageSource, type ProvenanceStatus } from '@/lib/image-provenance';
import type { ImageStyleExampleImage } from '@/lib/types';
import { BadRequestError, ConflictError } from '../errors';
import { STYLES_COLLECTION } from './styles';

/** Same cap as the admin upload route: every reference is sent with every picture. */
export const MAX_STYLE_REFERENCES = 5;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export const importStyleBodySchema = z.object({
  /** Document id, e.g. `pd-japanese-woodblock`. */
  styleId: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{2,62}$/, 'styleId must be lowercase letters, digits and hyphens'),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(1000),
  stylePrompt: z.string().trim().min(1).max(2000),
  sampleDescription: z.string().trim().min(1).max(2000),
  ageFrom: z.number().int().min(0).max(18).nullable().default(null),
  ageTo: z.number().int().min(0).max(18).nullable().default(null),
  preferred: z.boolean().default(false),
  images: z
    .array(
      z
        .object({
          /** Direct https URL of the image file at its holder. */
          imageUrl: z.string().trim().url().refine((url) => url.startsWith('https://'), 'imageUrl must be https').optional(),
          /**
           * The file itself as a `data:image/…;base64,` URL, for holders that refuse
           * downloads from our servers. Needs `source.sourceUrl`.
           */
          imageData: z.string().regex(/^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i, 'imageData must be a base64 image data URL').optional(),
          source: imageSourceInputSchema,
        })
        .refine((image) => Boolean(image.imageUrl) !== Boolean(image.imageData), 'Give exactly one of imageUrl or imageData')
        .refine((image) => !image.imageData || Boolean(image.source.sourceUrl), 'imageData needs source.sourceUrl'),
    )
    .min(1)
    .max(MAX_STYLE_REFERENCES),
});

export type ImportStyleBody = z.infer<typeof importStyleBodySchema>;

export type ImportedStyle = {
  styleId: string;
  title: string;
  exampleImages: Array<{ id: string; url: string; sourceUrl: string | null; provenanceStatus: ProvenanceStatus }>;
};

export type StyleImportDeps = {
  db: Firestore;
  fetchImage: (url: string) => Promise<{ buffer: Buffer; mimeType: string }>;
  storeImage: (storagePath: string, buffer: Buffer, mimeType: string) => Promise<string>;
  now?: () => Date;
};

function extensionFromMime(mimeType: string): string {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/jpeg') return 'jpg';
  if (mimeType === 'image/webp') return 'webp';
  if (mimeType === 'image/gif') return 'gif';
  return 'img';
}

function decodeDataUrl(dataUrl: string): { buffer: Buffer; mimeType: string } {
  const comma = dataUrl.indexOf(',');
  const mimeType = dataUrl.slice(5, dataUrl.indexOf(';'));
  return { buffer: Buffer.from(dataUrl.slice(comma + 1), 'base64'), mimeType };
}

function ageRangeLabel(ageFrom: number | null, ageTo: number | null): string {
  if (ageFrom && ageTo) return `${ageFrom}-${ageTo}`;
  if (ageFrom) return `${ageFrom}+`;
  if (ageTo) return `0-${ageTo}`;
  return 'All ages';
}

/**
 * Creates the Style document with its references. Refuses a styleId that
 * already exists, so a repeated call never doubles a Style's images.
 */
export async function importStyle(deps: StyleImportDeps, body: ImportStyleBody, recordedBy: string): Promise<ImportedStyle> {
  const now = deps.now?.() ?? new Date();
  const styleRef = deps.db.collection(STYLES_COLLECTION).doc(body.styleId);
  if ((await styleRef.get()).exists) {
    throw new ConflictError(`Style ${body.styleId} already exists`);
  }

  const exampleImages: ImageStyleExampleImage[] = [];
  for (const [index, image] of body.images.entries()) {
    let fetched: { buffer: Buffer; mimeType: string };
    try {
      fetched = image.imageData ? decodeDataUrl(image.imageData) : await deps.fetchImage(image.imageUrl as string);
    } catch (error) {
      throw new BadRequestError(`Image ${index + 1} could not be fetched: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (!fetched.mimeType.startsWith('image/')) throw new BadRequestError(`Image ${index + 1} is not an image`);
    if (fetched.buffer.length === 0 || fetched.buffer.length > MAX_IMAGE_BYTES) {
      throw new BadRequestError(`Image ${index + 1} is empty or larger than 8 MB`);
    }
    const id = randomUUID();
    const storagePath = `imageStyles/${body.styleId}/examples/${id}.${extensionFromMime(fetched.mimeType)}`;
    const url = await deps.storeImage(storagePath, fetched.buffer, fetched.mimeType);
    const source: ImageSource = {
      ...image.source,
      sourceUrl: image.source.sourceUrl ?? image.imageUrl ?? null,
      recordedAt: now,
      recordedBy,
    };
    exampleImages.push({ id, url, storagePath, uploadedAt: now, source });
  }

  await styleRef.create({
    title: body.title,
    description: body.description,
    ageRange: ageRangeLabel(body.ageFrom, body.ageTo),
    ageFrom: body.ageFrom,
    ageTo: body.ageTo,
    stylePrompt: body.stylePrompt,
    sampleDescription: body.sampleDescription,
    sampleImageUrl: null,
    exampleImages,
    preferred: body.preferred,
    createdAt: now,
    updatedAt: now,
  });

  return {
    styleId: body.styleId,
    title: body.title,
    exampleImages: exampleImages.map((image) => ({
      id: image.id,
      url: image.url,
      sourceUrl: image.source?.sourceUrl ?? null,
      provenanceStatus: provenanceStatus(image.source ?? null),
    })),
  };
}
