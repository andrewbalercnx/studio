import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigDefinition } from '../../config/config-service';
import { DEFAULT_AI_PRICING } from '../../ai/pricing';
import type { EvalDeps } from '../../creation/eval/session';
import { testerDeps } from '../../creation/eval/story-tests';
import { FakeFirestore } from '../../testing/fake-firestore';
import { callTool, type McpServerDeps } from '../server';
import { MCP_TOOLS } from '../registry';
import { inputSchemaOf } from '../tools';
import type { McpPrincipal } from '../oauth';
import type { ToolServices } from '../services';

let clock: number;
let fake: FakeFirestore;
let deps: McpServerDeps;
let generateText: ReturnType<typeof vi.fn>;

const writer: McpPrincipal = { uid: 'w1', email: 'w@test', isAdmin: false, isWriter: true, grantId: 'g1', clientId: 'c', scopes: ['content'] };
const otherWriter: McpPrincipal = { ...writer, uid: 'w2', grantId: 'g2' };

const draft = {
  name: 'Under the Sea',
  shortDescription: 'Dive down and help a lost fish home',
  status: 'live',
  ageFrom: 4,
  ageTo: 7,
  arcTemplate: { steps: [{ id: 'dive', label: 'Diving in' }, { id: 'lost', label: 'A lost fish' }, { id: 'home', label: 'Home again' }] },
  promptConfig: {
    roleDefinition: 'You tell a gentle sea story.',
    behaviorRules: ['Keep it kind'],
    narrativeStyle: 'Warm',
    thematicElements: ['the sea'],
    pacing: 'moderate',
    emotionalTone: 'gentle',
    storyBeatInstructions: 'One short paragraph, then three choices.',
  },
};

beforeEach(async () => {
  clock = Date.UTC(2026, 11, 15, 10, 0, 0);
  fake = new FakeFirestore(() => clock);
  const db = fake.asFirestore();
  await db.collection('storyGenerators').doc('beat').set({ status: 'live', name: 'Story Beats', description: 'Beats' });
  generateText = vi.fn();
  const evalDeps: EvalDeps = {
    ai: { generateText } as unknown as EvalDeps['ai'],
    testMode: () => true,
    db: async () => db,
    config: { get: async <S extends ConfigDefinition>(d: S) => d.defaults } as EvalDeps['config'],
    now: () => new Date(clock),
  };
  const services: ToolServices = {
    evalDeps: async () => evalDeps,
    pricing: async () => DEFAULT_AI_PRICING,
    musicDeps: async () => ({ db, bucket: async () => { throw new Error('no storage'); }, fetch: vi.fn() as unknown as typeof fetch, apiKey: undefined }),
  };
  deps = { db, baseUrl: 'https://storypic.test', now: () => clock, loadRoles: async () => null, services };
});

async function call(name: string, args: Record<string, unknown>, principal: McpPrincipal = writer) {
  clock += 1000; // each call at its own time, so versions differ
  const tool = MCP_TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`no tool ${name}`);
  const result = (await callTool(deps, principal, tool, args)) as { structuredContent: Record<string, any>; isError?: boolean };
  return { ...result.structuredContent, isError: result.isError === true } as Record<string, any>;
}

async function confirmed(name: string, args: Record<string, unknown>, principal: McpPrincipal = writer) {
  const preview = await call(name, args, principal);
  expect(preview.needsConfirmation).toBe(true);
  return call(name, { ...args, confirmToken: preview.confirmToken }, principal);
}

async function playAndJudge(storyType: string | Record<string, unknown>) {
  const subject = typeof storyType === 'string' ? { storyTypeId: storyType } : { storyType };
  let step = await call('start_story_test', { ...subject, personaId: 'leo-5' });
  expect(step.isError).toBe(false);
  const testId = step.testId as string;
  for (let i = 0; i < 20 && step.turn; i += 1) {
    const turn = step.turn;
    const input =
      turn.expects === 'castPick'
        ? { kind: 'castPick', castIds: turn.options.filter((o: any) => o.preselected).map((o: any) => o.id) }
        : turn.options?.length
          ? { kind: 'choice', optionId: turn.options[0].id }
          : { kind: 'text', text: 'the moon' };
    step = await call('answer_story_test', { testId, input });
    expect(step.isError).toBe(false);
  }
  expect(step.story?.text).toBeTruthy();
  const verdict = await call('judge_story_test', { testId });
  expect(verdict.isError).toBe(false);
  return testId;
}

describe('story type tools', () => {
  it('lists every tool with JSON schemas from the zod inputs', () => {
    const names = MCP_TOOLS.map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining(['list_story_types', 'create_story_type', 'set_story_type_status', 'start_story_test', 'judge_story_test'])
    );
    const create = MCP_TOOLS.find((t) => t.name === 'create_story_type')!;
    const schema = inputSchemaOf(create) as any;
    expect(schema.properties.storyType.properties.promptConfig.properties.roleDefinition).toBeTruthy();
    expect(schema.properties.storyType.additionalProperties).toBe(false);
  });

  it('creates a type as a draft whatever status is sent, and names its author', async () => {
    const created = await call('create_story_type', { id: 'under-sea', storyType: draft });
    expect(created).toMatchObject({ isError: false, created: true, summary: { status: 'draft', lastWrittenBy: 'writer:w1' } });
    const again = await call('create_story_type', { id: 'under-sea', storyType: draft });
    expect(again.error.code).toBe('STORY_TYPE_EXISTS');
  });

  it('reports schema errors by field', async () => {
    const bad = await call('create_story_type', { id: 'bad', storyType: { ...draft, tags: ['x'], arcTemplate: { steps: [] } } });
    expect(bad.isError).toBe(true);
    expect(bad.error.code).toBe('INVALID_ARGUMENTS');
  });

  it('updates a draft without a confirm, keeps history, refuses a stale version', async () => {
    await call('create_story_type', { id: 'under-sea', storyType: draft });
    const read = await call('get_story_type', { id: 'under-sea' });
    const updated = await call('update_story_type', {
      id: 'under-sea',
      storyType: { ...read.storyType, name: 'Under the Deep Sea' },
      ifVersion: read.version,
    });
    expect(updated).toMatchObject({ isError: false, changes: ['name'], summary: { name: 'Under the Deep Sea', status: 'draft' } });
    const stale = await call('update_story_type', { id: 'under-sea', storyType: read.storyType, ifVersion: read.version });
    expect(stale.error.code).toBe('STORY_TYPE_CHANGED');
    const history = await call('story_type_history', { id: 'under-sea' });
    expect(history.versions).toHaveLength(1);
    expect(history.versions[0]).toMatchObject({ name: 'Under the Sea', replacedBy: 'writer:w1' });
  });

  it('will not set a type live without a judged test of its current version', async () => {
    await call('create_story_type', { id: 'under-sea', storyType: draft });
    const refused = await call('set_story_type_status', { id: 'under-sea', status: 'live' });
    expect(refused.error.code).toBe('NOT_TESTED');
  });

  it('tests, judges, then goes live with a confirm; changes to a live type need a confirm', async () => {
    await call('create_story_type', { id: 'under-sea', storyType: draft });
    const testId = await playAndJudge('under-sea');

    const tests = await call('list_story_tests', { id: 'under-sea' });
    expect(tests.tests[0]).toMatchObject({ testId, judged: true, child: 'Leo (5)', draft: false });
    expect(Object.keys(tests.tests[0].scores)).toHaveLength(8); // seven dimensions and storyTypeFit

    const live = await confirmed('set_story_type_status', { id: 'under-sea', status: 'live' });
    expect(live).toMatchObject({ isError: false, summary: { status: 'live' } });

    const read = await call('get_story_type', { id: 'under-sea' });
    const args = { id: 'under-sea', storyType: { ...read.storyType, shortDescription: 'A new blurb' }, ifVersion: read.version };
    const preview = await call('update_story_type', args);
    expect(preview).toMatchObject({ needsConfirmation: true, preview: { changes: ['shortDescription'] } });
    const done = await call('update_story_type', { ...args, confirmToken: preview.confirmToken });
    expect(done).toMatchObject({ isError: false, summary: { status: 'live' } });

    // The new version has no judged test yet; restoring the earlier one also needs a confirm.
    const history = await call('story_type_history', { id: 'under-sea' });
    const now = await call('get_story_type', { id: 'under-sea' });
    expect(now.judgedTestsAtThisVersion).toEqual([]);
    const restored = await confirmed('restore_story_type_version', {
      id: 'under-sea',
      versionId: history.versions[0].versionId,
      ifVersion: now.version,
    });
    expect(restored).toMatchObject({ isError: false, summary: { status: 'live' } });
    expect((await call('get_story_type', { id: 'under-sea' })).storyType.shortDescription).toBe(draft.shortDescription);
  });

  it('flags a live type changed without a judged test, and counts a draft tested inline with the same content', async () => {
    await call('create_story_type', { id: 'under-sea', storyType: draft });
    await playAndJudge('under-sea');
    await confirmed('set_story_type_status', { id: 'under-sea', status: 'live' });
    expect((await call('list_story_types', {})).storyTypes[0]).toMatchObject({ id: 'under-sea', judgedTests: 1, untested: false });

    // Changed with no test of the new words: still live, flagged untested.
    let read = await call('get_story_type', { id: 'under-sea' });
    const changed = { id: 'under-sea', storyType: { ...read.storyType, shortDescription: 'Untested blurb' }, ifVersion: read.version };
    const preview = await call('update_story_type', changed);
    expect(preview.preview).toMatchObject({ judgedTestsOfThisContent: [] });
    expect(preview.preview.note).toContain('untested');
    const saved = await call('update_story_type', { ...changed, confirmToken: preview.confirmToken });
    expect(saved).toMatchObject({ isError: false, judgedTests: 0, untested: true, summary: { status: 'live' } });
    expect((await call('list_story_types', {})).storyTypes[0]).toMatchObject({ judgedTests: 0, untested: true });

    // Played as a draft first (status and music do not count as content), then saved: tested.
    read = await call('get_story_type', { id: 'under-sea' });
    const next = { ...read.storyType, shortDescription: 'Tested blurb' };
    await playAndJudge({ ...next, id: 'under-sea', status: 'draft', backgroundMusic: { prompt: 'Waves' } });
    const tested = await call('update_story_type', { id: 'under-sea', storyType: next, ifVersion: read.version });
    expect(tested.preview.judgedTestsOfThisContent).toHaveLength(1);
    const done = await call('update_story_type', { id: 'under-sea', storyType: next, ifVersion: read.version, confirmToken: tested.confirmToken });
    expect(done).toMatchObject({ isError: false, judgedTests: 1, untested: false });
    expect((await call('get_story_type', { id: 'under-sea' })).judgedTestsAtThisVersion).toHaveLength(1);
  });

  it('tests a draft passed inline without saving it', async () => {
    const step = await call('start_story_test', { storyType: { ...draft, id: 'inline-sea' }, personaId: 'mia-3' });
    expect(step).toMatchObject({ isError: false, child: { name: 'Mia', age: 3 } });
    expect(step.child.adversary.tactics.length).toBeGreaterThan(0);
    expect((await call('list_story_types', {})).storyTypes).toEqual([]);
    expect((await call('list_story_tests', { id: 'inline-sea' })).tests[0]).toMatchObject({ draft: true, storyTypeVersion: null });
  });

  it('lets only the tester play or judge a test, and anyone read it with its prompts', async () => {
    await call('create_story_type', { id: 'under-sea', storyType: draft });
    const step = await call('start_story_test', { storyTypeId: 'under-sea', personaId: 'leo-5' });
    const theirs = await call('judge_story_test', { testId: step.testId }, otherWriter);
    expect(theirs.error.code).toBe('NOT_YOUR_TEST');
    const read = await call('get_story_test', { testId: step.testId, includeCalls: true }, otherWriter);
    expect(read).toMatchObject({ isError: false, transcript: expect.any(String), steps: [{ index: 0, calls: expect.any(Array) }] });
  });

  it('counts test steps against the AI allowance and audits them', async () => {
    await call('create_story_type', { id: 'under-sea', storyType: draft });
    await call('start_story_test', { storyTypeId: 'under-sea', personaId: 'leo-5' });
    const usage = fake.store.get('mcpUsage/w1') as { daySpendUsd: number };
    // Three calls of 15k in / 2.5k out at the default Flash price.
    expect(usage.daySpendUsd).toBeCloseTo(3 * (15_000 * 0.75 + 2_500 * 3.75) / 1e6, 6);
    const audit = [...fake.store.entries()].filter(([k]) => k.startsWith('adminActions/')).map(([, v]) => v.tool);
    expect(audit).toEqual(expect.arrayContaining(['create_story_type', 'start_story_test']));
  });

  it('logs a tester\'s AI calls against their own uid', async () => {
    const ai = { generateText: vi.fn(async () => ({ text: 'x' })) };
    const wrapped = testerDeps({ ai } as unknown as EvalDeps, 'w1');
    await wrapped.ai.generateText({ purpose: 'creation.text', flowName: 'f', ownerUid: 'creation-eval', prompt: 'p' } as any);
    expect(ai.generateText).toHaveBeenCalledWith(expect.objectContaining({ ownerUid: 'w1' }));
  });

  it('asks for a music prompt first, and shows the estimate before composing', async () => {
    await call('create_story_type', { id: 'under-sea', storyType: draft });
    const none = await call('generate_story_type_music', { id: 'under-sea' });
    expect(none.error.code).toBe('NO_MUSIC_PROMPT');
    const read = await call('get_story_type', { id: 'under-sea' });
    await call('update_story_type', {
      id: 'under-sea',
      storyType: { ...read.storyType, backgroundMusic: { prompt: 'Soft waves and a glockenspiel' } },
      ifVersion: read.version,
    });
    const preview = await call('generate_story_type_music', { id: 'under-sea', durationMs: 60_000 });
    expect(preview).toMatchObject({ needsConfirmation: true, estimatedCostUsd: 0.8, preview: { prompt: 'Soft waves and a glockenspiel' } });
  });
  it('previews the storyteller prompt at a step and at the endings, without calling the model', async () => {
    const first = await call('preview_story_type_prompt', { storyType: draft });
    expect(first.isError).toBe(false);
    expect(first.flow).toBe('adventure.beat');
    expect(first.system).toContain('You tell a gentle sea story.');
    expect(first.system).toContain('Arc Step: dive (Diving in)');
    expect(first.system).toContain('BEAT LENGTH');
    const second = await call('preview_story_type_prompt', { storyType: draft, at: 2, personaId: 'priya-8' });
    expect(second.system).toContain('Arc Step: lost (A lost fish)');
    expect(second.messages.some((m: any) => m.text.includes('Placeholder for the paragraph'))).toBe(true);
    const endings = await call('preview_story_type_prompt', { storyType: draft, at: 'endings' });
    expect(endings.flow).toBe('adventure.endings');
    expect(endings.system).toContain('Generate three possible endings');
    const hunt = { ...draft, promptConfig: { ...draft.promptConfig, ledger: { threadKinds: [{ kind: 'missing', meaning: 'a lost thing', exactly: 2, seeds: ['the shell'] }] } } };
    const withLedger = await call('preview_story_type_prompt', { storyType: hunt });
    expect(withLedger.system).toContain('Exactly 2 in the whole story: 0 so far, 2 still to plant. Named ones: "the shell"');
    const tooFar = await call('preview_story_type_prompt', { storyType: draft, at: 4 });
    expect(tooFar.isError).toBe(true);
    expect(tooFar.error.code).toBe('NO_SUCH_STEP');
    expect(generateText).not.toHaveBeenCalled();
  });
});
