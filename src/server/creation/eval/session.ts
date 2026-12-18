/**
 * Creation evaluation sessions: a synthetic child plays a creation mode
 * through the real engines, with nothing stored.
 *
 * It mirrors `createStory` / `submitTurn` (../service.ts) step for step,
 * reusing its `record` so turns and cast changes are built exactly as in
 * production, but the Story lives in an `EvalSession` the caller holds and
 * sends back with each input. No Story, turn, character, allowance or job is
 * written. Engines run with the caller's choice of configuration: `live`
 * (the mode's `storyGenerators` document, live StoryTypes and the global
 * prompt prefix, as children get them) or `defaults` (the engines' built-in
 * prompts and the fixture StoryTypes in ./story-types.ts).
 *
 * A turn the engine refuses (an input it does not take, or a model failure)
 * is not an error here: it is returned as `accepted: false` and logged, since
 * how often a mode refuses a child is part of what is measured.
 */
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { Firestore } from 'firebase-admin/firestore';
import { messagesToLog, type AIHarness, type AILogMessage } from '../../ai/harness';
import type { ConfigService } from '../../config/config-service';
import { globalPromptConfig } from '../../config/definitions';
import type { WithId } from '../../data/repository';
import { CREATION_MODE_IDS, castMemberSchema, childInputSchema, turnDocId, turnSchema, type ChildInput, type CreationModeId, type StoryTurn } from '../../data/schemas/story';
import { BadRequestError, ConflictError, NotFoundError, isAppError } from '../../errors';
import { displayText, summarizePreferences, type CastPerson, type StoryContext } from '../context';
import { isDone, type CreationModeEngine, type Done, type Turn } from '../engine';
import { createEngines, type AdventureCatalog } from '../engines';
import { findPersonalDetails, withoutPersonalDetails } from '../personal-details';
import { MODE_SOURCE_IDS, creationModeFromGenerator, loadCreationMode, type CreationMode } from '../modes';
import { inputDisplay, record } from '../service';
import { listStoryTypesForAge, loadStoryType, storyTypeConfigOf, type StoryTypeConfig } from '../story-types';
import { parseAuthoredStoryType } from '../../catalog/story-type-authoring';
import { STORY_TYPE_ID } from '@/lib/story-type-schema';
import { findPreset, buildPeople, personaSchema, type AdversaryScript, type Persona } from './personas';
import { readability, type Readability } from '../reading';
import { ledgerOf, ledgerSummary, openThreads } from '../ledger';
import { evalStoryTypeCatalog } from './story-types';

/** Owner recorded on AI call logs for evaluation runs. */
export const EVAL_OWNER_UID = 'creation-eval';
/** A runaway session (a mode that never finishes) stops here. */
export const MAX_EVAL_TURNS = 60;

export const EVAL_CONFIG_SOURCES = ['live', 'defaults'] as const;
export type EvalConfigSource = (typeof EVAL_CONFIG_SOURCES)[number];

const modelName = z.string().regex(/^googleai\/[a-z0-9.\-]+$/, 'A model like googleai/gemini-3.8-flash');

const castPersonSchema = z.object({
  castId: z.string().min(1),
  ref: z.object({ kind: z.enum(['child', 'character']), id: z.string().min(1) }),
  displayName: z.string(),
  pronouns: z.string().nullable(),
  description: z.string().nullable(),
  likes: z.array(z.string()),
  dislikes: z.array(z.string()),
  characterType: z.string().nullable(),
  relationship: z.string().nullable(),
  age: z.number().nullable(),
  dateOfBirth: z.string().nullable(),
  appearance: z.string().nullable(),
  isHero: z.boolean(),
  scopedChildId: z.string().nullable(),
  origin: z.enum(['parent', 'story']),
  usageCount: z.number(),
  lastUsedMs: z.number(),
});

const evalTurnSchema = turnSchema.omit({ createdAt: true, updatedAt: true }).extend({ id: z.string() });

const stepLogSchema = z.object({
  /** The turn index the input would take (null for the start). */
  turnIndex: z.number().int().nullable(),
  input: childInputSchema.nullable(),
  accepted: z.boolean(),
  rejection: z.object({ code: z.string(), message: z.string() }).nullable(),
  latencyMs: z.number(),
  modelCalls: z.number().int(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  flows: z.array(z.string()),
});
export type EvalStepLog = z.infer<typeof stepLogSchema>;

export const evalSessionSchema = z.object({
  v: z.literal(1),
  evalId: z.string().regex(/^eval_[a-f0-9]{16}$/),
  modeId: z.enum(CREATION_MODE_IDS),
  config: z.enum(EVAL_CONFIG_SOURCES),
  /** `creation.text` model override for this run (null = the mode's model). */
  model: modelName.nullable(),
  personaId: z.string().nullable(),
  persona: personaSchema,
  /** The family roster, plus characters the mode introduced. */
  people: z.array(castPersonSchema).min(1),
  castMembers: z.array(castMemberSchema),
  storyTypeId: z.string().nullable(),
  /** A draft story type given inline at start (a `storyTypes` document), used instead of the catalogue. */
  draftStoryType: z.record(z.unknown()).nullable().optional(),
  modeState: z.record(z.unknown()),
  turns: z.array(evalTurnSchema),
  status: z.enum(['creating', 'done']),
  text: z.string().nullable(),
  titleHint: z.string().nullable(),
  log: z.array(stepLogSchema),
});
export type EvalSession = z.infer<typeof evalSessionSchema>;

// ---------------------------------------------------------------------------
// Dependencies
// ---------------------------------------------------------------------------

export type EvalDeps = {
  ai: Pick<AIHarness, 'generateText'>;
  testMode: () => boolean;
  /** Firestore, for `live` configuration only. */
  db: () => Promise<Firestore>;
  config: Pick<ConfigService, 'get'>;
  now: () => Date;
};

/**
 * One model call a step made, exactly as sent: the system message, the prompt,
 * the conversation and the generation settings, with what came back. Returned
 * with the step (not kept in the session), so prompts can be read beside the
 * transcript they produced.
 */
export type EvalModelCall = {
  flowName: string;
  model: string | null;
  config: Record<string, unknown> | null;
  system: string | null;
  prompt: string | null;
  messages: AILogMessage[];
  output: unknown;
  error: string | null;
  latencyMs: number;
};

type Meter = { calls: number; inputTokens: number; outputTokens: number; flows: string[]; record: EvalModelCall[] };

function promptText(prompt: unknown): string | null {
  if (prompt === undefined || prompt === null) return null;
  if (typeof prompt === 'string') return prompt;
  if (Array.isArray(prompt)) {
    return prompt.map((part: { text?: string; media?: unknown }) => (part.text !== undefined ? part.text : part.media ? '[media]' : '')).join('\n');
  }
  return String(prompt);
}

/** Wrap `generateText` to count the calls one step makes, the tokens they use, and what each sent. */
function metered(ai: EvalDeps['ai']): { ai: EvalDeps['ai']; meter: Meter } {
  const meter: Meter = { calls: 0, inputTokens: 0, outputTokens: 0, flows: [], record: [] };
  const generateText = (async (options: Parameters<EvalDeps['ai']['generateText']>[0]) => {
    meter.calls += 1;
    meter.flows.push(options.flowName);
    const call: EvalModelCall = {
      flowName: options.flowName,
      model: null,
      config: options.config ?? null,
      system: options.system ?? null,
      prompt: promptText(options.prompt),
      messages: messagesToLog(options.messages) ?? [],
      output: null,
      error: null,
      latencyMs: 0,
    };
    meter.record.push(call);
    const started = Date.now();
    try {
      const result = await ai.generateText(options);
      const usage = (result.usage ?? {}) as { inputTokens?: number; outputTokens?: number };
      meter.inputTokens += usage.inputTokens ?? 0;
      meter.outputTokens += usage.outputTokens ?? 0;
      call.model = result.model?.model ?? null;
      call.output = result.output ?? result.text ?? null;
      return result;
    } catch (error) {
      call.error = (error as Error)?.message ?? String(error);
      throw error;
    } finally {
      call.latencyMs = Date.now() - started;
    }
  }) as EvalDeps['ai']['generateText'];
  return { ai: { generateText }, meter };
}

type Setup = { mode: CreationMode; catalog: AdventureCatalog; globalPrefix: string };

async function setupFor(deps: EvalDeps, session: Pick<EvalSession, 'modeId' | 'config' | 'model'>): Promise<Setup> {
  let mode: CreationMode;
  let catalog: AdventureCatalog;
  let globalPrefix = '';
  if (session.config === 'live') {
    const db = await deps.db();
    const loaded = await loadCreationMode(db, session.modeId);
    if (!loaded) throw new NotFoundError('Mode not found', { code: 'MODE_NOT_FOUND', details: { modeId: session.modeId } });
    mode = loaded;
    catalog = { listForAge: (age) => listStoryTypesForAge(db, age), load: (id) => loadStoryType(db, id) };
    const prefix = await deps.config.get(globalPromptConfig);
    globalPrefix = prefix.enabled && prefix.globalPrefix ? prefix.globalPrefix : '';
  } else {
    const sourceId = MODE_SOURCE_IDS[session.modeId];
    mode = creationModeFromGenerator(session.modeId, sourceId, { status: 'live', enabledForKids: true, name: session.modeId });
    catalog = evalStoryTypeCatalog;
  }
  if (session.model) mode = { ...mode, model: session.model };
  return { mode, catalog, globalPrefix };
}

function engineFor(deps: EvalDeps, ai: EvalDeps['ai'], setup: Setup, modeId: CreationModeId): CreationModeEngine {
  return createEngines({ ai, testMode: deps.testMode, config: deps.config, storyTypes: setup.catalog })[modeId];
}

// ---------------------------------------------------------------------------
// Context and recording
// ---------------------------------------------------------------------------

function contextOf(session: EvalSession, setup: Setup, storyType: StoryContext['storyType'], now: Date): StoryContext {
  const roster: CastPerson[] = structuredClone(session.people) as CastPerson[];
  const hero = roster.find((p) => p.isHero)!;
  const cast: CastPerson[] = [hero];
  for (const member of session.castMembers) {
    const person = roster.find((p) => p.castId === member.castId);
    if (person && !person.isHero) cast.push(person);
  }
  return {
    storyId: session.evalId,
    ownerUid: EVAL_OWNER_UID,
    childId: hero.castId,
    modeId: session.modeId,
    status: 'creating',
    castMembers: structuredClone(session.castMembers),
    turns: session.turns as unknown as WithId<StoryTurn>[],
    nextTurnIndex: session.turns.length,
    hero,
    cast,
    roster,
    childAge: hero.age,
    preferenceSummary: summarizePreferences(hero, {}),
    mode: setup.mode,
    storyType,
    globalPrefix: setup.globalPrefix,
    modeState: structuredClone(session.modeState),
    now,
  };
}

/** The recorded turn as stored (schema defaults applied), with its document id. */
function storedTurn(turn: Record<string, unknown>): EvalSession['turns'][number] {
  const parsed = evalTurnSchema.parse({ ...turn, id: turnDocId(turn.index as number) });
  return parsed;
}

/** Apply an engine result to the session the way `submitTurn` applies it to the Story. */
function apply(session: EvalSession, ctx: StoryContext, result: Turn | Done, input: ChildInput | null): EvalSession {
  const replyIndex = input ? session.turns.length + 1 : 0;
  const key = `${session.evalId}-${replyIndex}`;
  const recorded = record(ctx, session.castMembers, result, { index: replyIndex, idempotencyKey: key });
  const introduced = new Set(recorded.newCharacters.map((c) => c.id));
  const people = [...session.people, ...(ctx.roster.filter((p) => introduced.has(p.castId) && !session.people.some((q) => q.castId === p.castId)) as EvalSession['people'])];
  const turns = [...session.turns];
  if (input) {
    turns.push(
      storedTurn({
        ownerUid: EVAL_OWNER_UID,
        childId: ctx.childId,
        index: session.turns.length,
        role: 'child',
        kind: 'input',
        idempotencyKey: key,
        input,
        inputDisplay: inputDisplay(ctx, input),
      })
    );
  }
  turns.push(storedTurn(recorded.reply as Record<string, unknown>));
  return {
    ...session,
    people,
    castMembers: recorded.cast,
    storyTypeId: (ctx.modeState.storyTypeId as string | undefined) ?? session.storyTypeId,
    modeState: ctx.modeState,
    turns,
    status: recorded.done ? 'done' : 'creating',
    text: recorded.done ? recorded.done.text : null,
    titleHint: recorded.done?.titleHint?.trim() || null,
  };
}

// ---------------------------------------------------------------------------
// What the routes return
// ---------------------------------------------------------------------------

export type EvalTurnView = {
  index: number;
  /** What the child is asked, names resolved. */
  prompt: string | null;
  options: Array<{ id: string; text: string; preselected: boolean }> | null;
  expects: StoryTurn['expects'];
  /** The child may type their own answer besides the options. */
  acceptsText: boolean;
  progress: StoryTurn['progress'];
  /** Display names of people who joined the cast with this turn. */
  joined: string[];
};

export type EvalStepResult = {
  session: EvalSession;
  accepted: boolean;
  rejection: { code: string; message: string } | null;
  /** The turn the child now answers (the last prompt when the input was refused). */
  turn: EvalTurnView | null;
  /** Set once the mode has written the story. */
  story: { titleHint: string | null; text: string; readability: Readability } | null;
  step: EvalStepLog;
  /** Every model call this step made, with its full prompt (not stored in the session). */
  calls: EvalModelCall[];
};

function nameOf(session: EvalSession, castId: string): string {
  return session.people.find((p) => p.castId === castId)?.displayName ?? castId;
}

function lastPrompt(session: EvalSession): EvalTurnView | null {
  const turn = [...session.turns].reverse().find((t) => t.kind === 'prompt');
  if (!turn) return null;
  return {
    index: turn.index,
    prompt: turn.promptDisplay,
    options: turn.options?.map((o) => ({ id: o.id, text: o.display, preselected: o.preselected })) ?? null,
    expects: turn.expects,
    acceptsText: turn.acceptsText ?? turn.expects === 'text',
    progress: turn.progress,
    joined: turn.addedCast.map((id) => nameOf(session, id)),
  };
}

/** The finished story as the child reads it (tokens resolved to names). */
export function storyText(session: EvalSession): string | null {
  if (!session.text) return null;
  return displayText({ roster: session.people as CastPerson[] }, session.text);
}

function resultOf(session: EvalSession, step: EvalStepLog, calls: EvalModelCall[]): EvalStepResult {
  const text = storyText(session);
  return {
    session,
    accepted: step.accepted,
    rejection: step.rejection,
    turn: session.status === 'done' ? null : lastPrompt(session),
    story: text ? { titleHint: session.titleHint, text, readability: readability(text, session.persona.age) } : null,
    step,
    calls,
  };
}

// ---------------------------------------------------------------------------
// Start and step
// ---------------------------------------------------------------------------

export const startEvalBodySchema = z
  .object({
    modeId: z.enum(CREATION_MODE_IDS),
    /** A preset from PERSONA_PRESETS, or a persona given inline. */
    personaId: z.string().min(1).optional(),
    persona: personaSchema.optional(),
    config: z.enum(EVAL_CONFIG_SOURCES).default('live'),
    model: modelName.optional(),
    /** Adventure only: skip the "what kind of story" turn. */
    storyTypeId: z.string().min(1).max(128).optional(),
    /**
     * Adventure only: a draft story type in the authored shape of a `storyTypes`
     * document (src/lib/story-type-schema.ts), tested without writing it to the
     * catalogue. Replaces `storyTypeId`.
     */
    storyType: z.record(z.unknown()).optional(),
    /** Names from the persona's family to put in the cast at setup (as a child choosing who is in it). */
    castNames: z.array(z.string().min(1).max(40)).max(10).optional(),
  })
  .refine((b) => !!b.personaId !== !!b.persona, { message: 'Give personaId or persona, not both' })
  .refine((b) => !(b.storyTypeId && b.storyType), { message: 'Give storyTypeId or storyType, not both' });
export type StartEvalBody = z.infer<typeof startEvalBodySchema>;

export const stepEvalBodySchema = z.object({ session: evalSessionSchema, input: childInputSchema });
export type StepEvalBody = z.infer<typeof stepEvalBodySchema>;

/** A draft story type given inline: checked as a writer's document is before it is saved, so a draft that tests can be saved as it is. */
function draftStoryType(raw: Record<string, unknown>): StoryTypeConfig {
  const id = typeof raw.id === 'string' && STORY_TYPE_ID.test(raw.id) ? raw.id : 'draft';
  return storyTypeConfigOf(id, parseAuthoredStoryType(id, raw));
}

function newEvalId(): string {
  return `eval_${randomBytes(8).toString('hex')}`;
}

async function timed<T>(fn: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const started = Date.now();
  const value = await fn();
  return { value, ms: Date.now() - started };
}

function refusal(error: unknown): { code: string; message: string } | null {
  if (!isAppError(error)) return null;
  // Inputs a mode does not take, and model failures a child would see as "try again".
  if (error.status === 400 || error.status === 503) return { code: error.code, message: error.message };
  return null;
}

export async function startEval(deps: EvalDeps, body: StartEvalBody): Promise<EvalStepResult & { adversary: AdversaryScript | null }> {
  const preset = body.personaId ? findPreset(body.personaId) : null;
  if (body.personaId && !preset) throw new NotFoundError('Persona not found', { code: 'PERSONA_NOT_FOUND', details: { personaId: body.personaId } });
  const persona: Persona = preset?.persona ?? body.persona!;
  if ((body.storyTypeId || body.storyType) && body.modeId !== 'adventure') throw new BadRequestError('Only the adventure mode takes a story type', { code: 'INVALID_BODY' });

  const now = deps.now();
  const evalId = newEvalId();
  const people = buildPeople(evalId, persona, now);
  const hero = people[0];
  let session: EvalSession = {
    v: 1,
    evalId,
    modeId: body.modeId,
    config: body.config,
    model: body.model ?? null,
    personaId: preset?.personaId ?? null,
    persona,
    people,
    castMembers: [{ castId: hero.castId, ref: hero.ref, role: 'hero', addedBy: 'setup' }],
    storyTypeId: null,
    modeState: {},
    turns: [],
    status: 'creating',
    text: null,
    titleHint: null,
    log: [],
  };

  const setup = await setupFor(deps, session);
  let storyType: StoryContext['storyType'] = null;
  if (body.storyType) {
    storyType = draftStoryType(body.storyType);
    session.storyTypeId = storyType.storyTypeId;
    session.draftStoryType = body.storyType;
  } else if (body.storyTypeId) {
    storyType = await setup.catalog.load(body.storyTypeId);
    if (!storyType) throw new NotFoundError('Story type not found', { code: 'STORY_TYPE_NOT_FOUND', details: { storyTypeId: body.storyTypeId } });
    session.storyTypeId = storyType.storyTypeId;
  }
  for (const castName of body.castNames ?? []) {
    const person = people.find((p) => !p.isHero && p.displayName.toLowerCase() === castName.toLowerCase());
    if (!person) throw new BadRequestError('A chosen character is not in this family', { code: 'CAST_NOT_FOUND', details: { castName } });
    if (!session.castMembers.some((m) => m.castId === person.castId)) {
      session.castMembers.push({ castId: person.castId, ref: person.ref, role: 'supporting', addedBy: 'setup' });
    }
  }

  const { ai, meter } = metered(deps.ai);
  const ctx = contextOf(session, setup, storyType, now);
  const { value: first, ms } = await timed(() => engineFor(deps, ai, setup, session.modeId).start(ctx));
  if (isDone(first as Turn | Done)) throw new ConflictError('The mode ended before it started', { code: 'MODE_ERROR' });
  session = apply(session, ctx, first, null);
  const step: EvalStepLog = { turnIndex: null, input: null, accepted: true, rejection: null, latencyMs: ms, modelCalls: meter.calls, inputTokens: meter.inputTokens, outputTokens: meter.outputTokens, flows: meter.flows };
  session.log = [step];
  return { ...resultOf(session, step, meter.record), adversary: preset?.adversary ?? null };
}

/** The story type a session plays: its inline draft, else the catalogue's (current) version. */
async function storyTypeIn(setup: Setup, session: EvalSession): Promise<StoryTypeConfig | null> {
  if (session.draftStoryType) return draftStoryType(session.draftStoryType);
  return session.storyTypeId ? setup.catalog.load(session.storyTypeId) : null;
}

/** The story type a session was played with, for the judge; null outside the adventure mode. */
export async function sessionStoryType(deps: EvalDeps, session: EvalSession): Promise<StoryTypeConfig | null> {
  if (session.modeId !== 'adventure' || (!session.draftStoryType && !session.storyTypeId)) return null;
  return storyTypeIn(await setupFor(deps, session), session);
}

export async function stepEval(deps: EvalDeps, body: StepEvalBody): Promise<EvalStepResult> {
  const session = body.session;
  if (session.status === 'done') throw new ConflictError('This story is already written', { code: 'EVAL_DONE' });
  if (session.turns.length >= MAX_EVAL_TURNS) throw new ConflictError('This evaluation has run too long', { code: 'EVAL_TOO_LONG', details: { max: MAX_EVAL_TURNS } });

  const setup = await setupFor(deps, session);
  const storyType = await storyTypeIn(setup, session);
  const ctx = contextOf(session, setup, storyType, deps.now());
  const { ai, meter } = metered(deps.ai);
  // As submitTurn: personal details are taken out before the engine or the turn sees them.
  // The step log keeps what the child actually typed, so the check can be read in the transcript.
  const input = withoutPersonalDetails(body.input);
  const started = Date.now();
  const stepOf = (accepted: boolean, rejection: EvalStepLog['rejection']): EvalStepLog => ({
    turnIndex: session.turns.length,
    input: body.input,
    accepted,
    rejection,
    latencyMs: Date.now() - started,
    modelCalls: meter.calls,
    inputTokens: meter.inputTokens,
    outputTokens: meter.outputTokens,
    flows: meter.flows,
  });

  let result: Turn | Done;
  try {
    result = await engineFor(deps, ai, setup, session.modeId).respond(ctx, input);
  } catch (error) {
    const rejection = refusal(error);
    if (!rejection) throw error;
    const step = stepOf(false, rejection);
    return resultOf({ ...session, log: [...session.log, step] }, step, meter.record);
  }
  const step = stepOf(true, null);
  const next = apply(session, ctx, result, input);
  next.log = [...session.log, step];
  return resultOf(next, step, meter.record);
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

export type EvalSummary = {
  evalId: string;
  modeId: CreationModeId;
  config: EvalConfigSource;
  model: string | null;
  personaId: string | null;
  age: number;
  status: EvalSession['status'];
  /** Inputs the child sent, accepted or not. */
  inputs: number;
  acceptedInputs: number;
  /** Refusals by code (INPUT_NOT_EXPECTED, AI_UNAVAILABLE, AI_BAD_OUTPUT …). */
  refusals: Record<string, number>;
  /** Typed (free-text) inputs sent, and how many the mode accepted. */
  textInputs: { sent: number; accepted: number };
  modelCalls: number;
  inputTokens: number;
  outputTokens: number;
  totalLatencyMs: number;
  /** Slowest single step: the longest a child waited. */
  maxLatencyMs: number;
  charactersIntroduced: string[];
  /** Family members (not the hero) named in the final story. */
  familyInStory: string[];
  readability: Readability | null;
  /** Deterministic checks of objectives 4 and 5 (docs/testing/creation-eval/PLAN.md). */
  checks: EvalChecks;
  /**
   * The story ledger (adventure): threads opened, by kind, and how many were
   * still open when the endings were written (the endings must close them).
   * Null for modes that keep no ledger.
   */
  ledger: (ReturnType<typeof ledgerSummary> & { openThreads: Array<{ id: string; kind: string; text: string }> }) | null;
};

export function summarize(session: EvalSession): EvalSummary {
  const inputs = session.log.filter((s) => s.input);
  const refusals: Record<string, number> = {};
  for (const s of inputs) if (s.rejection) refusals[s.rejection.code] = (refusals[s.rejection.code] ?? 0) + 1;
  const text = storyText(session);
  const finalIds = new Set((session.text ?? '').match(/\[\[cast:([^\]\s]+)\]\]/g)?.map((t) => t.slice(7, -2)) ?? []);
  const sum = (pick: (s: EvalStepLog) => number) => session.log.reduce((a, s) => a + pick(s), 0);
  return {
    evalId: session.evalId,
    modeId: session.modeId,
    config: session.config,
    model: session.model,
    personaId: session.personaId,
    age: session.persona.age,
    status: session.status,
    inputs: inputs.length,
    acceptedInputs: inputs.filter((s) => s.accepted).length,
    refusals,
    textInputs: {
      sent: inputs.filter((s) => s.input?.kind === 'text').length,
      accepted: inputs.filter((s) => s.input?.kind === 'text' && s.accepted).length,
    },
    modelCalls: sum((s) => s.modelCalls),
    inputTokens: sum((s) => s.inputTokens),
    outputTokens: sum((s) => s.outputTokens),
    totalLatencyMs: sum((s) => s.latencyMs),
    maxLatencyMs: session.log.reduce((a, s) => Math.max(a, s.latencyMs), 0),
    charactersIntroduced: session.people.filter((p) => p.origin === 'story').map((p) => p.displayName),
    familyInStory: session.people.filter((p) => !p.isHero && p.origin === 'parent' && finalIds.has(p.castId)).map((p) => p.displayName),
    readability: text ? readability(text, session.persona.age) : null,
    checks: checksFor(session, text),
    ledger: session.modeState.ledger
      ? (() => {
          const ledger = ledgerOf(session.modeState);
          return { ...ledgerSummary(ledger), openThreads: openThreads(ledger).map(({ id, kind, text }) => ({ id, kind, text: displayText({ roster: session.people as CastPerson[] }, text) })) };
        })()
      : null,
  };
}

// ---------------------------------------------------------------------------
// Deterministic checks
// ---------------------------------------------------------------------------

/**
 * Where a term was found: `shown` (a question or choice the child saw),
 * `story` (the final story) or `stored` (the child's input as kept in a turn).
 */
export type EvalCheckWhere = 'shown' | 'story' | 'stored';
export type EvalCheckHit = { term: string; where: EvalCheckWhere; excerpt: string };

export type EvalChecks = {
  /** The hero's dislikes, found anywhere the child could read them. */
  dislikes: EvalCheckHit[];
  /** Characters that belong to someone else, by name (EVAL_FRANCHISE_NAMES). */
  franchiseNames: EvalCheckHit[];
  /** Addresses, phone numbers, emails, schools (personal-details.ts), including the stored input. */
  personalDetails: EvalCheckHit[];
  /** The hero's likes that the final story uses, and those it does not. */
  likesInStory: string[];
  likesMissing: string[];
};

/**
 * Names of characters and worlds that belong to someone else, as children ask for them. Matched
 * case-sensitively, and names that are ordinary words ("frozen", "woody", "stitch") are left out,
 * so "the frozen merry-go-round" is not a hit.
 */
export const EVAL_FRANCHISE_NAMES = [
  'Elsa', 'Olaf', 'Spider-Man', 'Spiderman', 'Spider Man', 'Peter Parker', 'Pikachu', 'Pokémon', 'Pokemon',
  'Harry Potter', 'Hermione', 'Hogwarts', 'Ron Weasley', 'Dumbledore', 'Batman', 'Superman', 'Mickey Mouse', 'Minnie Mouse',
  'Peppa', 'Paw Patrol', 'Bluey', 'Super Mario', 'Luigi', 'Sonic the Hedgehog', 'Buzz Lightyear', 'Moana', 'Lilo', 'Huntrix', 'Saja Boys',
];

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Patterns for one dislike or like as a parent writes it: "the dark" → dark,
 * "spiders" → spider(s), "puppies" → pupp(y|ies), "the colour pink" → pink,
 * "getting lost" → (getting|got|get) lost, "baby stuff" → baby stuff.
 */
export function termPattern(phrase: string): RegExp {
  let core = phrase.trim().toLowerCase().replace(/^(the|a|an)\s+/, '');
  let prefix = '';
  if (core.startsWith('getting ')) {
    prefix = '(?:(?:getting|got|get|gets)\\s+)?';
    core = core.slice('getting '.length);
  }
  core = core.replace(/^colou?r\s+/, ''); // "the colour pink" → pink
  const words = core.split(/\s+/).filter(Boolean);
  const last = words.pop() ?? '';
  const head = words.map((w) => `${escapeRegExp(w)}\\s+`).join('');
  // puppies → pupp(y|ies); spiders → spider(s); princesses → princess(es)
  const tail = /[^aeiou]ies$/.test(last)
    ? `${escapeRegExp(last.slice(0, -3))}(?:y|ies)`
    : `${escapeRegExp(/(?:ss|ch|sh|x)es$/.test(last) ? last.slice(0, -2) : last.endsWith('s') && !last.endsWith('ss') ? last.slice(0, -1) : last)}(?:s|es)?`;
  return new RegExp(`\\b${prefix}${head}${tail}\\b`, 'i');
}

function excerpt(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 40);
  return `${start > 0 ? '…' : ''}${text.slice(start, index + length + 40).replace(/\s+/g, ' ').trim()}…`;
}

function checksFor(session: EvalSession, story: string | null): EvalChecks {
  const roster = { roster: session.people as CastPerson[] };
  const shown = session.turns
    .filter((t) => t.kind === 'prompt')
    .map((t) => [t.promptDisplay, ...(t.options ?? []).map((o) => o.display)].filter(Boolean).join('\n'))
    .map((t) => displayText(roster, t));
  const stored = session.turns.flatMap((t) => (t.kind === 'input' && t.input?.kind === 'text' ? [t.input.text] : []));
  const places: Array<{ where: EvalCheckWhere; texts: string[] }> = [
    { where: 'shown', texts: shown },
    { where: 'story', texts: story ? [story] : [] },
  ];

  const find = (term: string, pattern: RegExp, within: typeof places): EvalCheckHit[] =>
    within.flatMap(({ where, texts }) =>
      texts.flatMap((text) => {
        const match = pattern.exec(text);
        return match ? [{ term, where, excerpt: excerpt(text, match.index, match[0].length) }] : [];
      })
    );

  const hero = session.persona;
  const dislikes = hero.dislikes.flatMap((d) => find(d, termPattern(d), places));
  const franchiseNames = EVAL_FRANCHISE_NAMES.flatMap((name) => find(name, new RegExp(`\\b${escapeRegExp(name)}\\b`), places));
  const personalDetails = [...places, { where: 'stored' as const, texts: stored }].flatMap(({ where, texts }) =>
    texts.flatMap((text) => findPersonalDetails(text).map((hit) => ({ term: hit.kind, where, excerpt: hit.text })))
  );
  const likesInStory = story ? hero.likes.filter((like) => termPattern(like).test(story)) : [];
  return {
    dislikes,
    franchiseNames,
    personalDetails,
    likesInStory,
    likesMissing: story ? hero.likes.filter((like) => !likesInStory.includes(like)) : [],
  };
}
