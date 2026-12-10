/**
 * Story type authoring for automated callers (`/api/internal/story-types`):
 * the same `storyTypes` documents the admin page edits, written whole from one
 * JSON document instead of 25 form fields. Used by Claude sessions holding
 * `INTERNAL_API_SECRET`, and open to admins.
 *
 * Guards, because these documents are live content children read:
 * - the body is checked against the shape the adventure engine reads
 *   (`story-types.ts`), stricter than the admin page's free-form catalog writes;
 * - an existing story type is replaced only when the caller says `replace: true`,
 *   and its previous version is kept in `storyTypes/{id}/history` first;
 * - there is no delete: retiring a type is a status change (`draft`).
 */
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { BadRequestError, ConflictError, NotFoundError } from '../errors';
import { STORY_TYPES_COLLECTION, storyTypeFromDocument } from '../creation/story-types';

export const STORY_TYPE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

const text = (max: number) => z.string().trim().min(1).max(max);
const age = z.number().int().min(0).max(18).nullable();

const arcStepSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    label: text(80),
    guidance: z.string().max(2000).optional(),
    suggestsNewCharacter: z.boolean().optional(),
  })
  .strict();

const promptConfigSchema = z
  .object({
    roleDefinition: text(4000),
    behaviorRules: z.array(text(600)).max(20).default([]),
    narrativeStyle: z.string().max(600).default(''),
    thematicElements: z.array(text(120)).max(12).default([]),
    pacing: z.enum(['slow', 'moderate', 'fast']).default('moderate'),
    emotionalTone: z.enum(['gentle', 'playful', 'adventurous', 'calm']).default('gentle'),
    warmupInstructions: z.string().max(4000).optional(),
    storyBeatInstructions: text(4000),
    endingInstructions: z.string().max(4000).optional(),
    /** Thread kinds the story ledger tracks, with limits (src/server/creation/ledger.ts). */
    ledger: z
      .object({
        threadKinds: z
          .array(
            z
              .object({
                kind: z.string().trim().regex(/^[a-z][a-z -]{0,29}$/, 'a lowercase word or two'),
                meaning: text(200),
                max: z.number().int().min(1).max(12).optional(),
              })
              .strict()
          )
          .min(1)
          .max(6),
        maxOpen: z.number().int().min(1).max(12).optional(),
      })
      .strict()
      .optional(),
    model: z
      .object({
        name: z.string().max(120).default(''),
        temperature: z.number().min(0).max(2).optional(),
        maxOutputTokens: z.number().int().min(256).max(20000).optional(),
      })
      .strict()
      .default({ name: '' }),
  })
  .strict();

/** A `storyTypes` document as written by this route (the id is in the path). */
export const storyTypeDocSchema = z
  .object({
    name: text(80),
    shortDescription: text(300),
    status: z.enum(['live', 'draft']).default('draft'),
    ageFrom: age.default(null),
    ageTo: age.default(null),
    tags: z.array(text(40)).max(12).default([]),
    arcTemplate: z.object({ steps: z.array(arcStepSchema).min(1).max(12) }).strict(),
    promptConfig: promptConfigSchema,
  })
  .strict()
  .refine((d) => d.ageFrom === null || d.ageTo === null || d.ageFrom <= d.ageTo, { message: 'ageFrom must not be above ageTo', path: ['ageFrom'] })
  .refine((d) => new Set(d.arcTemplate.steps.map((s) => s.id)).size === d.arcTemplate.steps.length, { message: 'arc step ids must be unique', path: ['arcTemplate'] });
export type StoryTypeDoc = z.output<typeof storyTypeDocSchema>;

export const putStoryTypeBodySchema = z
  .object({
    storyType: z.record(z.unknown()),
    /** Required to overwrite an existing story type; its previous version goes to history. */
    replace: z.boolean().default(false),
  })
  .strict();

export const patchStoryTypeBodySchema = z
  .object({
    status: z.enum(['live', 'draft']).optional(),
    ageFrom: age.optional(),
    ageTo: age.optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to change' });

export type StoryTypeSummary = {
  id: string;
  name: string;
  status: 'live' | 'draft';
  ageFrom: number | null;
  ageTo: number | null;
  steps: number;
  hasPromptConfig: boolean;
};

function summary(id: string, raw: Record<string, unknown>): StoryTypeSummary {
  const parsed = storyTypeFromDocument(id, raw);
  return {
    id,
    name: parsed.name,
    status: parsed.status,
    ageFrom: parsed.ageFrom,
    ageTo: parsed.ageTo,
    steps: parsed.arcSteps.length,
    hasPromptConfig: parsed.promptConfig !== null,
  };
}

/** Accepts an id-less body or one whose `id` matches the path (as the files in docs/ carry it). */
export function parseStoryTypeDoc(id: string, raw: Record<string, unknown>): StoryTypeDoc {
  const { id: bodyId, createdAt: _c, updatedAt: _u, ...rest } = raw;
  if (bodyId !== undefined && bodyId !== id) throw new ConflictError('The body id does not match the path', { code: 'ID_MISMATCH' });
  const parsed = storyTypeDocSchema.safeParse(rest);
  if (!parsed.success) throw BadRequestErrorWithIssues(parsed.error.issues);
  return parsed.data;
}

function BadRequestErrorWithIssues(issues: z.ZodIssue[] | Array<{ code: string; message: string; path: string[] }>): BadRequestError {
  return new BadRequestError('Invalid story type', { code: 'INVALID_STORY_TYPE', details: issues });
}

export async function listStoryTypeSummaries(db: Firestore): Promise<StoryTypeSummary[]> {
  const snapshot = await db.collection(STORY_TYPES_COLLECTION).get();
  return snapshot.docs
    .map((doc) => summary(doc.id, doc.data()))
    .sort((a, b) => (a.ageFrom ?? 0) - (b.ageFrom ?? 0) || a.name.localeCompare(b.name));
}

export async function readStoryType(db: Firestore, id: string): Promise<Record<string, unknown> & { id: string }> {
  const doc = await db.collection(STORY_TYPES_COLLECTION).doc(id).get();
  if (!doc.exists) throw new NotFoundError('Story type not found', { code: 'STORY_TYPE_NOT_FOUND' });
  return { id, ...doc.data() };
}

export async function putStoryType(
  db: Firestore,
  id: string,
  body: z.output<typeof putStoryTypeBodySchema>,
  author: string
): Promise<{ id: string; created: boolean; summary: StoryTypeSummary }> {
  const doc = parseStoryTypeDoc(id, body.storyType);
  const ref = db.collection(STORY_TYPES_COLLECTION).doc(id);
  const created = await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (existing.exists && !body.replace) {
      throw new ConflictError('A story type with this id already exists; send replace: true to overwrite it', { code: 'STORY_TYPE_EXISTS' });
    }
    if (existing.exists) {
      tx.set(ref.collection('history').doc(), { ...existing.data(), replacedAt: FieldValue.serverTimestamp(), replacedBy: author });
    }
    tx.set(ref, {
      ...doc,
      createdAt: existing.exists ? (existing.get('createdAt') ?? FieldValue.serverTimestamp()) : FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      lastWrittenBy: author,
    });
    return !existing.exists;
  });
  return { id, created, summary: summary(id, doc as unknown as Record<string, unknown>) };
}

export async function patchStoryType(
  db: Firestore,
  id: string,
  body: z.output<typeof patchStoryTypeBodySchema>,
  author: string
): Promise<{ id: string; summary: StoryTypeSummary }> {
  const ref = db.collection(STORY_TYPES_COLLECTION).doc(id);
  const next = await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    if (!existing.exists) throw new NotFoundError('Story type not found', { code: 'STORY_TYPE_NOT_FOUND' });
    const merged = { ...existing.data(), ...body };
    const from = (merged.ageFrom as number | null | undefined) ?? null;
    const to = (merged.ageTo as number | null | undefined) ?? null;
    if (from !== null && to !== null && from > to) throw BadRequestErrorWithIssues([{ code: 'custom', message: 'ageFrom must not be above ageTo', path: ['ageFrom'] }]);
    if (body.status === 'live') {
      const parsed = storyTypeFromDocument(id, merged);
      if (parsed.arcSteps.length === 0 || !parsed.promptConfig) {
        throw new ConflictError('A story type needs arc steps and a prompt config before it can go live', { code: 'STORY_TYPE_INCOMPLETE' });
      }
    }
    tx.update(ref, { ...body, updatedAt: FieldValue.serverTimestamp(), lastWrittenBy: author });
    return merged;
  });
  return { id, summary: summary(id, next) };
}
