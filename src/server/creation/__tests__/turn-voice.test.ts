import { beforeEach, describe, expect, it, vi } from 'vitest';

const enforcePersonaScope = vi.fn();
vi.mock('@/lib/persona.server', () => ({
  enforcePersonaScope: (...args: unknown[]) => enforcePersonaScope(...args),
}));

import { createStory, submitTurn } from '../service';
import { iconFor, pictureFor } from '../turn-pictures';
import { dressTurn, narrationTextOf, type TurnVoiceDeps } from '../turn-voice';
import type { StoryContext } from '../context';
import { createBench, key, seed, user, type Bench } from './helpers';

function voiceDeps(overrides: Partial<TurnVoiceDeps> = {}) {
  const spoken: string[] = [];
  const deps: TurnVoiceDeps = {
    ai: {
      call: vi.fn(async (options: { run: (m: { model: string }) => Promise<unknown>; logPrompt?: string }) => {
        const result = await options.run({ model: 'elevenlabs/eleven_flash_v2_5' });
        return { result, model: { model: 'elevenlabs/eleven_flash_v2_5' }, attempts: 1 };
      }) as unknown as TurnVoiceDeps['ai']['call'],
    },
    tts: vi.fn(async ({ text }: { text: string }) => {
      spoken.push(text);
      return Buffer.from(`mp3:${text}`);
    }),
    blobs: { save: async (storagePath) => ({ storagePath, url: `https://storage.test/${storagePath}` }) },
    testMode: () => false,
    ...overrides,
  };
  return { deps, spoken };
}

function ctxWith(readAloud: StoryContext['readAloud']): StoryContext {
  const person = (castId: string, displayName: string, extra: Record<string, unknown> = {}) => ({ castId, displayName, ...extra });
  return {
    storyId: 'st_1',
    ownerUid: 'p1',
    hero: person('c1', 'Emma'),
    roster: [person('c1', 'Emma', { namePronunciation: 'Em-ah' }), person('ch1', 'Rex', { avatarUrl: 'https://img.test/rex.png' }), person('ch9', 'Pip')],
    readAloud,
  } as unknown as StoryContext;
}

const reply = () => ({
  index: 2,
  kind: 'prompt' as const,
  prompt: '[[cast:c1]] lands on an island. What is waiting there?',
  options: [
    { id: 'A', text: 'A treasure chest, half hidden in the sand', display: 'A treasure chest, half hidden in the sand', preselected: false },
    { id: 'B', text: '[[cast:ch1]] wagging and holding a map', display: 'Rex wagging and holding a map', preselected: false },
    { id: 'C', text: 'Something nobody has a word for', display: 'Something nobody has a word for', preselected: false },
  ],
});

describe('option pictures', () => {
  it('pick the icon for the earliest word the table knows', () => {
    expect(iconFor('A treasure chest, half hidden in the sand')).toBe('treasure');
    expect(iconFor('A tall tree with a treehouse at the top')).toBe('tree');
    expect(iconFor('Climb into the rocket ships')).toBe('run');
    expect(iconFor('Follow the puppies')).toBe('run');
    expect(iconFor('Two puppies')).toBe('dog');
    expect(iconFor('Something nobody has a word for')).toBeNull();
  });

  it('show a named cast member before any icon, but never the hero', () => {
    const avatarOf = (id: string) => (id === 'ch1' ? 'https://img.test/rex.png' : null);
    expect(pictureFor({ text: '[[cast:c1]] and [[cast:ch1]] dig for treasure', display: '' }, 'c1', avatarOf)).toEqual({
      kind: 'cast',
      castId: 'ch1',
      avatarUrl: 'https://img.test/rex.png',
    });
    expect(pictureFor({ text: '[[cast:ch9]] waves', display: 'Pip waves' }, 'c1', avatarOf)).toEqual({ kind: 'cast', castId: 'ch9', avatarUrl: null });
    expect(pictureFor({ text: '[[cast:c1]] looks for treasure', display: 'Emma looks for treasure' }, 'c1', avatarOf)).toEqual({ kind: 'icon', icon: 'look' });
  });
});

describe('dressTurn', () => {
  it('reads the prompt and each option aloud in the child’s voice, with names as pronounced', async () => {
    const { deps, spoken } = voiceDeps();
    const dressed = await dressTurn(deps, ctxWith({ on: true, voiceId: 'voice-1' }), reply());
    expect(dressed.options?.map((o) => o.picture)).toEqual([
      { kind: 'icon', icon: 'treasure' },
      { kind: 'cast', castId: 'ch1', avatarUrl: 'https://img.test/rex.png' },
      null,
    ]);
    expect(dressed.narration).toMatchObject({
      voiceId: 'voice-1',
      promptUrl: expect.stringMatching(/^https:\/\/storage\.test\/stories\/st_1\/turns\/2\/prompt-.+\.mp3$/),
      optionUrls: { A: expect.stringContaining('/option-A-'), B: expect.stringContaining('/option-B-'), C: expect.stringContaining('/option-C-') },
    });
    expect(spoken).toContain('Em-ah lands on an island. What is waiting there?');
    expect(spoken).toContain('Rex wagging and holding a map');
    expect(deps.tts).toHaveBeenCalledWith(expect.objectContaining({ voiceId: 'voice-1', modelId: 'eleven_flash_v2_5' }));
  });

  it('makes no narration while "Read to me" is off, and pictures only without voice dependencies', async () => {
    const { deps } = voiceDeps();
    const off = await dressTurn(deps, ctxWith({ on: false, voiceId: 'voice-1' }), reply());
    expect(off.narration).toBeNull();
    expect(deps.tts).not.toHaveBeenCalled();
    const none = await dressTurn(undefined, ctxWith({ on: true, voiceId: 'voice-1' }), reply());
    expect(none.narration).toBeUndefined();
    expect(none.options?.[0].picture).toEqual({ kind: 'icon', icon: 'treasure' });
  });

  it('leaves a clip that fails as null without failing the turn', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { deps } = voiceDeps({
      tts: vi.fn(async ({ text }: { text: string }) => {
        if (text.startsWith('Rex')) throw new Error('ElevenLabs is down');
        return Buffer.from('mp3');
      }),
    });
    const dressed = await dressTurn(deps, ctxWith({ on: true, voiceId: 'voice-1' }), reply());
    expect(dressed.narration?.optionUrls.B).toBeNull();
    expect(dressed.narration?.optionUrls.A).toEqual(expect.any(String));
    expect(dressed.narration?.promptUrl).toEqual(expect.any(String));
  });

  it('leaves done turns alone', async () => {
    const { deps } = voiceDeps();
    const done = { index: 9, kind: 'done' as const };
    expect(await dressTurn(deps, ctxWith({ on: true, voiceId: 'v' }), done)).toBe(done);
  });

  it('says names as written when there is no pronunciation, and "a friend" for unknown tokens', () => {
    const ctx = ctxWith({ on: true, voiceId: 'v' });
    expect(narrationTextOf(ctx, '[[cast:ch1]]  and [[cast:zzz]] wave')).toBe('Rex and a friend wave');
  });
});

describe('creation stores the dressed turn', () => {
  let bench: Bench;
  beforeEach(async () => {
    enforcePersonaScope.mockReset();
    enforcePersonaScope.mockResolvedValue({ ok: true, persona: null });
    bench = createBench({ testMode: true });
    await seed(bench.db);
  });

  it('writes pictures and narration on every prompt turn once the parent turned spoken choices on', async () => {
    await bench.db.collection('children').doc('c1').update({ spokenTurns: true });
    const { deps } = voiceDeps();
    const services = { ...bench.services, voice: deps };
    const created = await createStory(services, user('p1'), { childId: 'c1', modeId: 'wizard', idempotencyKey: key() });
    expect(created.turn.narration?.voiceId).toEqual(expect.any(String));
    expect(created.turn.narration?.promptUrl).toEqual(expect.stringContaining(`stories/${created.storyId}/turns/0/prompt-`));
    const stored = (await bench.db.collection('stories').doc(created.storyId).collection('turns').doc('0000').get()).data();
    expect(stored?.narration).toEqual(created.turn.narration);
    expect(stored?.options.every((o: { picture?: unknown }) => o.picture !== undefined)).toBe(true);

    const optionId = created.turn.options![0].id;
    const next = await submitTurn(services, user('p1'), created.storyId, { input: { kind: 'choice', optionId }, idempotencyKey: key() });
    if (next.turn.kind === 'prompt') expect(next.turn.narration?.promptUrl).toEqual(expect.stringContaining('/turns/2/prompt-'));
  });

  it('makes no narration until the parent turns spoken choices on (off by default), but still pictures', async () => {
    const { deps } = voiceDeps();
    const created = await createStory({ ...bench.services, voice: deps }, user('p1'), { childId: 'c1', modeId: 'wizard', idempotencyKey: key() });
    expect(created.turn.narration).toBeNull();
    expect(created.turn.options?.every((o) => o.picture !== undefined)).toBe(true);
    expect(deps.tts).not.toHaveBeenCalled();
  });
});
