import { beforeEach, describe, expect, it, vi } from 'vitest';

const enforcePersonaScope = vi.fn();
vi.mock('@/lib/persona.server', () => ({
  enforcePersonaScope: (...args: unknown[]) => enforcePersonaScope(...args),
}));

import { stories } from '../../data/repositories';
import { storyTypeAuthoredSchema } from '@/lib/story-type-schema';
import { createStory, submitTurn } from '../service';
import { createBench, key, seed, user, type Bench } from './helpers';

/**
 * The cast is the only way into a story (engines/newcomers.ts): whoever a turn brings in is cast on
 * that turn, a story type's own characters are cast at the start, and a made-up name nobody
 * declared is cast too, so the Book draws everyone the text names.
 */
const p1 = user('p1');
let bench: Bench;

beforeEach(async () => {
  enforcePersonaScope.mockReset();
  enforcePersonaScope.mockResolvedValue({ ok: true, persona: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  bench = createBench({ testMode: false });
  await seed(bench.db);
});

const calls = (flow: string) => bench.ai.mock.calls.map(([c]) => c as Record<string, unknown>).filter((c) => c.flowName === flow);
const promptOf = (c: Record<string, unknown>) => String(c.system ?? c.prompt);
const namesGiven = (flow: string): string[] => /A new character you make up takes one of these names: ([^.]+)\./.exec(promptOf(calls(flow)[0]))![1].split(', ');
const charactersOf = async (ids: string[]) => Promise.all(ids.map(async (id) => (await bench.db.collection('characters').doc(id).get()).data()!));

async function storyOf(storyId: string) {
  return stories.using(bench.db).require(storyId);
}

function beat(continuation: string, newCharacters: unknown[] = []) {
  return {
    storyContinuation: continuation,
    scene: { presentActors: ['[[cast:c1]]'], location: 'the stage' },
    options: [{ id: 'A', text: 'Dance' }, { id: 'B', text: 'Sing' }, { id: 'C', text: 'Wave' }],
    newCharacters,
  };
}

describe('the cast is the only way into a story', () => {
  it('a character a beat brings in is cast on that turn: introduced, a token in the text, a story character', async () => {
    let name = '';
    bench.ai.respond('adventure.beat', (o: Record<string, unknown>) => {
      name = /A new character you make up takes one of these names: ([^,]+),/.exec(String(o.system ?? o.prompt))![1];
      return beat(`[[cast:c1]] meets ${name} at the stage door. ${name} waves.`, [{ name, label: 'a tall dancer in a silver jacket', type: 'Friend' }]);
    });
    bench.ai.respond('adventure.ledger', {});
    const created = await createStory(bench.services, p1, { childId: 'c1', modeId: 'adventure', storyTypeId: 'quest', idempotencyKey: key() });

    const [castId] = created.turn.introducedCast;
    expect(castId).toBeDefined();
    expect(created.turn.prompt).toBe(`[[cast:c1]] meets [[cast:${castId}]] at the stage door. [[cast:${castId}]] waves.`);
    expect((await storyOf(created.storyId)).cast.map((m) => m.castId)).toContain(castId);
    const [character] = await charactersOf([castId]);
    expect(character).toMatchObject({ displayName: name, origin: 'story', originStoryId: created.storyId });
    expect(promptOf(calls('adventure.beat')[0])).toContain('list them in "newCharacters"');
  });

  it('a made-up name the beat did not declare is cast anyway, described from the sentences that name it', async () => {
    let name = '';
    bench.ai.respond('adventure.beat', (o: Record<string, unknown>) => {
      name = /A new character you make up takes one of these names: [^,]+, ([^,]+),/.exec(String(o.system ?? o.prompt))![1];
      return beat(`[[cast:c1]] dances. The coach, ${name}, purrs like a big orange tiger.`);
    });
    bench.ai.respond('adventure.ledger', {});
    bench.ai.respond('adventure.characterProfile', (o: Record<string, unknown>) => {
      expect(String(o.prompt)).toContain('purrs like a big orange tiger');
      return { description: 'A big orange tiger who coaches dance.', pronouns: 'he/him', likes: ['dancing'], dislikes: ['rain'] };
    });
    const created = await createStory(bench.services, p1, { childId: 'c1', modeId: 'adventure', storyTypeId: 'quest', idempotencyKey: key() });
    const [castId] = created.turn.introducedCast;
    expect(created.turn.prompt).toContain(`The coach, [[cast:${castId}]], purrs`);
    const [character] = await charactersOf([castId]);
    expect(character).toMatchObject({ displayName: name, description: 'A big orange tiger who coaches dance.' });
  });

  it('a declared name with a title ("Coach Percy") is one character, not two', async () => {
    bench.ai.respond('adventure.beat', (o: Record<string, unknown>) => {
      const name = /A new character you make up takes one of these names: ([^,]+),/.exec(String(o.system ?? o.prompt))![1];
      return beat(`[[cast:c1]] meets Coach ${name}. Coach ${name} purrs, and ${name} grins.`, [{ name: `Coach ${name}`, label: 'a tiger who teaches dance', type: 'Other' }]);
    });
    bench.ai.respond('adventure.ledger', {});
    const created = await createStory(bench.services, p1, { childId: 'c1', modeId: 'adventure', storyTypeId: 'quest', idempotencyKey: key() });
    expect(created.turn.introducedCast).toHaveLength(1);
    const id = created.turn.introducedCast[0];
    expect(created.turn.prompt).toMatch(new RegExp(`meets \\[\\[cast:${id}\\]\\]\\. \\[\\[cast:${id}\\]\\] purrs`));
  });

  it("a story type's own characters are cast before its first beat, with their look kept word for word", async () => {
    const look = 'a big friendly tiger, bright orange with bold black stripes, round goggly eyes and a huge toothy grin';
    await bench.db.collection('storyTypes').doc('quest').update({
      characters: [
        { role: 'the dance coach', type: 'Other', look },
        { role: 'the first bandmate', type: 'Friend', look: 'a girl of six with two puffy bunches and a silver jacket', name: 'Juno' },
      ],
    });
    bench.ai.respond('adventure.beat', (o: Record<string, unknown>) => {
      const system = String(o.system ?? o.prompt);
      const coach = /- the dance coach: (\[\[cast:[^\]]+\]\])/.exec(system)![1];
      return beat(`[[cast:c1]] meets ${coach}.`);
    });
    bench.ai.respond('adventure.ledger', {});
    const created = await createStory(bench.services, p1, { childId: 'c1', modeId: 'adventure', storyTypeId: 'quest', idempotencyKey: key() });

    expect(created.turn.introducedCast).toHaveLength(2);
    const [coach, bandmate] = await charactersOf(created.turn.introducedCast);
    expect(coach.description).toBe(`the dance coach: ${look}`);
    expect(bandmate.displayName).toBe('Juno');
    expect(promptOf(calls('adventure.beat')[0])).toContain("=== THIS STORY'S OWN CHARACTERS ===");
    expect(created.turn.prompt).toBe(`[[cast:c1]] meets [[cast:${created.turn.introducedCast[0]}]].`);
    // The next beat does not cast them again.
    await submitTurn(bench.services, p1, created.storyId, { input: { kind: 'choice', optionId: 'A' }, idempotencyKey: key() });
    expect((await storyOf(created.storyId)).cast).toHaveLength(3);
  });

  it('a finished story names no one outside its cast: newcomers the final story declares are cast with it', async () => {
    bench.ai.respond('guided.respond', { question: 'Go?', options: [], isStoryComplete: false, finalStory: '', questionPhase: 'opening' });
    const created = await createStory(bench.services, p1, { childId: 'c1', modeId: 'guided', idempotencyKey: key() });
    const name = namesGiven('guided.respond')[2];
    bench.ai.respond('guided.respond', {
      question: '',
      options: [],
      isStoryComplete: true,
      finalStory: `[[cast:c1]] looked up at the stars with ${name}. They were so bright! Then [[cast:c1]] and ${name} went home to bed.`,
      questionPhase: 'complete',
      newCharacters: [{ name, label: 'a small owl with round glasses', type: 'Pet' }],
    });
    bench.ai.respond('story.finish.synopsis', 'Emma looks at the stars');
    bench.ai.respond('story.finish.title', 'Stars');
    await submitTurn(bench.services, p1, created.storyId, { input: { kind: 'text', text: 'Stars!' }, idempotencyKey: key() });
    await bench.drain();
    const story = await storyOf(created.storyId);
    const owl = story.cast.find((m) => m.castId !== 'c1')!;
    expect(story.text).toBe(`[[cast:c1]] looked up at the stars with [[cast:${owl.castId}]]. They were so bright! Then [[cast:c1]] and [[cast:${owl.castId}]] went home to bed.`);
    const [character] = await charactersOf([owl.castId]);
    expect(character.displayName).toBe(name);
  });

  it('a list name at the start of a sentence only is a word, not a character', async () => {
    bench.ai.respond('guided.respond', { question: 'Go?', options: [], isStoryComplete: false, finalStory: '', questionPhase: 'opening' });
    const created = await createStory(bench.services, p1, { childId: 'c1', modeId: 'guided', idempotencyKey: key() });
    const name = namesGiven('guided.respond')[0];
    const text = `[[cast:c1]] looked up at the stars. ${name} was the word on the sign. Then [[cast:c1]] went home to bed.`;
    bench.ai.respond('guided.respond', { question: '', options: [], isStoryComplete: true, finalStory: text, questionPhase: 'complete' });
    bench.ai.respond('story.finish.synopsis', 'Emma looks at the stars');
    bench.ai.respond('story.finish.title', 'Stars');
    await submitTurn(bench.services, p1, created.storyId, { input: { kind: 'text', text: 'Stars!' }, idempotencyKey: key() });
    await bench.drain();
    expect((await storyOf(created.storyId)).cast.map((m) => m.castId)).toEqual(['c1']);
  });

  it('a story type lists each character role once and at most four', () => {
    const base = {
      name: 'X',
      shortDescription: 'Y',
      arcTemplate: { steps: [{ id: 'a', label: 'A' }] },
      promptConfig: { roleDefinition: 'R', storyBeatInstructions: 'S' },
    };
    const coach = { role: 'the coach', type: 'Other', look: 'a tiger' };
    expect(storyTypeAuthoredSchema.safeParse({ ...base, characters: [coach] }).success).toBe(true);
    expect(storyTypeAuthoredSchema.safeParse({ ...base, characters: [coach, { ...coach, role: 'The Coach' }] }).success).toBe(false);
    expect(storyTypeAuthoredSchema.safeParse({ ...base, characters: Array.from({ length: 5 }, (_, i) => ({ ...coach, role: `r${i}` })) }).success).toBe(false);
  });
});
