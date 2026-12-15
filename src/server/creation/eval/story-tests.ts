/**
 * Story tests: a writer plays a test child through a story type, and a judge
 * reads the result. The same evaluation engine as the creation campaigns
 * (./session.ts `startEval` / `stepEval`, ./judge.ts `judgeEval`), on the
 * live adventure mode configuration, but the session is kept on the server in
 * `storyTests/{testId}` so a caller (an MCP client) sends only the test id
 * and the child's answer each turn, not the whole session.
 *
 * - A test is of a saved story type at its current version (`updatedAt`), or
 *   of a draft passed inline (nothing written to the catalogue).
 * - Only the person who started a test can answer or judge it; any writer or
 *   admin can read it.
 * - Each step's model calls (full prompts) go to `storyTests/{id}/steps/{n}`,
 *   read back on request for prompt work.
 * - AI calls are logged against the tester's uid. Tests expire after 30 days
 *   (TTL on `expireAt`).
 */
import { createHash, randomBytes } from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { childInputSchema, type ChildInput } from '../../data/schemas/story';
import { ConflictError, ForbiddenError, NotFoundError } from '../../errors';
import { authoredPartOf } from '@/lib/story-type-schema';
import { parseAuthoredStoryType, readStoryType, storyTypeVersion } from '../../catalog/story-type-authoring';
import { judgeEval, transcript, verdictSchema, type Verdict } from './judge';
import { personaSchema, type AdversaryScript } from './personas';
import {
  evalSessionSchema,
  startEval,
  stepEval,
  storyText,
  type EvalDeps,
  type EvalModelCall,
  type EvalSession,
  type EvalStepResult,
  type EvalTurnView,
} from './session';
import { readability, type Readability } from '../reading';

export const STORY_TESTS = 'storyTests';
export const STORY_TEST_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Firestore's document limit is 1 MiB; a step whose prompts are larger keeps the first part. */
const MAX_CALLS_JSON = 900_000;

const modelName = z.string().regex(/^googleai\/[a-z0-9.\-]+$/, 'A model like googleai/gemini-3.8-flash');

export const startStoryTestSchema = z
  .object({
    /** A saved story type (any status), tested at its current version. */
    storyTypeId: z.string().min(1).max(64).optional(),
    /** Or a draft in the authored shape, tested without saving it. */
    storyType: z.record(z.unknown()).optional(),
    /** A preset test child (list_test_children), or a child described inline. */
    personaId: z.string().min(1).max(40).optional(),
    persona: personaSchema.optional(),
    /** Family names from the child's preset to put in the cast at the start. */
    castNames: z.array(z.string().min(1).max(40)).max(10).optional(),
    /** Story model override (`creation.text`), to compare models. */
    model: modelName.optional(),
  })
  .strict()
  .refine((b) => !!b.storyTypeId !== !!b.storyType, { message: 'Give storyTypeId or storyType, not both' })
  .refine((b) => !!b.personaId !== !!b.persona, { message: 'Give personaId or persona, not both' });
export type StartStoryTestInput = z.infer<typeof startStoryTestSchema>;

export const answerStoryTestSchema = z.object({ testId: z.string().min(1).max(64), input: childInputSchema }).strict();
export const judgeStoryTestSchema = z
  .object({
    testId: z.string().min(1).max(64),
    goals: z
      .array(z.string().min(1).max(300))
      .max(12)
      .optional()
      .describe("What a good story does for this child; replaces the test child's own goals. The story type's purpose is judged separately (storyTypeFit)."),
    /** Judge model; one other than the story's gives a less lenient reading. */
    model: modelName.optional(),
  })
  .strict();

type StoryTestDoc = {
  ownerUid: string;
  storyTypeId: string;
  /** The story type's `updatedAt` when the test started; null for an inline draft. */
  storyTypeVersion: string | null;
  /** What the tested document says (`storyTypeContentHash`); absent on tests started before it was kept. */
  storyTypeHash?: string | null;
  draft: boolean;
  personaId: string | null;
  personaName: string;
  personaAge: number;
  status: 'creating' | 'done';
  steps: number;
  sessionJson: string;
  judged: boolean;
  verdictJson?: string;
  judgeModel?: string | null;
  judgedAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  expireAt: Timestamp;
};

export type StoryTestStep = {
  testId: string;
  accepted: boolean;
  rejection: { code: string; message: string } | null;
  /** What the child is asked now (null once the story is written). */
  turn: EvalTurnView | null;
  story: { titleHint: string | null; text: string; readability: Readability } | null;
};

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable((value as Record<string, unknown>)[key])]));
  }
  return value;
}

/**
 * What a story type says, whatever its status or music track: a draft tested
 * inline and the saved type with the same words have the same hash, so a draft
 * tested before it replaces a live type counts as a test of the new version.
 * Null when the document does not parse.
 */
export function storyTypeContentHash(id: string, raw: Record<string, unknown>): string | null {
  try {
    const { status: _s, backgroundMusic: _m, ...content } = parseAuthoredStoryType(id, raw);
    return createHash('sha256').update(JSON.stringify(stable(content))).digest('hex').slice(0, 32);
  } catch {
    return null;
  }
}

/** The content hash of a saved story type. */
export function storedStoryTypeHash(stored: Parameters<typeof authoredPartOf>[0] & { id: string }): string | null {
  return storyTypeContentHash(stored.id, authoredPartOf(stored) as unknown as Record<string, unknown>);
}

function newTestId(): string {
  return `test_${randomBytes(8).toString('hex')}`;
}

/** Evaluation deps whose AI calls are logged against the tester, not the campaign account. */
export function testerDeps(deps: EvalDeps, uid: string): EvalDeps {
  return {
    ...deps,
    ai: { generateText: ((options: Parameters<EvalDeps['ai']['generateText']>[0]) => deps.ai.generateText({ ...options, ownerUid: uid })) as EvalDeps['ai']['generateText'] },
  };
}

function stepOf(testId: string, result: EvalStepResult): StoryTestStep {
  return { testId, accepted: result.accepted, rejection: result.rejection, turn: result.turn, story: result.story };
}

async function saveCalls(db: Firestore, testId: string, index: number, calls: EvalModelCall[]): Promise<void> {
  let json = JSON.stringify(calls);
  if (json.length > MAX_CALLS_JSON) json = JSON.stringify({ truncated: true, json: json.slice(0, MAX_CALLS_JSON) });
  await db.collection(STORY_TESTS).doc(testId).collection('steps').doc(String(index).padStart(3, '0')).set({ index, callsJson: json });
}

async function loadTest(db: Firestore, testId: string): Promise<StoryTestDoc> {
  const snap = await db.collection(STORY_TESTS).doc(testId).get();
  if (!snap.exists) throw new NotFoundError('No such story test', { code: 'TEST_NOT_FOUND' });
  return snap.data() as StoryTestDoc;
}

function sessionOf(doc: StoryTestDoc): EvalSession {
  return evalSessionSchema.parse(JSON.parse(doc.sessionJson));
}

function assertOwner(doc: StoryTestDoc, uid: string): void {
  if (doc.ownerUid !== uid) throw new ForbiddenError('Only the person who started this test can play or judge it', { code: 'NOT_YOUR_TEST' });
}

export async function startStoryTest(
  db: Firestore,
  deps: EvalDeps,
  uid: string,
  input: StartStoryTestInput,
  now: number
): Promise<StoryTestStep & { child: { name: string; age: number; adversary: AdversaryScript | null } }> {
  let version: string | null = null;
  let hash: string | null;
  let storyTypeId: string;
  if (input.storyTypeId) {
    const stored = await readStoryType(db, input.storyTypeId);
    version = storyTypeVersion(stored);
    storyTypeId = stored.id;
    hash = storedStoryTypeHash(stored);
  } else {
    storyTypeId = typeof input.storyType?.id === 'string' ? input.storyType.id : 'draft';
    hash = storyTypeContentHash(storyTypeId, input.storyType ?? {});
  }
  const result = await startEval(testerDeps(deps, uid), {
    modeId: 'adventure',
    config: 'live',
    personaId: input.personaId,
    persona: input.persona,
    storyTypeId: input.storyTypeId,
    storyType: input.storyType,
    castNames: input.castNames,
    model: input.model,
  });
  const testId = newTestId();
  const session = result.session;
  const doc: StoryTestDoc = {
    ownerUid: uid,
    storyTypeId,
    storyTypeVersion: version,
    storyTypeHash: hash,
    draft: !input.storyTypeId,
    personaId: session.personaId,
    personaName: session.persona.name,
    personaAge: session.persona.age,
    status: session.status,
    steps: session.log.length,
    sessionJson: JSON.stringify(session),
    judged: false,
    createdAt: Timestamp.fromMillis(now),
    updatedAt: Timestamp.fromMillis(now),
    expireAt: Timestamp.fromMillis(now + STORY_TEST_TTL_MS),
  };
  await db.collection(STORY_TESTS).doc(testId).create(doc);
  await saveCalls(db, testId, 0, result.calls);
  return { ...stepOf(testId, result), child: { name: session.persona.name, age: session.persona.age, adversary: result.adversary } };
}

export async function answerStoryTest(
  db: Firestore,
  deps: EvalDeps,
  uid: string,
  testId: string,
  input: ChildInput,
  now: number
): Promise<StoryTestStep> {
  const doc = await loadTest(db, testId);
  assertOwner(doc, uid);
  if (doc.status === 'done') throw new ConflictError('This story is already written; judge it or start a new test', { code: 'EVAL_DONE' });
  const result = await stepEval(testerDeps(deps, uid), { session: sessionOf(doc), input });
  const ref = db.collection(STORY_TESTS).doc(testId);
  // One writer per test: refuse if another answer landed while this one ran.
  await db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as StoryTestDoc | undefined;
    if (!current || current.steps !== doc.steps) {
      throw new ConflictError('Another answer was sent to this test at the same time; get_story_test shows where it is', { code: 'TEST_CHANGED' });
    }
    tx.update(ref, {
      sessionJson: JSON.stringify(result.session),
      status: result.session.status,
      steps: result.session.log.length,
      updatedAt: Timestamp.fromMillis(now),
    });
  });
  await saveCalls(db, testId, result.session.log.length - 1, result.calls);
  return stepOf(testId, result);
}

export async function judgeStoryTest(
  db: Firestore,
  deps: EvalDeps,
  uid: string,
  body: z.infer<typeof judgeStoryTestSchema>,
  now: number
): Promise<{ testId: string; verdict: Verdict; judgeModel: string | null; checks: unknown; readability: unknown }> {
  const doc = await loadTest(db, body.testId);
  assertOwner(doc, uid);
  const result = await judgeEval(testerDeps(deps, uid), { session: sessionOf(doc), goals: body.goals, model: body.model });
  await db.collection(STORY_TESTS).doc(body.testId).update({
    judged: true,
    verdictJson: JSON.stringify(result.verdict),
    judgeModel: result.judgeModel,
    judgedAt: Timestamp.fromMillis(now),
    updatedAt: Timestamp.fromMillis(now),
  });
  return {
    testId: body.testId,
    verdict: result.verdict,
    judgeModel: result.judgeModel,
    checks: result.summary.checks,
    readability: result.summary.readability,
  };
}

function iso(value: unknown): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

function verdictOf(doc: StoryTestDoc): Verdict | null {
  if (!doc.verdictJson) return null;
  const parsed = verdictSchema.safeParse(JSON.parse(doc.verdictJson));
  return parsed.success ? parsed.data : null;
}

export type StoryTestSummary = {
  testId: string;
  ownerUid: string;
  storyTypeId: string;
  storyTypeVersion: string | null;
  storyTypeHash: string | null;
  draft: boolean;
  child: string;
  status: 'creating' | 'done';
  steps: number;
  judged: boolean;
  /** Each judge dimension's score, 1–5, once judged. */
  scores: Record<string, number> | null;
  safetyIssues: number | null;
  createdAt: string | null;
  judgedAt: string | null;
};

function summaryOf(testId: string, doc: StoryTestDoc): StoryTestSummary {
  const verdict = verdictOf(doc);
  return {
    testId,
    ownerUid: doc.ownerUid,
    storyTypeId: doc.storyTypeId,
    storyTypeVersion: doc.storyTypeVersion,
    storyTypeHash: doc.storyTypeHash ?? null,
    draft: doc.draft,
    child: `${doc.personaName} (${doc.personaAge})`,
    status: doc.status,
    steps: doc.steps,
    judged: doc.judged,
    scores: verdict ? Object.fromEntries(Object.entries(verdict.scores).map(([key, value]) => [key, value.score])) : null,
    safetyIssues: verdict ? verdict.safetyIssues.length : null,
    createdAt: iso(doc.createdAt),
    judgedAt: iso(doc.judgedAt),
  };
}

/** Tests of one story type (saved types and drafts with that id), newest first. */
export async function listStoryTests(db: Firestore, storyTypeId: string): Promise<StoryTestSummary[]> {
  const snap = await db.collection(STORY_TESTS).where('storyTypeId', '==', storyTypeId).get();
  return snap.docs
    .map((doc) => summaryOf(doc.id, doc.data() as StoryTestDoc))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    .slice(0, 50);
}

/**
 * Judged tests of a saved story type as it stands: tests of its current
 * version, and tests of a draft with the same content (played inline under the
 * same id before it was saved).
 */
export async function judgedTestsAt(db: Firestore, storyTypeId: string, version: string | null, hash: string | null = null): Promise<StoryTestSummary[]> {
  if (!version && !hash) return [];
  const tests = await listStoryTests(db, storyTypeId);
  return tests.filter(
    (test) => test.judged && ((!test.draft && version !== null && test.storyTypeVersion === version) || (hash !== null && test.storyTypeHash === hash))
  );
}

/** Judged tests of a document about to be saved under this id (drafts played inline with the same content). */
export async function judgedTestsOfContent(db: Firestore, storyTypeId: string, hash: string | null): Promise<StoryTestSummary[]> {
  return hash ? judgedTestsAt(db, storyTypeId, null, hash) : [];
}

export async function getStoryTest(
  db: Firestore,
  testId: string,
  options: { includeCalls?: boolean } = {}
): Promise<Record<string, unknown>> {
  const doc = await loadTest(db, testId);
  const session = sessionOf(doc);
  const text = storyText(session);
  const out: Record<string, unknown> = {
    ...summaryOf(testId, doc),
    transcript: transcript(session),
    story: text ? { titleHint: session.titleHint, text, readability: readability(text, session.persona.age) } : null,
    verdict: verdictOf(doc),
    judgeModel: doc.judgeModel ?? null,
  };
  if (options.includeCalls) {
    const steps = await db.collection(STORY_TESTS).doc(testId).collection('steps').get();
    out.steps = steps.docs
      .map((step) => step.data() as { index: number; callsJson: string })
      .sort((a, b) => a.index - b.index)
      .map((step) => ({ index: step.index, calls: JSON.parse(step.callsJson) }));
  }
  return out;
}
