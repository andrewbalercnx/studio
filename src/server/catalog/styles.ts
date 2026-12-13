/**
 * Style: how a Book looks (domain-model.md "Configuration").
 *
 * Target collection `styles/{styleId}`; read for now from today's curated
 * `imageStyles` documents:
 *
 *   imageStyles.title                    → Style.name
 *   imageStyles.stylePrompt              → Style.prompt
 *   imageStyles.exampleImages[].url      → Style.exampleImages
 *   imageStyles.sampleImageUrl           → Style.sampleImageUrl
 *   imageStyles.sceneExemplars[tag]      → Style.sceneReferences[tag] (only entries with status `ready`)
 */
import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  isPersonalStyleId,
  PERSONAL_STYLES_COLLECTION,
  personalStyleFromDocument,
  personalStyleRefusal,
  usableImages,
  type PersonalStyleRefusal,
} from './personal-styles';

export type Style = {
  styleId: string;
  /** `curated`: Storypic's own (`imageStyles`); `personal`: one family's (`personalStyles`). */
  kind: 'curated' | 'personal';
  name: string;
  /** The art-style prompt every image in a Book of this Style uses. */
  prompt: string;
  exampleImages: string[];
  sampleImageUrl: string | null;
  /** Scene reference images by scene tag (`indoor-day`, …). */
  sceneReferences: Record<string, string>;
};

const styleDocSchema = z
  .object({
    title: z.string().optional(),
    stylePrompt: z.string().optional(),
    exampleImages: z.array(z.object({ url: z.string().optional() }).passthrough()).optional(),
    sampleImageUrl: z.string().nullable().optional(),
    sceneExemplars: z
      .record(z.object({ imageUrl: z.string().nullable().optional(), status: z.string().optional() }).passthrough())
      .optional(),
  })
  .passthrough();

export function styleFromDocument(styleId: string, raw: unknown): Style | null {
  const parsed = styleDocSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    console.error(`[catalog] Style ${styleId} is malformed`, parsed.error.issues);
    return null;
  }
  const doc = parsed.data;
  const prompt = doc.stylePrompt?.trim();
  if (!prompt) return null;
  const sceneReferences: Record<string, string> = {};
  for (const [tag, entry] of Object.entries(doc.sceneExemplars ?? {})) {
    if (entry.status === 'ready' && entry.imageUrl) sceneReferences[tag] = entry.imageUrl;
  }
  return {
    styleId,
    kind: 'curated',
    name: doc.title ?? styleId,
    prompt,
    exampleImages: (doc.exampleImages ?? []).map((image) => image.url).filter((url): url is string => !!url),
    sampleImageUrl: doc.sampleImageUrl || null,
    sceneReferences,
  };
}

/** Today's collection holding Styles. */
export const STYLES_COLLECTION = 'imageStyles';

export type StyleCheck = { ok: true; style: Style } | { ok: false; code: PersonalStyleRefusal };

/**
 * The Style a Book owned by `ownerUid` may use. Curated Styles are open to
 * every family; a personal Style (`ps_…`) only to its own family, and only
 * while it is `ready` (personal-styles.ts). Every Book path (create, cast
 * sheets, page art, print art) reads its Style here, so a suspended or deleted
 * personal Style stops all of them at once.
 */
export async function checkStyle(db: Firestore, styleId: string, ownerUid: string | null): Promise<StyleCheck> {
  if (!styleId) return { ok: false, code: 'STYLE_NOT_FOUND' };
  if (isPersonalStyleId(styleId)) {
    const snapshot = await db.collection(PERSONAL_STYLES_COLLECTION).doc(styleId).get();
    const personal = snapshot.exists ? personalStyleFromDocument(snapshot.id, snapshot.data()) : null;
    const refusal = personalStyleRefusal(personal, ownerUid);
    if (refusal || !personal) return { ok: false, code: refusal ?? 'STYLE_NOT_FOUND' };
    return {
      ok: true,
      style: {
        styleId: personal.styleId,
        kind: 'personal',
        name: personal.name,
        prompt: personal.stylePrompt as string,
        exampleImages: usableImages(personal),
        sampleImageUrl: personal.sampleImageUrl,
        sceneReferences: {},
      },
    };
  }
  const snapshot = await db.collection(STYLES_COLLECTION).doc(styleId).get();
  const style = snapshot.exists ? styleFromDocument(snapshot.id, snapshot.data()) : null;
  return style ? { ok: true, style } : { ok: false, code: 'STYLE_NOT_FOUND' };
}

/**
 * Whether a finished Book may be prepared for print or ordered, given its
 * Style. Only a suspended personal Style stops it (objective 4: a takedown
 * stops prints in one action). A deleted one does not: the family asked us to
 * delete their pictures, and the Book's own pictures are all that print uses.
 */
export async function stylePrintRefusal(db: Firestore, styleId: string): Promise<'STYLE_SUSPENDED' | null> {
  if (!isPersonalStyleId(styleId)) return null;
  const snapshot = await db.collection(PERSONAL_STYLES_COLLECTION).doc(styleId).get();
  return snapshot.data()?.status === 'suspended' ? 'STYLE_SUSPENDED' : null;
}

export const STYLE_SUSPENDED_MESSAGE = "This book's picture style is paused while we look into it, so it can't be printed for now";

/** `checkStyle` without the reason: the Style, or null when this owner cannot use it. */
export async function loadStyle(db: Firestore, styleId: string, ownerUid: string | null): Promise<Style | null> {
  const result = await checkStyle(db, styleId, ownerUid);
  return result.ok ? result.style : null;
}

/**
 * Style reference images for one picture, in today's priority order
 * (story-image-flow): the scene reference for the page's tag, else the
 * uploaded example images, else the generated sample.
 */
export function styleReferencesFor(style: Style, sceneTag?: string | null): string[] {
  if (sceneTag && style.sceneReferences[sceneTag]) return [style.sceneReferences[sceneTag]];
  if (style.exampleImages.length > 0) return style.exampleImages;
  return style.sampleImageUrl ? [style.sampleImageUrl] : [];
}

/** Reference images for a cast sheet (story-exemplar-generation-flow): examples, else the sample. */
export function styleExamplesFor(style: Style): string[] {
  if (style.exampleImages.length > 0) return style.exampleImages;
  return style.sampleImageUrl ? [style.sampleImageUrl] : [];
}
