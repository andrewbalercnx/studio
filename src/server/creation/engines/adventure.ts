/**
 * `adventure` — Choose Your Adventure (port of today's beat engine:
 * src/ai/flows/story-beat-flow.ts + ending-flow.ts + story-text-compile-flow.ts,
 * with the former prompt builders in src/lib/prompt-builders).
 *
 *   start           pick a StoryType (unless one was given at creation)   → choice
 *   choice          story type → beat for arc step 0                       → choice (A–C)
 *   choice          advance the arc; next beat, or after the last step     → three endings (A–C)
 *   choice          an ending → the beats + ending polished into one story → done
 *
 * The arc position, world state (who is present, where) and the beats live in
 * `modeState`; the browser no longer advances `arcStepIndex` or writes the
 * transcript. Beat options may introduce a character (created with the turn)
 * or point at an existing one. StoryType `promptConfig` drives the prompts as
 * today; its `model.name` is not honoured (ADR-0008: creation.text), its
 * temperature and token limit are. A StoryType without `promptConfig` uses the
 * shared storyteller message (today's legacy `promptConfigs` fallback is retired).
 *
 * Each beat also reads the story ledger (../ledger.ts): characters, things that
 * matter and open threads; a second call (`adventure.ledger`) records what the
 * beat added. The endings must close every open
 * thread, and the compile checks the polished story against the ledger.
 *
 * modeState: { phase, storyTypeId, arcStepIndex, worldState, ledger, lastOptions, endings }.
 * The endings are checked for newcomers (`adventure.newcomers`) and written once more if any.
 */
import { z } from 'zod';
import type { MessageData } from 'genkit';
import type { ArcStep, StoryTypePromptConfig } from '@/lib/story-type-schema';
import { compilePromptConfig } from '../../config/definitions';
import { ConflictError } from '../../errors';
import { castReference, displayText, formatStoryContext, normalizeText, storyRuleLines, type StoryContext } from '../context';
import type { ChildInput, CreationModeEngine, Done, EngineDeps, NewCastMember, Turn } from '../engine';
import type { StoryTypeConfig } from '../story-types';
import { applyLedgerUpdate, DEFAULT_LEDGER_CONFIG, kindsOverLimit, overLimitRetryRule, ledgerBeatSection, ledgerCompileSection, ledgerEndingSection, ledgerOf, ledgerRecordPrompt, ledgerUpdateSchema, endingsWithNewcomers, newcomerCheckPrompt, newcomerCheckSchema, newcomerRetryRule, type LedgerUpdate, type StoryLedger } from '../ledger';
import { beatLengthGuidance, storyLength } from '../reading';
import { castToken, extractCastIds, toCastTokenPrompt, tokenizeNames } from '../tokens';
import { introduceFromOption } from './freeplay';
import { castNewcomers, castStoryTypeCharacters, NEW_CHARACTERS_RULE, newCharactersSchema, storyTypeCastSection, type StoryTypeCast } from './newcomers';
import { addExistingToCast, ageWords, chosenOption, generate, inputNotExpected, turnWords, withPrefix } from './shared';

/** Ported from the former src/lib/schemas/story-beat-output.ts. */
const beatOptionSchema = z.object({
  id: z.string().describe("A single uppercase letter: 'A', 'B', or 'C'"),
  text: z.string().describe('A short, child-friendly choice for what happens next'),
  introducesCharacter: z.boolean().optional().describe('Set to true if this option introduces a new character'),
  newCharacterName: z.string().optional().describe("The character's name: one of the names in the story rules, or the name the child gave."),
  newCharacterLabel: z.string().optional().describe("A descriptive phrase (e.g., 'a friendly squirrel who loves acorns')"),
  newCharacterType: z.enum(['Family', 'Friend', 'Pet', 'Toy', 'Other']).optional().describe('The type of character being introduced'),
  existingCharacterId: z.string().optional().describe('If referencing an existing character, their id'),
});

const beatSchema = z.object({
  storyContinuation: z.string().describe('The next paragraph of the story, continuing from the story so far'),
  scene: z
    .object({
      presentActors: z.array(z.string()).describe("Ids of ALL characters present during THIS beat. Always include the main child's id."),
      location: z.string().optional().describe("Where this scene takes place (e.g., 'the garden')"),
    })
    .describe('Scene state for this beat — who is present and where.'),
  options: z.array(beatOptionSchema).min(3).max(3).describe('Exactly 3 choices for the child'),
  newCharacters: newCharactersSchema,
});

const endingSchema = z.object({
  endings: z
    .array(z.object({ id: z.string().describe("A single uppercase letter: 'A', 'B', or 'C'"), text: z.string().describe('Two to three short sentences providing a gentle, happy ending') }))
    .min(3)
    .max(3),
});

const compileSchema = z.object({ storyText: z.string().min(50), synopsis: z.string().min(10) });

const CONTEXT_WINDOW = 8;

type WorldState = { presentCastIds: string[]; location: string | null };

/** Default polish instructions (today's DEFAULT_COMPILE_INSTRUCTIONS, keeping cast tokens instead of names). */
export const DEFAULT_COMPILE_INSTRUCTIONS = `You are a master storyteller who specializes in polishing story text into a beautifully written narrative for the child named below. The story must be warm and safe, pitched at the reading level given below. It must be written in the third person.

**Your Task:**
You will be given a DRAFT STORY TEXT that was assembled from story beats. Your job is to:
1. Polish and smooth the text so it flows naturally as a single, coherent story
2. Fix any awkward transitions between sections
3. Ensure consistent tone and style throughout
4. Keep the story faithful to the original - do not add new plot points or characters, and keep the ending the child chose
5. Write a brief synopsis (1-2 sentences, maximum 30 words) suitable for a parent to read`;

/**
 * The chosen ending's events are kept; its wording is polished like the rest.
 * Given "verbatim", the polish left it alone: on production it stayed in the
 * present tense after a past-tense story, in two long sentences.
 */
const CHOSEN_ENDING_RULE = 'Keep the ending the child chose (THE CHOSEN ENDING below, also the last part of the draft): everything that happens in it still happens, in the same way, with nothing added or left out. Polish its wording like the rest: the same tense as the story, and the same reading level.';

/**
 * A typed ending is the child's words, not an ending. Sprint 5: "yes" typed at
 * the endings became the whole ending. Asked of the compile, a typed ending
 * still left clues unexplained (12-13: "the horse dies" closed two of four), so
 * the endings writer turns the child's words into one ending under the story
 * type's ending instructions and the ledger, and the compile keeps it like a
 * chosen one.
 */
export const OWN_ENDING_RULE = "The child typed their own ending instead of picking one (their words are the last message). Write ONE ending, not three, that makes what they asked for happen, within the story rules. If their words are too short to be an ending (\"yes\", \"ok\", \"the end\"), write the ending that best fits the story so far. It follows every ending instruction and ledger rule above: each open thread closed plainly, and everyone safely where they belong.";

const ownEndingSchema = z.object({ text: z.string().min(1).describe('The one ending, written as the instructions ask for each ending') });

/**
 * Paragraphs follow the draft's parts. Asked only not to run the story into one
 * paragraph, a polish for a 7-year-old (12-13) put every sentence on its own (36).
 */
const PARAGRAPH_RULE = 'Keep the paragraphs of the draft: one paragraph for each part of the draft (they are separated by blank lines), as in the draft. Never run the whole story into one paragraph, and never split a part into one-sentence paragraphs.';

const TOKEN_KEEP_RULE = `**Character References (overrides anything above):**
Keep every character token such as ${castToken('abc123')} exactly as written in the draft. Do not replace tokens with names, and refer to every character listed below only by their token.`;

// ---------------------------------------------------------------------------
// Prompt builder (ported from the former story-beat-prompt-builder.ts)
// ---------------------------------------------------------------------------

/** StoryType prompts are curated with `$$id$$`; every prompt asks for one form, `[[cast:id]]`. */
function oneTokenForm(ctx: StoryContext, prompt: string): string {
  return toCastTokenPrompt(withPrefix(ctx, prompt));
}

function progressGuidance(progress: number): string {
  const pct = Math.round(progress * 100);
  if (progress > 0.7) return `\nSTORY PROGRESSION: Story is ${pct}% complete. Guide urgently toward a satisfying conclusion — options should lead to resolution and closure.`;
  if (progress > 0.5) return `\nSTORY PROGRESSION: Story is ${pct}% complete. Begin setting up for the climax and resolution.`;
  if (progress > 0.3) return `\nSTORY PROGRESSION: Story is ${pct}% complete. Continue developing the plot while keeping momentum.`;
  return '';
}

function roleSection(config: StoryTypePromptConfig): string {
  return `=== ROLE & IDENTITY ===\n${config.roleDefinition}\n\nBehavior Rules:\n${config.behaviorRules.map((r) => `• ${r}`).join('\n')}`;
}

function contextSection(ctx: StoryContext): string {
  return `=== STORY SUBJECT ===\n${formatStoryContext(ctx).fullContext}\n\nThe main child is ${ageWords(ctx.childAge)}.\n\nRefer to every character only with their token, e.g. ${castToken(ctx.hero.castId)}.`;
}

function currentBeatSection(type: StoryTypeConfig, step: ArcStep, progress: number): string {
  let section = `=== CURRENT BEAT ===
Story Type: ${type.name}
Arc Step: ${step.id} (${step.label})
Story Progress: ${Math.round(progress * 100)}%
Output: exactly 3 options (ids: "A", "B", "C") — the schema rejects any other count`;
  if (step.guidance) section += `\n\nStep Guidance: ${step.guidance}`;
  const guidance = progressGuidance(progress);
  if (guidance) section += `\n${guidance}`;
  if (step.suggestsNewCharacter) {
    section += `\n\n=== CHARACTER INTRODUCTION OPPORTUNITY ===
This story beat is an excellent opportunity to introduce a NEW character!
• At least ONE of the three options should introduce a new character (set introducesCharacter: true)
• Think about what kind of character would enrich the story at this point:
  - A helpful friend or guide who can aid the protagonist
  - A quirky companion with unique abilities or knowledge
  - A magical creature or talking animal
  - A wise mentor figure
• When introducing a character, provide:
  - newCharacterName: one of the names in the story rules (or the name the child gave)
  - newCharacterLabel: A descriptive phrase about who they are (e.g., "a wise old owl who knows all the forest secrets")
  - newCharacterType: Family, Friend, Pet, Toy, or Other (schema-validated — use exactly one of these)
• The name and label must be DIFFERENT - the name is what to call them, the label describes who they are`;
  }
  return section;
}

function narrativeSection(config: StoryTypePromptConfig, prefs: string): string {
  return `=== NARRATIVE GUIDANCE ===
Style: ${config.narrativeStyle}
Pacing: ${config.pacing}
Emotional Tone: ${config.emotionalTone}

Themes:
${config.thematicElements.map((t) => `• ${t}`).join('\n')}

Child's Inspirations: ${prefs}

Instructions:
${config.storyBeatInstructions}`;
}

function newlyIntroducedSection(text: string): string {
  return `=== NEWLY INTRODUCED STORY CHARACTERS ===
The following characters joined this story during this session, chosen by the child or brought in by the story, so they should continue to play an important role:

${text}

IMPORTANT: Continue to feature these newly introduced characters in the story:
• Include them in the story continuation when narratively appropriate
• Give them actions, dialogue, or presence that advances the plot
• Consider including options that involve these characters
• Always include their id in scene.presentActors so they appear in the illustration`;
}

function worldStateSection(world: WorldState): string {
  const lines = ['=== CURRENT WORLD STATE ===', 'Continuing from the previous scene:'];
  if (world.presentCastIds.length) lines.push(`• Characters present: ${world.presentCastIds.map(castToken).join(', ')}`);
  if (world.location) lines.push(`• Location: ${world.location}`);
  lines.push('\nContinue from this state. Update location and present characters as the new beat requires.');
  return lines.join('\n');
}

/**
 * Added when the child typed their own move instead of choosing. Without it the
 * step guidance won and a typed idea that did not fit the beat was dropped
 * (Sprint 4: "a space cat wiv a jetpak comes too" never appeared).
 */
export const OWN_IDEA_SECTION = `=== THE CHILD'S OWN IDEA ===
The child typed their own idea for what happens next (the last message) instead of choosing an option. Start this beat by making their idea happen, plainly enough that they can see it, then let the step guidance shape the rest. Keep any new character or thing they added in the story from now on. If the idea breaks the story rules, keep its fun and make it fit them.`;

/**
 * The child asking to stop ("this is boring, just finish it now", "the end",
 * "I'm done"). Matched on a whole clause, so a story event ("the dragon
 * stops", "finish the race") is not a request. The 15 December catalogue
 * review: typed at step 4 of 7, "just finish it now" got three more beats.
 */
const FINISH_CLAUSES = [
  /^(?:(?:please|just|now|ok|okay|can you|can we|could you|lets|let's)\s+)*(?:finish|end|stop|wrap(?: it)? up)(?:\s+(?:it|this|here|the story|this story|the adventure))?(?:\s+(?:now|already|please|quickly|right now))*$/,
  /^(?:the end|i'?m done|i am done|i'?m finished|i am finished|no more|that'?s enough|enough|all done)$/,
  /^(?:make|let)\s+(?:it|the story)\s+(?:end|finish|be over)(?:\s+(?:now|already|please))*$/,
];

export function asksToFinish(text: string): boolean {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .split(/[,.!?;:\n]+|\band\b|\bso\b/)
    .map((clause) => clause.replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim())
    .some((clause) => FINISH_CLAUSES.some((pattern) => pattern.test(clause)));
}

/** Added to the endings prompt when the child asked to finish before the arc ran out. */
export const FINISH_NOW_RULE =
  'The child asked to finish the story now (their last message). End it from where it is: each ending closes what is still open quickly and plainly, with no new adventure first.';

const SCENE_SECTION = `=== SCENE ANNOTATION ===
scene.presentActors must include ALL characters in this scene — explicit, grammatically collapsed ("they both"), and implied ("everyone"). A missing id means a missing character in the illustration. Always include the main child's id.`;

export function buildBeatPrompt(ctx: StoryContext, type: StoryTypeConfig, step: ArcStep, progress: number, world: WorldState | null): string {
  const config = type.promptConfig;
  const sections = [
    `=== OBJECTIVE ===\nGenerate the next story beat for "${type.name}".\n${type.shortDescription}`,
    roleSection(config),
    contextSection(ctx),
    narrativeSection(config, ctx.preferenceSummary),
    currentBeatSection(type, step, progress),
    beatLengthGuidance(ctx.childAge),
  ];
  const parts = storyTypeCastSection(ctx, ctx.modeState.storyTypeCast as StoryTypeCast | undefined);
  if (parts) sections.push(parts);
  const introduced = formatStoryContext(ctx).newlyIntroducedContext;
  if (introduced) sections.push(newlyIntroducedSection(introduced));
  if (world && (world.presentCastIds.length || world.location)) sections.push(worldStateSection(world));
  sections.push(SCENE_SECTION, NEW_CHARACTERS_RULE);
  return oneTokenForm(ctx, sections.join('\n\n'));
}

export function buildEndingPrompt(ctx: StoryContext, type: StoryTypeConfig): string {
  const config = type.promptConfig;
  const instructions =
    config.endingInstructions ||
    'Based on the story so far, generate exactly three possible endings. Each ending should: (1) resolve the story with a happy, satisfying conclusion; (2) be 1–2 paragraphs long; (3) give the main child a moment of triumph or warmth. Make the three options meaningfully different so the child has a real choice.';
  return oneTokenForm(
    ctx,
    [
      `=== OBJECTIVE ===\nGenerate three possible endings for "${type.name}".\n${type.shortDescription}`,
      roleSection(config),
      contextSection(ctx),
      storyTypeCastSection(ctx, ctx.modeState.storyTypeCast as StoryTypeCast | undefined),
      `=== YOUR TASK ===\n${instructions}\n\nChild's Inspirations: ${ctx.preferenceSummary}`,
    ]
      .filter(Boolean)
      .join('\n\n')
  );
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

function ledgerConfig(type: StoryTypeConfig) {
  return type.promptConfig.ledger ?? DEFAULT_LEDGER_CONFIG;
}

/** Names in the model's ledger notes become cast tokens, as in the story text. */
/** A character's name as the ledger stores it: a cast member always as their token. */
function ledgerName(ctx: StoryContext, raw: string): string {
  // The keeper sometimes writes a cast member's bare id as their name.
  return ctx.roster.some((p) => p.castId === raw.trim()) ? castToken(raw.trim()) : normalizeText(ctx, raw);
}

/**
 * Put the keeper's names in stored form before merging, so "Ruby" or "$$id$$"
 * matches the "[[cast:id]]" already in the ledger instead of adding her twice.
 */
export function normalizeLedgerNames(ctx: StoryContext, update: LedgerUpdate | null): LedgerUpdate | null {
  if (!update) return update;
  return { ...update, characters: (update.characters ?? []).map((c) => ({ ...c, name: ledgerName(ctx, c.name) })) };
}

function normalizeLedger(ctx: StoryContext, ledger: StoryLedger): StoryLedger {
  const n = (t: string) => normalizeText(ctx, t);
  // One entry per name: a ledger saved before names were normalised can hold a cast member twice.
  const characters = new Map<string, { name: string; note: string }>();
  for (const c of ledger.characters) {
    const name = ledgerName(ctx, c.name);
    characters.set(name.toLowerCase(), { name, note: n(c.note) });
  }
  return {
    characters: [...characters.values()],
    things: ledger.things.map((t) => ({ name: t.name, note: n(t.note) })),
    threads: ledger.threads.map((t) => ({ ...t, text: n(t.text), ...(t.resolution ? { resolution: n(t.resolution) } : {}) })),
  };
}

function arcOf(type: StoryTypeConfig): { steps: ArcStep[]; total: number } {
  return { steps: type.arcSteps, total: type.arcSteps.length };
}

function stripId(raw: string): string {
  return raw.replace(/^\$\$|\$\$$|^\[\[cast:|\]\]$/g, '').trim();
}

/** The beats so far: every prompt turn after the story-type choice is a beat's continuation. */
function beatTurns(ctx: StoryContext) {
  const beats = (ctx.modeState.beatTurnIndexes as number[] | undefined) ?? [];
  return ctx.turns.filter((t) => beats.includes(t.index));
}

export function adventureFixtureContinuation(heroCastId: string, step: number): string {
  return `${castToken(heroCastId)} took a brave step forward into part ${step + 1} of the adventure, where the trees whispered friendly secrets and the path sparkled.`;
}

export function createAdventureEngine(deps: EngineDeps & { storyTypes: AdventureCatalog }): CreationModeEngine {
  async function beat(
    ctx: StoryContext,
    type: StoryTypeConfig,
    index: number,
    childWords: string | null,
    addCast: NewCastMember[],
    /** The index the reply turn will be recorded at (after the child's input turn, if any). */
    replyIndex: number
  ): Promise<Turn> {
    const { steps, total } = arcOf(type);
    const safeIndex = Math.max(0, Math.min(index, total - 1));
    const step = steps[safeIndex];
    const arcProgress = total > 1 ? safeIndex / (total - 1) : 0;

    // History (today: messages subcollection, beat_options excluded): beats as the model, choices as the child.
    const history: Array<{ role: 'model' | 'user'; text: string; isBeat: boolean }> = [];
    const beatIndexes = new Set((ctx.modeState.beatTurnIndexes as number[] | undefined) ?? []);
    for (const turn of ctx.turns) {
      if (turn.kind === 'prompt' && beatIndexes.has(turn.index)) history.push({ role: 'model', text: turn.prompt ?? '', isBeat: true });
      else if (turn.kind === 'input' && history.length > 0) history.push({ role: 'user', text: turnWords(turn), isBeat: false });
    }
    if (childWords !== null && history.length > 0) history.push({ role: 'user', text: childWords, isBeat: false });
    const lengthFactor = Math.min((history.length * 1.5) / 20, 1.0);
    const progress = arcProgress * 0.7 + lengthFactor * 0.3;
    const recent = history.slice(-CONTEXT_WINDOW);
    const earlier = history.slice(0, Math.max(0, history.length - CONTEXT_WINDOW)).filter((h) => h.isBeat);

    // The story type's own characters are in the story from its first beat.
    if (ctx.modeState.storyTypeCast === undefined) {
      const own = await castStoryTypeCharacters(deps, ctx, type.characters);
      ctx.modeState.storyTypeCast = own.parts;
      addCast = [...addCast, ...own.addCast];
    }
    const world = (ctx.modeState.worldState as WorldState | undefined) ?? null;
    let system = buildBeatPrompt(ctx, type, step, progress, world);
    const ledger = ledgerOf(ctx.modeState);
    system += `\n\n${toCastTokenPrompt(ledgerBeatSection(ledger, ledgerConfig(type), safeIndex >= total - 1))}`;
    if (ctx.modeState.lastInputTyped === true && childWords) system += `\n\n${OWN_IDEA_SECTION}`;
    if (earlier.length > 0) {
      system += `\n\n=== STORY SO FAR (earlier beats for continuity) ===\n${earlier.map((h) => h.text).join('\n\n')}\n\n(The most recent conversation follows in the messages below.)`;
    }
    const messages: MessageData[] = recent.map((h) => ({ role: h.role, content: [{ text: h.text }] }));
    const useMessages = messages.length > 0 && messages[messages.length - 1].role === 'user';

    const writeBeat = (extraRule: string | null) =>
      generate(deps, ctx, {
        flowName: 'adventure.beat',
        ...(useMessages ? { system: extraRule ? `${system}\n${extraRule}` : system, messages } : { prompt: extraRule ? `${system}\n${extraRule}` : system }),
        schema: beatSchema,
        temperature: type.promptConfig.model.temperature ?? 0.7,
        maxOutputTokens: type.promptConfig.model.maxOutputTokens ?? 10000,
        fixture: () => ({
          storyContinuation: adventureFixtureContinuation(ctx.hero.castId, safeIndex),
          scene: { presentActors: [ctx.hero.castId], location: 'the whispering wood' },
          options: [
            { id: 'A', text: 'Follow the sparkly path' },
            { id: 'B', text: 'Climb the tall tree' },
            { id: 'C', text: 'Say hello to Moss', introducesCharacter: true, newCharacterName: 'Moss', newCharacterLabel: 'a shy little dragon', newCharacterType: 'Pet' as const },
          ],
        }),
      });
    const record = async (paragraph: string) =>
      normalizeLedger(ctx, applyLedgerUpdate(ledger, normalizeLedgerNames(ctx, await recordLedger(ctx, type, ledger, paragraph, childWords, safeIndex))));

    let output = await writeBeat(null);
    let continuation = normalizeText(ctx, output.storyContinuation);
    let nextLedger = await record(continuation);
    // A beat that takes a thread kind past its limit is written once more, naming the overrun;
    // the second is kept either way (the endings then close whatever it planted).
    const over = kindsOverLimit(ledger, nextLedger, ledgerConfig(type));
    if (over.length > 0) {
      output = await writeBeat(toCastTokenPrompt(overLimitRetryRule(over)));
      continuation = normalizeText(ctx, output.storyContinuation);
      nextLedger = await record(continuation);
    }

    // Everyone the beat brings in joins the cast now, with a token from their first mention.
    const cast = await castNewcomers(deps, ctx, [continuation, ...output.options.map((o) => o.text)], output.newCharacters);
    continuation = cast.texts[0];
    const optionTexts = cast.texts.slice(1);
    addCast = [...addCast, ...cast.addCast];
    nextLedger = {
      ...nextLedger,
      characters: nextLedger.characters.map((c) => ({ name: cast.tokenize(c.name), note: cast.tokenize(c.note) })),
      threads: nextLedger.threads.map((t) => ({ ...t, text: cast.tokenize(t.text) })),
    };

    const present = output.scene.presentActors
      .map((raw) => normalizeText(ctx, castToken(stripId(raw))))
      .flatMap((text) => extractCastIds(text));
    ctx.modeState.worldState = { presentCastIds: [...new Set([ctx.hero.castId, ...present])], location: output.scene.location ?? null } satisfies WorldState;
    ctx.modeState.ledger = nextLedger;
    ctx.modeState.lastOptions = output.options;
    ctx.modeState.arcStepIndex = safeIndex;
    ctx.modeState.phase = 'beat';
    ctx.modeState.beatTurnIndexes = [...beatIndexes, replyIndex];
    return {
      prompt: continuation,
      options: output.options.map((o, i) => ({ id: o.id, text: normalizeText(ctx, optionTexts[i] ?? o.text) })),
      addCast,
      expects: 'choice',
      acceptsText: true,
      progress: { step: safeIndex + 1, of: total + 1 },
    };
  }

  /**
   * The ledger keeper: a second, small call that records what the new paragraph
   * added. A failure leaves the ledger as it was rather than failing the turn:
   * the child already has their beat.
   */
  async function recordLedger(ctx: StoryContext, type: StoryTypeConfig, ledger: StoryLedger, paragraph: string, childWords: string | null, step: number): Promise<LedgerUpdate | null> {
    try {
      return await generate(deps, ctx, {
        flowName: 'adventure.ledger',
        prompt: toCastTokenPrompt(ledgerRecordPrompt(ledger, ledgerConfig(type), paragraph, childWords)),
        schema: ledgerUpdateSchema,
        temperature: 0.2,
        maxOutputTokens: 3000,
        fixture: () => ({
          characters: [],
          things: [{ name: 'the sparkly path', note: 'leads deeper into the whispering wood' }],
          threads: step === 0 ? [{ id: 'T1', kind: 'question', text: 'where does the sparkly path lead?', status: 'open' as const }] : [],
        }),
      });
    } catch (error) {
      console.warn('[creation] adventure.ledger kept the previous ledger', (error as Error)?.message ?? error);
      return null;
    }
  }

  /** The story so far as a conversation (beats and the child's answers), ending with `childWords`. */
  function endingMessages(ctx: StoryContext, childWords: string): MessageData[] {
    const messages: MessageData[] = [];
    const beatIndexes = new Set((ctx.modeState.beatTurnIndexes as number[] | undefined) ?? []);
    for (const turn of ctx.turns) {
      if (turn.kind === 'prompt' && beatIndexes.has(turn.index)) messages.push({ role: 'model', content: [{ text: turn.prompt ?? '' }] });
      else if (turn.kind === 'input' && messages.length > 0) messages.push({ role: 'user', content: [{ text: turnWords(turn) }] });
    }
    messages.push({ role: 'user', content: [{ text: childWords }] });
    return messages;
  }

  async function endings(ctx: StoryContext, type: StoryTypeConfig, childWords: string, addCast: NewCastMember[], finishNow = false): Promise<Turn> {
    const messages = endingMessages(ctx, childWords);
    const ledger = ledgerOf(ctx.modeState);
    const write = async (extraRule: string | null) => {
      const rules = [finishNow ? FINISH_NOW_RULE : null, extraRule].filter((r): r is string => !!r);
      const output = await generate(deps, ctx, {
        flowName: 'adventure.endings',
        system: `${buildEndingPrompt(ctx, type)}\n\n${toCastTokenPrompt(ledgerEndingSection(ledger))}${rules.map((r) => `\n${toCastTokenPrompt(r)}`).join('')}`,
        messages,
        schema: endingSchema,
        temperature: type.promptConfig.model.temperature ?? 0.4,
        maxOutputTokens: type.promptConfig.model.maxOutputTokens ?? 2000,
        fixture: () => ({
          endings: [
            { id: 'A', text: `${castToken(ctx.hero.castId)} found where the sparkly path led: to the treasure, shared with everyone.` },
            { id: 'B', text: `${castToken(ctx.hero.castId)} flew home on a friendly cloud.` },
            { id: 'C', text: `${castToken(ctx.hero.castId)} threw a party under the stars.` },
          ],
        }),
      });
      return output.endings.map((e) => ({ id: e.id, text: normalizeText(ctx, e.text) }));
    };
    // Endings tend to explain things with someone new; one rewrite, naming who, when they do.
    let list = await write(null);
    const found = await checkNewcomers(ctx, ledger, list);
    if (found.size > 0) {
      const retry = await write(newcomerRetryRule(found));
      const again = await checkNewcomers(ctx, ledger, retry);
      if (again.size <= found.size) list = retry;
    }
    const { total } = arcOf(type);
    ctx.modeState.phase = 'ending';
    ctx.modeState.endings = list;
    return { prompt: 'How should the story end?', options: list, addCast, expects: 'choice', acceptsText: true, progress: { step: total + 1, of: total + 1 } };
  }

  /**
   * The child's typed ending, written as one ending by the endings writer. A
   * failure keeps the child's words as the ending, as before this call existed.
   */
  async function ownEnding(ctx: StoryContext, type: StoryTypeConfig, words: string): Promise<string> {
    try {
      const output = await generate(deps, ctx, {
        flowName: 'adventure.ownEnding',
        system: `${buildEndingPrompt(ctx, type)}\n\n${toCastTokenPrompt(ledgerEndingSection(ledgerOf(ctx.modeState)))}\n${OWN_ENDING_RULE}`,
        messages: endingMessages(ctx, words),
        schema: ownEndingSchema,
        temperature: type.promptConfig.model.temperature ?? 0.4,
        maxOutputTokens: type.promptConfig.model.maxOutputTokens ?? 2000,
        fixture: () => ({ text: words }),
      });
      return normalizeText(ctx, output.text);
    } catch (error) {
      console.warn('[creation] adventure.ownEnding kept the child\'s words', (error as Error)?.message ?? error);
      return words;
    }
  }

  /**
   * Which endings bring in someone the story never showed. A failed check finds
   * nobody: the endings prompt already forbids newcomers, so this is a second net.
   */
  async function checkNewcomers(ctx: StoryContext, ledger: StoryLedger, list: { id: string; text: string }[]): Promise<Map<string, string[]>> {
    try {
      const story = beatTurns(ctx).map((t) => t.prompt ?? '').filter((p) => p.trim()).join('\n\n');
      return endingsWithNewcomers(
        await generate(deps, ctx, {
          flowName: 'adventure.newcomers',
          prompt: toCastTokenPrompt(newcomerCheckPrompt(ledger, story, list)),
          schema: newcomerCheckSchema,
          temperature: 0,
          maxOutputTokens: 1000,
          fixture: () => ({ endings: list.map((e) => ({ id: e.id, newcomers: [] })) }),
        }),
      );
    } catch (error) {
      console.warn('[creation] adventure.newcomers check skipped', (error as Error)?.message ?? error);
      return new Map();
    }
  }

  async function compile(ctx: StoryContext, type: StoryTypeConfig, endingText: string): Promise<Done> {
    const draft = [...beatTurns(ctx).map((t) => t.prompt ?? ''), endingText].filter((p) => p.trim()).join('\n\n');
    const config = await deps.config.get(compilePromptConfig);
    const instructions = config.enabled && config.compilePrompt.trim() ? config.compilePrompt : DEFAULT_COMPILE_INSTRUCTIONS;
    const reference = castReference(ctx, [...ctx.cast.map((p) => castToken(p.castId)), draft].join(' '));
    const prompt = withPrefix(
      ctx,
      `${instructions}

${TOKEN_KEEP_RULE}

**Reader and rules (override anything above):**
- The main child is ${ageWords(ctx.childAge)}.
- ${CHOSEN_ENDING_RULE}
- ${PARAGRAPH_RULE}
- LENGTH: about ${storyLength(ctx.childAge).words} words in all. Where the draft is shorter, write each part out more fully (what the characters see, say and feel) rather than adding events.
${storyRuleLines(ctx, 'rewrite')}

${toCastTokenPrompt(ledgerCompileSection(ledgerOf(ctx.modeState)))}

**Story Context:**
- **Story Type:** ${type.name} (${type.shortDescription})
- **Main Character:** ${ctx.hero.displayName} (${castToken(ctx.hero.castId)})

**CHARACTER REFERENCE (tokens and who they are; keep each one's relationship, age and pronouns):**
${reference}

**DRAFT STORY TEXT TO POLISH:**
${draft}

**THE CHOSEN ENDING (keep every event; polish the wording):**
${endingText}

**OUTPUT FORMAT — STRICT:**
Your entire response must be a single raw JSON object. No markdown. No code fences. The response must begin with { and end with }.

{
  "storyText": "The polished story text, keeping every [[cast:id]] token.",
  "synopsis": "A brief 1-2 sentence summary of the story suitable for a parent to read."
}`
    );
    let text: string;
    try {
      const output = await generate(deps, ctx, {
        flowName: 'adventure.compile',
        prompt,
        schema: compileSchema,
        temperature: 0.5,
        maxOutputTokens: 8192,
        fixture: () => ({ storyText: draft, synopsis: `${displayText(ctx, castToken(ctx.hero.castId))} has an adventure.` }),
      });
      // If the model wrote names instead of tokens, put the tokens back.
      const inDraft = new Set(extractCastIds(draft));
      const people = ctx.roster.filter((p) => inDraft.has(p.castId) || ctx.cast.some((c) => c.castId === p.castId));
      text = tokenizeNames(normalizeText(ctx, output.storyText), people);
    } catch (error) {
      // As today: the draft is a story too.
      console.warn('[creation] adventure.compile fell back to the draft', (error as Error)?.message ?? error);
      text = draft;
    }
    ctx.modeState.phase = 'complete';
    return { kind: 'done', text };
  }

  async function storyTypeTurn(ctx: StoryContext): Promise<Turn> {
    const types = await deps.storyTypes.listForAge(ctx.childAge);
    if (types.length === 0) throw new ConflictError('No story styles are available right now.', { code: 'NO_STORY_TYPES' });
    ctx.modeState.phase = 'storyType';
    return {
      prompt: 'What kind of story shall we make?',
      options: types.map((t) => ({ id: t.storyTypeId, text: t.name })),
      expects: 'choice',
      progress: { step: 0 },
    };
  }

  async function requireType(ctx: StoryContext): Promise<StoryTypeConfig> {
    if (ctx.storyType) return ctx.storyType;
    const id = ctx.modeState.storyTypeId as string | undefined;
    const type = id ? await deps.storyTypes.load(id) : null;
    if (!type) throw inputNotExpected('Choose a kind of story first.');
    ctx.storyType = type;
    return type;
  }

  return {
    modeId: 'adventure',
    async start(ctx) {
      ctx.modeState.beatTurnIndexes = [];
      ctx.modeState.ledger = { characters: [], things: [], threads: [] } satisfies StoryLedger;
      if (ctx.storyType) {
        ctx.modeState.storyTypeId = ctx.storyType.storyTypeId;
        return beat(ctx, ctx.storyType, 0, null, [], ctx.nextTurnIndex);
      }
      return storyTypeTurn(ctx);
    },
    async respond(ctx, input: ChildInput) {
      const phase = (ctx.modeState.phase as string | undefined) ?? 'storyType';
      // Beats and endings take the child's own words as well as a choice; the story type is a choice.
      if (input.kind === 'text' && (phase === 'beat' || phase === 'ending')) {
        const type = await requireType(ctx);
        const words = input.text.trim();
        ctx.modeState.lastInputTyped = true;
        if (phase === 'ending') {
          ctx.modeState.selectedEndingId = 'own';
          return compile(ctx, type, await ownEnding(ctx, type, words));
        }
        // "Just finish it now": straight to the endings, whatever is left of the arc.
        if (asksToFinish(words)) return endings(ctx, type, words, [], true);
        const next = ((ctx.modeState.arcStepIndex as number | undefined) ?? 0) + 1;
        if (next > arcOf(type).total - 1) return endings(ctx, type, words, []);
        return beat(ctx, type, next, words, [], ctx.nextTurnIndex + 1);
      }
      const chosen = chosenOption(ctx, input);
      ctx.modeState.lastInputTyped = false;
      if (phase === 'storyType') {
        const type = await deps.storyTypes.load(chosen.id);
        if (!type || type.status !== 'live') throw inputNotExpected('That kind of story is not available.');
        ctx.storyType = type;
        ctx.modeState.storyTypeId = type.storyTypeId;
        // The story-type choice is not a story event: the first beat starts the conversation.
        return beat(ctx, type, 0, null, [], ctx.nextTurnIndex + 1);
      }
      const type = await requireType(ctx);
      if (phase === 'beat') {
        const addCast = await introduceFromOption(deps, ctx, chosen.id);
        const option = ((ctx.modeState.lastOptions as Array<z.infer<typeof beatOptionSchema>> | undefined) ?? []).find((o) => o.id === chosen.id);
        if (option?.existingCharacterId) {
          const existing = addExistingToCast(ctx, stripId(option.existingCharacterId), 'child');
          if (existing) addCast.push(existing);
        }
        const next = ((ctx.modeState.arcStepIndex as number | undefined) ?? 0) + 1;
        const { total } = arcOf(type);
        if (next > total - 1) return endings(ctx, type, chosen.text, addCast);
        return beat(ctx, type, next, chosen.text, addCast, ctx.nextTurnIndex + 1);
      }
      if (phase === 'ending') {
        const ending = ((ctx.modeState.endings as Array<{ id: string; text: string }> | undefined) ?? []).find((e) => e.id === chosen.id);
        if (!ending) throw inputNotExpected('That ending is not on offer.');
        ctx.modeState.selectedEndingId = ending.id;
        return compile(ctx, type, ending.text);
      }
      throw inputNotExpected('This story is already written.');
    },
  };
}

/** StoryType reads the adventure engine needs (bound to Firestore by the service). */
export type AdventureCatalog = {
  listForAge: (age: number | null) => Promise<StoryTypeConfig[]>;
  load: (storyTypeId: string) => Promise<StoryTypeConfig | null>;
};
