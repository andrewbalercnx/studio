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
export const CHARACTER_TYPES = ['Family', 'Friend', 'Pet', 'Toy', 'Other'] as const;

const text = (max: number) => z.string().trim().min(1).max(max);
const age = z.number().int().min(0).max(18).nullable();

/**
 * What each ledger field does, in one place: the schema descriptions (which MCP
 * clients see) and the admin editor's help text both read these.
 */
export const LEDGER_HELP = {
  ledger:
    'What the story ledger tracks: the threads (clues, riddles, missing things…) the endings must close. Set it for mysteries, hunts and trails, to cap or fix how many of each there are, or to name them.',
  threadKinds:
    'The kinds of thread this story keeps track of. Without a ledger the engine uses question, problem and promise, with at most 3 open.',
  kind: 'A lowercase word or two, e.g. "clue" or "suspect".',
  meaning: 'What counts as one, as the storyteller and the ledger keeper read it.',
  max: 'Most threads of this kind in the whole story. A beat that adds more is written again once.',
  exactly:
    'This many threads of this kind, no more and no fewer: the storyteller is told how many are still to plant, all of them by the last step. Use instead of max.',
  seeds:
    'Named items of this kind the story must use, e.g. the three missing picnic things. The storyteller plants each by name; any beyond the names it invents. At most the max or exactly count.',
  maxOpen: 'Most threads open at once; at the limit the next beat may open none.',
} as const;

type Mode = 'strict' | 'strip';
const obj = <T extends z.ZodRawShape>(mode: Mode, shape: T) => (mode === 'strict' ? z.object(shape).strict() : z.object(shape));

function build(mode: Mode) {
  const arcStep = obj(mode, {
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).describe('Unique within the arc. Shown to the storyteller as "Arc Step: id (label)".'),
    label: text(80).describe('A short name for the step, shown to the storyteller beside the id.'),
    guidance: z
      .string()
      .max(2000)
      .optional()
      .describe("What must happen in this step. Sent as \"Step Guidance\" in this step's beat prompt only."),
    suggestsNewCharacter: z
      .boolean()
      .optional()
      .describe("true: the engine asks that at least one of this beat's three options brings in a new named character, whom the child can add to the story by choosing it."),
  });

  /** The story type's own characters (src/server/creation/engines/newcomers.ts), cast when the story starts. */
  const character = obj(mode, {
    role: text(80).describe('The part they play, as the arc and rules name it, e.g. "the dance coach" or "the first bandmate". Each role once.'),
    type: z.enum(CHARACTER_TYPES).describe('Family, Friend, Pet, Toy or Other.'),
    look: text(400).describe('What they are and how they look, kept word for word for every picture: kind of person or animal, colours, clothes, anything that must never change.'),
    name: text(40)
      .optional()
      .describe("A fixed name. Leave it out to give them the next name from the story's own list, which changes from story to story (recommended: fixed names repeat across books)."),
  });

  /** What the story ledger tracks (src/server/creation/ledger.ts): threads the ending must close. */
  const threadKindShape = obj(mode, {
    kind: z.string().trim().regex(/^[a-z][a-z -]{0,29}$/, 'a lowercase word or two').describe(LEDGER_HELP.kind),
    meaning: text(200).describe(LEDGER_HELP.meaning),
    max: z.number().int().min(1).max(12).optional().describe(LEDGER_HELP.max),
    exactly: z.number().int().min(1).max(12).optional().describe(LEDGER_HELP.exactly),
    seeds: z.array(text(120)).min(1).max(12).optional().describe(LEDGER_HELP.seeds),
  });
  // Combinations are checked when a writer sends a document; a stored one is read as it is.
  const threadKind =
    mode === 'strict'
      ? threadKindShape.superRefine((k, ctx) => {
          if (k.max !== undefined && k.exactly !== undefined) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['exactly'], message: 'Give max or exactly, not both' });
          }
          const limit = k.exactly ?? k.max;
          if (k.seeds && limit !== undefined && k.seeds.length > limit) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['seeds'], message: `${k.seeds.length} named, more than the ${limit} allowed` });
          }
          if (k.seeds && new Set(k.seeds.map((n) => n.toLowerCase())).size !== k.seeds.length) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['seeds'], message: 'Each named item once' });
          }
        })
      : threadKindShape;
  const ledgerShape = obj(mode, {
    threadKinds: z.array(threadKind).min(1).max(6).describe(LEDGER_HELP.threadKinds),
    maxOpen: z.number().int().min(1).max(12).optional().describe(LEDGER_HELP.maxOpen),
  });
  const ledger =
    mode === 'strict'
      ? ledgerShape.refine((l) => new Set(l.threadKinds.map((k) => k.kind)).size === l.threadKinds.length, {
          message: 'Each thread kind once',
          path: ['threadKinds'],
        })
      : ledgerShape;

  const promptConfig = obj(mode, {
    roleDefinition: text(4000).describe(
      'Who the storyteller is in this story type and what kind of story it tells. Sent first, under "ROLE & IDENTITY", in every beat and ending prompt.'
    ),
    behaviorRules: z
      .array(text(600))
      .max(20)
      .default([])
      .describe(
        'Rules for this story type, sent as bullets under the role in every beat and ending prompt. The engine already adds safety, the child\'s dislikes, reading level, beat length and the three-option format for every story type; do not repeat those.'
      ),
    narrativeStyle: z.string().max(600).default('').describe('How the prose should read. Sent as "Style:" in every beat prompt (not the endings).'),
    thematicElements: z
      .array(text(120))
      .max(12)
      .default([])
      .describe('Themes, sent as bullets under "Themes:" in every beat prompt, beside the child\'s own likes ("Child\'s Inspirations").'),
    pacing: z.enum(STORY_TYPE_PACINGS).default('moderate').describe('Sent as the single word "Pacing: ..." in every beat prompt.'),
    emotionalTone: z.enum(STORY_TYPE_TONES).default('gentle').describe('Sent as the single word "Emotional Tone: ..." in every beat prompt.'),
    storyBeatInstructions: text(4000).describe(
      'How to write each beat, sent last in the narrative guidance of every beat prompt. The engine already asks for one paragraph continuing the story and exactly three options, and sets the paragraph length from the child\'s age.'
    ),
    endingInstructions: z
      .string()
      .max(4000)
      .optional()
      .describe(
        'The task for the endings: replaces the default (three different happy endings, a moment of triumph or warmth for the child). The engine adds that every open ledger thread must be closed and that no one new may appear. The child picks one or types their own; the story is then polished as a whole.'
      ),
    ledger: ledger.optional().describe(LEDGER_HELP.ledger),
    model: obj(mode, {
      temperature: z.number().min(0).max(2).optional().describe('Beats default 0.7; endings default 0.4.'),
      maxOutputTokens: z.number().int().min(256).max(20000).optional().describe('Beats default 10000; endings 2000. Rarely needed.'),
    })
      .default({})
      .describe('Generation settings. The model itself is chosen by the platform, not here.'),
  });

  const authoredShape = {
    name: text(80).describe('What the child taps when choosing a kind of story, and the story type\'s name in every prompt.'),
    shortDescription: text(300).describe(
      'One or two sentences on what this story is. Not shown to the child: sent under the name at the top of every beat, ending and polish prompt.'
    ),
    status: z
      .enum(STORY_TYPE_STATUSES)
      .default('draft')
      .describe('live: offered to children in the age band. draft: hidden. Changed only with set_story_type_status (create always saves a draft).'),
    ageFrom: age.default(null).describe('Youngest age offered it (inclusive); null for no lower bound. Reading level comes from the child\'s own age.'),
    ageTo: age.default(null).describe('Oldest age offered it (inclusive); null for no upper bound.'),
    arcTemplate: obj(mode, {
      steps: z
        .array(arcStep)
        .min(1)
        .max(12)
        .describe('One beat per step, in order: the storyteller writes a paragraph and three options, the child picks or types. After the last step come three endings.'),
    }),
    promptConfig,
    characters: z
      .array(character)
      .max(4)
      .default([])
      .describe(
        "This story type's own characters (a coach, bandmates, a guide): each joins the story's cast when it starts, so the child meets them, the text names them and every picture draws them. The storyteller is told which character plays each role, so arc guidance and rules refer to them by role (\"the dance coach\"), never by a name. Pictures draw only the cast, so a character the guidance or rules ask the storyteller to name or introduce belongs here: listed, it is cast before the first beat with this look; left to the storyteller, it gets a look from a sentence or two and may drift. Anyone else comes in as a new character the storyteller names, or one the child picks."
      ),
    backgroundMusic: obj(mode, {
      prompt: text(1000).describe('What the music service composes the background track from (generate_story_type_music). It loops while the child creates.'),
    }).optional(),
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

  return { arcStep, ledger, promptConfig, character, authoredShape, storedShape };
}

type AgeChecked = { ageFrom: number | null; ageTo: number | null; arcTemplate: { steps: Array<{ id: string }> }; characters: Array<{ role: string }> };
function checkWhole<T extends z.ZodTypeAny>(schema: T) {
  return schema
    .refine((d: AgeChecked) => d.ageFrom === null || d.ageTo === null || d.ageFrom <= d.ageTo, { message: 'ageFrom must not be above ageTo', path: ['ageFrom'] })
    .refine((d: AgeChecked) => new Set(d.arcTemplate.steps.map((s) => s.id)).size === d.arcTemplate.steps.length, { message: 'arc step ids must be unique', path: ['arcTemplate'] })
    .refine((d: AgeChecked) => new Set(d.characters.map((c) => c.role.toLowerCase())).size === d.characters.length, { message: 'each character role once', path: ['characters'] });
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
export type StoryTypeCharacter = z.output<typeof strictParts.character>;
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

/** Thread kinds the engine uses when a story type names none (src/server/creation/ledger.ts). */
export const DEFAULT_LEDGER_CONFIG: StoryLedgerConfig = {
  threadKinds: [
    { kind: 'question', meaning: 'a mystery, riddle or question the story has raised' },
    { kind: 'problem', meaning: 'something that has gone wrong and still needs putting right' },
    { kind: 'promise', meaning: 'something a character set out, promised or needs to do' },
  ],
  maxOpen: 3,
};
