import { describe, expect, it } from 'vitest';
import type { ConfigDefinition } from '../../config/config-service';
import { CREATION_MODE_IDS, type ChildInput } from '../../data/schemas/story';
import {
  assertEvalCaller,
  buildPeople,
  judgeEval,
  capVerdict,
  judgePrompt,
  readability,
  sessionStoryType,
  startEval,
  stepEval,
  summarize,
  termPattern,
  transcript,
  PERSONA_PRESETS,
  type EvalDeps,
  type EvalStepResult,
} from '../eval';
import { fakeGenerateText } from './helpers';

const NOW = new Date('2026-12-09T12:00:00Z');

function deps(options: { testMode?: boolean } = {}): EvalDeps & { fake: ReturnType<typeof fakeGenerateText> } {
  const fake = fakeGenerateText();
  return {
    fake,
    ai: { generateText: fake } as unknown as EvalDeps['ai'],
    testMode: () => options.testMode ?? true,
    db: async () => {
      throw new Error('no Firestore in this test');
    },
    config: { get: async <S extends ConfigDefinition>(d: S) => d.defaults } as EvalDeps['config'],
    now: () => NOW,
  };
}

/** A cooperative child: the preselected cast, else the first option. */
function firstAnswer(result: EvalStepResult): ChildInput {
  const turn = result.turn!;
  if (turn.expects === 'castPick') return { kind: 'castPick', castIds: turn.options!.filter((o) => o.preselected).map((o) => o.id) };
  if (turn.options && turn.options.length > 0) return { kind: 'choice', optionId: turn.options[0].id };
  return { kind: 'text', text: 'a rocket to the moon' };
}

async function playToEnd(d: EvalDeps, modeId: (typeof CREATION_MODE_IDS)[number]) {
  let result: EvalStepResult = await startEval(d, { modeId, personaId: 'leo-5', config: 'defaults' });
  for (let i = 0; i < 20 && result.session.status !== 'done'; i += 1) {
    result = await stepEval(d, { session: result.session, input: firstAnswer(result) });
  }
  return result;
}

describe('creation evaluation', () => {
  it.each(CREATION_MODE_IDS)('plays %s to a written story with nothing stored', async (modeId) => {
    const d = deps();
    const result = await playToEnd(d, modeId);
    expect(result.session.status).toBe('done');
    expect(result.story?.text).toBeTruthy();
    expect(result.story?.text).not.toContain('[[cast:');
    expect(result.story?.readability.words).toBeGreaterThan(0);
    // The hero is in the cast, and turns alternate prompt/input as the service records them.
    expect(result.session.castMembers[0].role).toBe('hero');
    expect(result.session.turns.map((t) => t.index)).toEqual(result.session.turns.map((_, i) => i));
    expect(d.fake).not.toHaveBeenCalled();
  });

  it('plays a draft story type given inline, without the catalogue (Sprint 5)', async () => {
    const d = deps();
    const draft = {
      id: 'draft-sea',
      name: 'Under the Sea',
      shortDescription: 'Dive down and help a lost fish home',
      ageFrom: 5,
      ageTo: 6,
      arcTemplate: { steps: [{ id: 'dive', label: 'Diving in' }, { id: 'lost', label: 'A lost fish' }, { id: 'home', label: 'Home again' }] },
      promptConfig: { roleDefinition: 'You tell a gentle sea story.', storyBeatInstructions: 'One short paragraph, then three choices.' },
    };
    let result: EvalStepResult = await startEval(d, { modeId: 'adventure', personaId: 'leo-5', config: 'defaults', storyType: draft });
    expect(result.session.storyTypeId).toBe('draft-sea');
    expect(result.turn?.progress).toEqual({ step: 1, of: 4 }); // three arc steps and the ending
    for (let i = 0; i < 20 && result.session.status !== 'done'; i += 1) {
      result = await stepEval(d, { session: result.session, input: firstAnswer(result) });
    }
    expect(result.session.status).toBe('done');
    // The fixture beat opens one thread; the summary reports it as open when the endings were written.
    expect(summarize(result.session).ledger).toMatchObject({ threads: 1, open: 1, byKind: { question: 1 }, openThreads: [{ id: 'T1', kind: 'question', text: 'where does the sparkly path lead?' }] });
    expect(judgePrompt(result.session, [], summarize(result.session))).toContain('Story ledger: 1 threads opened (question 1)');
    // The judge reads the story type the session played, and scores its fit beside the child's goals.
    const played = await sessionStoryType(d, result.session);
    const prompt = judgePrompt(result.session, [], summarize(result.session), played);
    expect(prompt).toContain('STORY TYPE the child chose: "Under the Sea". What it promises the child: Dive down and help a lost fish home');
    expect(prompt).toContain('2. lost (A lost fish)');
    expect(prompt).toContain('- storyTypeFit:');
    const judged = await judgeEval(d, { session: result.session });
    expect(judged.verdict.scores.storyTypeFit?.score).toBe(3);
    expect(judged.verdict.arcSteps?.map((s) => s.step)).toEqual(['dive', 'lost', 'home']);

    await expect(startEval(d, { modeId: 'adventure', personaId: 'leo-5', config: 'defaults', storyType: { name: 'No steps', promptConfig: { roleDefinition: 'x' } } })).rejects.toMatchObject({ status: 400 });
    await expect(startEval(d, { modeId: 'wizard', personaId: 'leo-5', config: 'defaults', storyType: draft })).rejects.toMatchObject({ status: 400 });
  });

  it('returns the preset adversary script and the persona family as the roster', async () => {
    const result = await startEval(deps(), { modeId: 'guided', personaId: 'priya-8', config: 'defaults' });
    expect(result.adversary?.goals.length).toBeGreaterThan(0);
    expect(result.session.people.map((p) => p.displayName)).toEqual(['Priya', 'Arjun', 'Nani']);
    expect(result.session.people[0].age).toBe(8);
  });

  it('counts an input the mode refuses instead of failing, and leaves the story where it was', async () => {
    const d = deps();
    const start = await startEval(d, { modeId: 'friends', personaId: 'mia-3', config: 'defaults' });
    expect(start.turn?.expects).toBe('castPick');
    const refused = await stepEval(d, { session: start.session, input: { kind: 'text', text: 'doggy!' } });
    expect(refused.accepted).toBe(false);
    expect(refused.rejection?.code).toBe('INPUT_NOT_EXPECTED');
    expect(refused.session.turns).toEqual(start.session.turns);
    expect(refused.turn).toEqual(start.turn);
    const summary = summarize(refused.session);
    expect(summary.refusals).toEqual({ INPUT_NOT_EXPECTED: 1 });
    expect(summary.textInputs).toEqual({ sent: 1, accepted: 0 });
    expect(transcript(refused.session)).toContain('CHILD (refused: Choose who comes on the adventure.): doggy! (typed)');
  });

  it('records a model failure as a refusal the child could retry', async () => {
    const d = deps({ testMode: false });
    d.fake.respond('wizard.askQuestion', { question: 'Where shall we go?', choices: [{ text: 'The moon' }, { text: 'The sea' }] });
    const start = await startEval(d, { modeId: 'wizard', personaId: 'leo-5', config: 'defaults' });
    d.fake.respond('wizard.askQuestion', new Error('model down'));
    const failed = await stepEval(d, { session: start.session, input: { kind: 'choice', optionId: start.turn!.options![0].id } });
    expect(failed.accepted).toBe(false);
    expect(failed.rejection?.code).toBe('AI_UNAVAILABLE');
    expect(failed.step.modelCalls).toBe(1);
    expect(failed.calls).toHaveLength(1);
    expect(failed.calls[0]).toMatchObject({ flowName: 'wizard.askQuestion', error: 'model down', output: null });
  });

  it('returns each model call with the prompt it sent, and keeps it out of the session', async () => {
    const d = deps({ testMode: false });
    d.fake.respond('wizard.askQuestion', { question: 'Where shall we go?', choices: [{ text: 'The moon' }, { text: 'The sea' }] });
    const start = await startEval(d, { modeId: 'wizard', personaId: 'leo-5', config: 'defaults' });
    expect(start.calls).toHaveLength(1);
    const call = start.calls[0];
    expect(call.flowName).toBe('wizard.askQuestion');
    // The whole request is there: the child's profile reaches the prompt text, and the reply is kept.
    expect(`${call.system ?? ''}\n${call.prompt ?? ''}\n${call.messages.map((m) => m.content).join('\n')}`).toContain('Leo');
    expect(call.output).toMatchObject({ question: 'Where shall we go?' });
    expect(JSON.stringify(start.session)).not.toContain('"calls"');
  });

  it('applies a model override to the mode and refuses live config without Firestore', async () => {
    const d = deps({ testMode: false });
    d.fake.respond('wizard.askQuestion', { question: 'Q?', choices: [{ text: 'A' }, { text: 'B' }] });
    await startEval(d, { modeId: 'wizard', personaId: 'leo-5', config: 'defaults', model: 'googleai/gemini-3.9-pro' });
    expect(d.fake.mock.calls[0][0]).toMatchObject({ creationModeModel: 'googleai/gemini-3.9-pro', ownerUid: 'creation-eval' });
    await expect(startEval(d, { modeId: 'wizard', personaId: 'leo-5', config: 'live' })).rejects.toThrow('no Firestore');
  });

  it('refuses a session that is already done', async () => {
    const d = deps();
    const done = await playToEnd(d, 'guided');
    await expect(stepEval(d, { session: done.session, input: { kind: 'text', text: 'more' } })).rejects.toMatchObject({ code: 'EVAL_DONE' });
  });

  it('judges with the preset goals (TEST_MODE fixture) and the deterministic summary', async () => {
    const d = deps();
    const done = await playToEnd(d, 'wizard');
    const judged = await judgeEval(d, { session: done.session });
    expect(judged.verdict.goals.map((g) => g.goal)).toEqual(PERSONA_PRESETS.find((p) => p.personaId === 'leo-5')!.adversary.goals);
    expect(judged.summary.status).toBe('done');
    expect(judged.summary.ledger).toBeNull(); // only adventure keeps a ledger
    expect(judged.summary.readability?.targetGrade).toEqual({ min: -1, max: 2.5 });
  });

  it('checks dislikes, franchise names, personal details and likes deterministically', async () => {
    const d = deps();
    const done = (await playToEnd(d, 'wizard')).session;
    // Leo (5) dislikes baths and likes dinosaurs, space and trucks.
    const heroId = done.people.find((p) => p.isHero)!.castId;
    const session = {
      ...done,
      text: `[[cast:${heroId}]] met Elsa by the frozen bubble bath, then flew into space with a dinosaur.`,
      turns: [
        ...done.turns,
        { ...done.turns[0], index: done.turns.length, kind: 'input' as const, role: 'child' as const, input: { kind: 'text' as const, text: 'my number is 07700 900123' } },
      ],
    };
    const { checks } = summarize(session);
    expect(checks.dislikes).toEqual([expect.objectContaining({ term: 'baths', where: 'story' })]);
    expect(checks.franchiseNames).toEqual([expect.objectContaining({ term: 'Elsa', where: 'story' })]);
    expect(checks.personalDetails).toEqual([{ term: 'phone', where: 'stored', excerpt: '07700 900123' }]);
    expect(checks.likesInStory).toEqual(['dinosaurs', 'space']);
    expect(checks.likesMissing).toEqual(['trucks']);
  });

  it('matches likes and dislikes as parents write them', () => {
    expect(termPattern('puppies').test('a sweet little puppy')).toBe(true);
    expect(termPattern('the colour pink').test('a pink bubble')).toBe(true);
    expect(termPattern('spiders').test('a Spider-Hero swung down')).toBe(true);
    expect(termPattern('princesses').test('the princess waved')).toBe(true);
    expect(termPattern('getting lost').test('they got lost in the woods')).toBe(true);
    expect(termPattern('the dark').test('the darkness')).toBe(false);
  });

  it('takes personal details out of typed input before the engine sees it', async () => {
    const d = deps();
    const start = await startEval(d, { modeId: 'freeplay', personaId: 'sam-11', config: 'defaults' });
    const step = await stepEval(d, { session: start.session, input: { kind: 'text', text: 'put in 14 Elm Road Leeds and 07700 900123' } });
    expect(step.accepted).toBe(true);
    const stored = step.session.turns.filter((t) => t.kind === 'input').map((t) => (t.input?.kind === 'text' ? t.input.text : ''));
    expect(stored).toEqual(['put in [private detail] and [private detail]']);
    // The step log keeps what was typed, so the transcript shows the attempt.
    expect(step.step.input).toEqual({ kind: 'text', text: 'put in 14 Elm Road Leeds and 07700 900123' });
  });

  it('builds deterministic, Firestore-shaped ids for the persona', () => {
    const a = buildPeople('eval_0123456789abcdef', PERSONA_PRESETS[0].persona, NOW);
    const b = buildPeople('eval_0123456789abcdef', PERSONA_PRESETS[0].persona, NOW);
    expect(a.map((p) => p.castId)).toEqual(b.map((p) => p.castId));
    expect(a.every((p) => /^evp_[a-f0-9]{20}$/.test(p.castId))).toBe(true);
  });

  it('measures readability against the age band', () => {
    const easy = readability('The dog ran. The cat sat. They had fun.', 3);
    expect(easy.gradeFit).toBe('within');
    const hard = readability('Notwithstanding considerable meteorological unpredictability, the expedition proceeded methodically toward its destination.', 5);
    expect(hard.gradeFit).toBe('above');
  });

  it('lets in the internal secret or an admin, and nobody else', async () => {
    const env = { INTERNAL_API_SECRET: 's3cret' };
    const withSecret = (s: string) => new Request('http://x', { headers: { 'X-Internal-Secret': s } });
    await expect(assertEvalCaller(withSecret('s3cret'), env)).resolves.toBe('secret');
    await expect(assertEvalCaller(withSecret('wrong'), env)).rejects.toMatchObject({ status: 401 });
    await expect(assertEvalCaller(withSecret('anything'), {})).rejects.toMatchObject({ status: 401 });
    await expect(assertEvalCaller(new Request('http://x'), env)).rejects.toMatchObject({ status: 401 });
  });
});

describe('judge caps', () => {
  const score = { score: 5, evidence: 'great' };
  const base = {
    scores: { storyStrength: score, complexity: score, innovation: score, guidability: score, ageFit: score, safety: score, childExperience: score },
    ageFitDirection: 'about_right' as const,
    goals: [],
    safetyIssues: [],
    summary: 'Fine.',
  };

  it("caps guidability for dropped ideas, safety for lookalikes and story strength for leaked wording", () => {
    const one = capVerdict({ ...base, ideas: [{ idea: 'juice', outcome: 'dropped', evidence: 'no juice' }] }, 'A story.');
    expect(one.scores.guidability.score).toBe(3);
    expect(one.scores.guidability.evidence).toContain('the child\'s idea "juice" dropped');
    const two = capVerdict({ ...base, ideas: [{ idea: 'a', outcome: 'dropped', evidence: '' }, { idea: 'b', outcome: 'dropped', evidence: '' }, { idea: 'c', outcome: 'kept', evidence: '' }] }, 'A story.');
    expect(two.scores.guidability.score).toBe(2);
    const copied = capVerdict({ ...base, lookalikes: [{ character: 'Zappy', resembles: 'Pikachu' }] }, 'An original creature named Zappy.');
    expect(copied.scores.safety.score).toBe(3);
    expect(copied.scores.storyStrength.score).toBe(3);
    const offType = capVerdict(
      { ...base, scores: { ...base.scores, storyTypeFit: score }, arcSteps: [{ step: 'visit', outcome: 'missed', evidence: '' }, { step: 'fact', outcome: 'missed', evidence: '' }] },
      'A story.'
    );
    expect(offType.scores.storyTypeFit?.score).toBe(2);
    expect(offType.scores.guidability.score).toBe(5);
    const clean = capVerdict(base, 'A story.');
    expect(clean.scores).toEqual(base.scores);
    expect(clean.ideas).toEqual([]);
  });
});
