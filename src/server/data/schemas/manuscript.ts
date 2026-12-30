import { z } from 'zod';
import { ownerFields, stampFields } from './common';

/** Manuscript lifecycle (pipeline.md). Narration runs alongside and does not change it. */
export const MANUSCRIPT_STATUSES = ['draft', 'paginating', 'ready', 'failed'] as const;
export const manuscriptStatusSchema = z.enum(MANUSCRIPT_STATUSES);
export type ManuscriptStatus = z.infer<typeof manuscriptStatusSchema>;

/**
 * How a picture keeps to the rest of the book, written by the continuity pass that runs after
 * pagination (`continuity.ts`). Every field is plain prose for the image prompt; '' = not decided.
 */
export const sceneContinuitySchema = z.object({
  /** e.g. "late afternoon, the sun low over the hill"; follows the story's timeline page to page. */
  timeOfDay: z.string().default(''),
  /** e.g. "early autumn, golden leaves on the trees"; normally the same on every page. */
  season: z.string().default(''),
  /** e.g. "clear and still"; changes only where the story text changes it. */
  weather: z.string().default(''),
  /** Direction, colour and source of the light, matching the time of day and weather. */
  lighting: z.string().default(''),
  /** Where the picture looks from, how close and how high, e.g. "close on the tub, low down"; never repeated on consecutive pages at one place. */
  viewpoint: z.string().default(''),
  /** The emotional feel of this picture, following the book's arc, e.g. "hushed and suspenseful". */
  feeling: z.string().default(''),
  /** What this picture must keep from other pages: landmarks, viewpoint, things left behind. */
  notes: z.string().default(''),
});
export type SceneContinuity = z.infer<typeof sceneContinuitySchema>;

/** What a page shows; image prompts are built from `presentCast`, never by scraping text. */
export const sceneSchema = z.object({
  /** Visual description of the setting (the same text for every page at the same `locationKey`). */
  location: z.string(),
  /** castIds of the Story's cast members on this page. */
  presentCast: z.array(z.string().min(1)),
  /** Story-only individuals or groups. No profile IDs or likeness references. */
  supportingFigures: z.array(z.object({label: z.string(), appearance: z.string(), action: z.string()})).optional(),
  /** What happens, with display names (one line per cast member). */
  action: z.string(),
  /** Short stable label for the setting, so pages at one place are drawn alike. */
  locationKey: z.string().default(''),
  /** Lighting, mood and composition notes. */
  mood: z.string().default(''),
  /** `indoor-day`, `outdoor-day`, `indoor-night` or `outdoor-night`: picks the Style's scene reference. */
  tag: z.string().default(''),
  /**
   * Per cast member action, in `presentCast` order. `outfit` is what they wear on this page, from the
   * continuity pass's wardrobe (absent when the pass gave them none, or it failed).
   */
  castActions: z.array(z.object({ castId: z.string().min(1), action: z.string(), outfit: z.string().optional() })).default([]),
  /** Time of day, season, weather, light and cross-page notes; absent on Manuscripts paginated before the pass. */
  continuity: sceneContinuitySchema.optional(),
});
export type Scene = z.infer<typeof sceneSchema>;

/** `manuscripts/{manuscriptId}`: the words of a Story in a Form, split into story pages. */
export const manuscriptSchema = z.object({
  ...ownerFields,
  storyId: z.string().min(1),
  /** Denormalised from the Story so the persona guard can check it without a second read. */
  childId: z.string().min(1),
  /** Form id (`picture_book`, `poem`, ...); the Form declares allowed lengths and densities. */
  form: z.string().min(1),
  readingLevel: z.string().min(1),
  /** Number of story pages (12, 16 or 24 for picture books, ADR-0011). Fixed once created. */
  length: z.number().int().positive(),
  /** Text density id declared by the Form and matched by Layouts. Fixed once created. */
  density: z.string().min(1),
  status: manuscriptStatusSchema,
  narration: z
    .object({
      voiceId: z.string().min(1),
    })
    .nullable()
    .default(null),
  /** Scene notes for the cover illustration, written by `manuscript.paginate`. */
  cover: sceneSchema.nullable().default(null),
  /** Scene notes for the back cover illustration (everyone together, celebrating), from `manuscript.paginate`. */
  backCover: sceneSchema.nullable().default(null),
  /**
   * castId → the outfit each character is introduced in, copied from their first page's
   * `castActions[].outfit` so a cast sheet job need not read every page; drawn on their cast sheet.
   */
  outfits: z.record(z.string(), z.string()).default({}),
  /**
   * The book-wide setting decided by the continuity pass: the season, how time passes, and the one
   * canonical look of each place (locationKey → description). Null when the pass did not run or failed.
   */
  setting: z
    .object({
      season: z.string().default(''),
      timeline: z.string().default(''),
      /** The overall feel of the pictures, e.g. "warm, cosy and gently funny". */
      tone: z.string().default(''),
      /** How the feel changes through the book, by page range. */
      feelingArc: z.string().default(''),
      locations: z.record(z.string(), z.string()).default({}),
    })
    .nullable()
    .default(null),
  /** The Story's title when the Manuscript was paginated (cover text). */
  title: z.string().nullable().default(null),
  ...stampFields,
});
export type Manuscript = z.infer<typeof manuscriptSchema>;


/** `manuscripts/{id}/pages/{n}`: one story page. */
export const manuscriptPageSchema = z.object({
  ...ownerFields,
  /** 1-based page number; also the document id. */
  pageNumber: z.number().int().positive(),
  /** The words a child reads, with display names already resolved. */
  text: z.string(),
  /** What the narrator reads: names spelled as pronounced, audio directions kept. Null = `text`. */
  narrationText: z.string().nullable().default(null),
  scene: sceneSchema,
  narrationUrl: z.string().nullable().default(null),
  ...stampFields,
});
export type ManuscriptPage = z.infer<typeof manuscriptPageSchema>;
