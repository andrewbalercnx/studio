/**
 * The one definition of a `storyTypes` document.
 *
 * Every reader and writer goes through these schemas: the authoring functions
 * (`src/server/catalog/story-type-authoring.ts`) check what a writer sends
 * against the authored schema, the creation engine reads stored documents
 * through the stored schema (`src/server/creation/story-types.ts`), and the
 * admin page's types are inferred from here. A field the engine does not read
 * has no place in either schema.
 *
 * Two parts:
 * - authored: what a writer or admin writes (name, ages, arc, prompts, the music prompt);
 * - server-owned: what the server stamps or generates (the music track and its
 *   generation status, `lastWrittenBy`, `createdAt`, `updatedAt`). A writer
 *   cannot set these, and replacing a story type keeps them.
 *
 * `strict` objects refuse unknown fields when a writer sends a document; the
 * stored-document reader strips them instead, so a stray field in Firestore
 * never takes a story type away from children.
 */
import { z } from 'zod';

/** Story type ids: lowercase letters, digits, `-` and `_`. */
export const STORY_TYPE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export const STORY_TYPE_STATUSES = ['live', 'draft'] as const;
export const STORY_TYPE_PACINGS = ['slow', 'moderate', 'fast'] as const;
export const STORY_TYPE_TONES = ['gentle', 'playful', 'adventurous', 'calm'] as const;
export const MUSIC_GENERATION_STATUSES = ['idle', 'pending', 'generating', 'ready', 'error'] as const;

const text = (max: number) => z.string().trim().min(1).max(max);
const age = z.number().int().min(0).max(18).nullable();

type Mode = 'strict' | 'strip';
const obj = <T extends z.ZodRawShape>(mode: Mode, shape: T) => (mode === 'strict' ? z.object(shape).strict() : z.object(shape));

function build(mode: Mode) {
  const arcStep = obj(mode, {
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    label: text(80),
    /** What should happen in this step, for the storyteller. */
    guidance: z.string().max(2000).optional(),
    /** A good moment to bring in a new character. */
    suggestsNewCharacter: z.boolean().optional(),
  });

  /** What the story ledger tracks (src/server/creation/ledger.ts): threads the ending must close. */
  const ledger = obj(mode, {
    threadKinds: z
      .array(
        obj(mode, {
          kind: z.string().trim().regex(/^[a-z][a-z -]{0,29}$/, 'a lowercase word or two'),
          meaning: text(200),
          /** Most threads of this kind in the whole story. */
          max: z.number().int().min(1).max(12).optional(),
        })
      )
      .min(1)
      .max(6),
    /** Most threads open at once. */
    maxOpen: z.number().int().min(1).max(12).optional(),
  });

  const promptConfig = obj(mode, {
    roleDefinition: text(4000),
    behaviorRules: z.array(text(600)).max(20).default([]),
    narrativeStyle: z.string().max(600).default(''),
    thematicElements: z.array(text(120)).max(12).default([]),
    pacing: z.enum(STORY_TYPE_PACINGS).default('moderate'),
    emotionalTone: z.enum(STORY_TYPE_TONES).default('gentle'),
    storyBeatInstructions: text(4000),
    endingInstructions: z.string().max(4000).optional(),
    ledger: ledger.optional(),
    /** Generation settings. The model itself is chosen by purpose (ADR-0008), not here. */
    model: obj(mode, {
      temperature: z.number().min(0).max(2).optional(),
      maxOutputTokens: z.number().int().min(256).max(20000).optional(),
    }).default({}),
  });

  const authoredShape = {
    name: text(80),
    shortDescription: text(300),
    status: z.enum(STORY_TYPE_STATUSES).default('draft'),
    ageFrom: age.default(null),
    ageTo: age.default(null),
    arcTemplate: obj(mode, { steps: z.array(arcStep).min(1).max(12) }),
    promptConfig,
    /** The prompt the music service composes this story type's background track from. */
    backgroundMusic: obj(mode, { prompt: text(1000) }).optional(),
  };

  const musicTrack = {
    audioUrl: z.string().nullable().optional(),
    storagePath: z.string().optional(),
    durationMs: z.number().optional(),
    generation: z
      .object({
        status: z.enum(MUSIC_GENERATION_STATUSES),
        lastRunAt: z.unknown().optional(),
        lastCompletedAt: z.unknown().optional(),
        lastErrorMessage: z.string().nullable().optional(),
      })
      .optional(),
  };

  const storedShape = {
    ...authoredShape,
    backgroundMusic: z.object({ prompt: z.string().optional(), ...musicTrack }).optional(),
    /** Who last wrote it: `admin:{uid}` or `writer:{uid}` (`internal-secret` on documents last written by the removed secret route). */
    lastWrittenBy: z.string().optional(),
    createdAt: z.unknown().optional(),
    updatedAt: z.unknown().optional(),
  };

  return { arcStep, ledger, promptConfig, authoredShape, storedShape };
}

type AgeChecked = { ageFrom: number | null; ageTo: number | null; arcTemplate: { steps: Array<{ id: string }> } };
function checkWhole<T extends z.ZodTypeAny>(schema: T) {
  return schema
    .refine((d: AgeChecked) => d.ageFrom === null || d.ageTo === null || d.ageFrom <= d.ageTo, { message: 'ageFrom must not be above ageTo', path: ['ageFrom'] })
    .refine((d: AgeChecked) => new Set(d.arcTemplate.steps.map((s) => s.id)).size === d.arcTemplate.steps.length, { message: 'arc step ids must be unique', path: ['arcTemplate'] });
}

const strictParts = build('strict');
const readParts = build('strip');

/** What a writer sends: the authored fields only, unknown fields refused. */
export const storyTypeAuthoredSchema = checkWhole(z.object(strictParts.authoredShape).strict());

/** A stored document as the engine and the admin page read it (unknown fields dropped). */
export const storyTypeStoredSchema = checkWhole(z.object(readParts.storedShape));

/** The ledger part alone, for readers that only need it. */
export const storyLedgerSchema = readParts.ledger;

export type ArcStep = z.output<typeof strictParts.arcStep>;
export type StoryLedgerConfig = z.output<typeof strictParts.ledger>;
export type StoryTypePromptConfig = z.output<typeof strictParts.promptConfig>;
export type StoryTypeAuthored = z.output<typeof storyTypeAuthoredSchema>;
/** What a writer may send (defaults not yet applied). */
export type StoryTypeAuthoredInput = z.input<typeof storyTypeAuthoredSchema>;
export type StoryTypeStored = z.output<typeof storyTypeStoredSchema>;
/** A stored story type with its document id, as the admin page lists it. */
export type StoryTypeDocument = StoryTypeStored & { id: string };

/** The authored part of a stored document: what a writer edits and sends back whole. */
export function authoredPartOf(doc: StoryTypeStored & { id?: string }): StoryTypeAuthored {
  const { id: _id, lastWrittenBy: _w, createdAt: _c, updatedAt: _u, backgroundMusic, ...rest } = doc;
  return { ...rest, ...(backgroundMusic?.prompt ? { backgroundMusic: { prompt: backgroundMusic.prompt } } : {}) };
}
