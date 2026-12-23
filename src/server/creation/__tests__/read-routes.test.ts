import { beforeEach, describe, expect, it, vi } from 'vitest';

const enforcePersonaScope = vi.fn();
vi.mock('@/lib/persona.server', () => ({
  enforcePersonaScope: (...args: unknown[]) => enforcePersonaScope(...args),
}));

const verifyUserToken = vi.fn();
vi.mock('@/server/http/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../http/auth')>();
  return { ...actual, verifyUserToken: (...args: unknown[]) => verifyUserToken(...args) };
});

let bench: import('./helpers').Bench;
vi.mock('@/server/creation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../index')>();
  return { ...actual, getCreationServiceDeps: async () => bench.services, getCreationReadDb: async () => bench.db };
});

import { UnauthenticatedError } from '../../errors';
import { GET as listRoute } from '@/app/api/stories/route';
import { GET as getRoute } from '@/app/api/stories/[storyId]/route';
import { GET as musicRoute } from '@/app/api/stories/[storyId]/music/route';
import { GET as modesRoute } from '@/app/api/creation-modes/route';
import { GET as adminListRoute } from '@/app/api/admin/stories/route';
import { createStory, submitTurn } from '../service';
import { stories } from '../../data/repositories';
import { Timestamp } from 'firebase-admin/firestore';
import { createBench, key, seed, user } from './helpers';

const p1 = user('p1');

function get(path: string) {
  return new Request(`https://app.test${path}`, { method: 'GET' });
}

async function call(response: Promise<Response>) {
  const res = await response;
  return { status: res.status, body: await res.json() };
}

const list = (childId: string) => call(listRoute(get(`/api/stories?childId=${childId}`)));
const read = (storyId: string) => call(getRoute(get(`/api/stories/${storyId}`), { params: Promise.resolve({ storyId }) }));

beforeEach(async () => {
  enforcePersonaScope.mockReset();
  enforcePersonaScope.mockResolvedValue({ ok: true, persona: null });
  verifyUserToken.mockReset();
  verifyUserToken.mockResolvedValue(p1);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  bench = createBench({ testMode: true });
  await seed(bench.db);
});

async function finishedWizardStory(): Promise<string> {
  const created = await createStory(bench.services, p1, { childId: 'c1', modeId: 'wizard', idempotencyKey: key() });
  for (let i = 0; i < 4; i++) {
    await submitTurn(bench.services, p1, created.storyId, { input: { kind: 'choice', optionId: 'A' }, idempotencyKey: key() });
  }
  await bench.drain();
  return created.storyId;
}

describe('GET /api/stories and /api/stories/{id}', () => {
  it('require a user token and validate the child', async () => {
    verifyUserToken.mockRejectedValue(new UnauthenticatedError('Missing ID token'));
    expect((await list('c1')).status).toBe(401);
    expect((await read('x')).status).toBe(401);
    expect((await call(modesRoute(get('/api/creation-modes')))).status).toBe(401);
    verifyUserToken.mockResolvedValue(p1);
    expect((await list('')).status).toBe(400);
    expect((await list('nope')).body.error.code).toBe('CHILD_NOT_FOUND');
    expect((await read('missing')).body.error.code).toBe('STORY_NOT_FOUND');
  });

  it("list the child's Stories newest first with names, leave hidden ones out, and deny other families", async () => {
    // The free tier has one story: start the others before one completes.
    const creating = await createStory(bench.services, p1, { childId: 'c1', modeId: 'wizard', idempotencyKey: key() });
    const hidden = await createStory(bench.services, p1, { childId: 'c1', modeId: 'wizard', idempotencyKey: key() });
    await stories.using(bench.db).update(hidden.storyId, { hiddenAt: Timestamp.fromMillis(1) });
    const done = await finishedWizardStory();

    const response = await list('c1');
    expect(response.status).toBe(200);
    const ids = response.body.data.stories.map((s: { id: string }) => s.id);
    expect(new Set(ids)).toEqual(new Set([done, creating.storyId]));
    const complete = response.body.data.stories.find((s: { id: string }) => s.id === done);
    expect(complete).toMatchObject({ status: 'complete', modeId: 'wizard', childId: 'c1', title: "Emma's Big Day" });
    expect(complete.text).toContain('Emma');
    expect(complete.text).not.toContain('[[cast:');
    expect(complete.cast[0]).toMatchObject({ castId: 'c1', role: 'hero', displayName: 'Emma', kind: 'child' });
    expect(response.body.data.stories.find((s: { id: string }) => s.id === creating.storyId)).toMatchObject({ status: 'creating', text: null, title: null });

    verifyUserToken.mockResolvedValue(user('p2'));
    expect((await list('c1')).status).toBe(403);
    expect((await read(done)).status).toBe(403);
  });

  it('return one Story with its turns as the child sees them, and apply the persona scope', async () => {
    const created = await createStory(bench.services, p1, { childId: 'c1', modeId: 'wizard', idempotencyKey: key() });
    await submitTurn(bench.services, p1, created.storyId, { input: { kind: 'choice', optionId: 'B' }, idempotencyKey: key() });
    const response = await read(created.storyId);
    expect(response.status).toBe(200);
    const { story, turns } = response.body.data;
    expect(story).toMatchObject({ id: created.storyId, status: 'creating', turnCount: 3 });
    expect(turns.map((t: { index: number; kind: string }) => [t.index, t.kind])).toEqual([
      [0, 'prompt'],
      [1, 'input'],
      [2, 'prompt'],
    ]);
    expect(turns[0]).toMatchObject({ role: 'ai', expects: 'choice' });
    expect(turns[0].options[0]).toEqual({ id: expect.any(String), display: expect.any(String), preselected: false, picture: null });
    expect(turns[0]).not.toHaveProperty('prompt');
    expect(turns[1].inputDisplay).toBeTruthy();

    enforcePersonaScope.mockResolvedValue({ ok: false, status: 403, code: 'PERSONA_SCOPE_MISMATCH', message: 'mismatch' });
    expect((await read(created.storyId)).body.error.code).toBe('PERSONA_SCOPE_MISMATCH');
    expect((await list('c1')).body.error.code).toBe('PERSONA_SCOPE_MISMATCH');
  });

  it('treat a document written by the retired flows as not found', async () => {
    await bench.db.collection('stories').doc('legacy1').set({ parentUid: 'p1', childId: 'c1', storyText: 'Once.' });
    expect((await read('legacy1')).body.error.code).toBe('STORY_NOT_FOUND');
    expect((await list('c1')).body.data.stories).toEqual([]);
  });
});

describe('GET /api/admin/stories', () => {
  const adminList = (ownerUid: string) => call(adminListRoute(get(`/api/admin/stories?ownerUid=${ownerUid}`)));

  it("lists one family's Stories across its children for an admin, hidden ones left out", async () => {
    const hidden = await createStory(bench.services, p1, { childId: 'c1', modeId: 'wizard', idempotencyKey: key() });
    await stories.using(bench.db).update(hidden.storyId, { hiddenAt: Timestamp.fromMillis(1) });
    const done = await finishedWizardStory();
    await bench.db.collection('stories').doc('legacy1').set({ parentUid: 'p1', childId: 'c1', storyText: 'Once.' });

    verifyUserToken.mockResolvedValue(user('admin', { isAdmin: true }));
    const response = await adminList('p1');
    expect(response.status).toBe(200);
    expect(response.body.data.stories.map((s: { id: string }) => s.id)).toEqual([done]);
    expect(response.body.data.stories[0]).toMatchObject({ childId: 'c1', status: 'complete', title: "Emma's Big Day" });
    expect((await adminList('')).status).toBe(400);
    expect((await adminList('nobody')).body.data.stories).toEqual([]);
  });

  it('refuses anyone who is not an admin', async () => {
    expect((await adminList('p1')).status).toBe(403);
    verifyUserToken.mockRejectedValue(new UnauthenticatedError('Missing ID token'));
    expect((await adminList('p1')).status).toBe(401);
  });
});

describe('GET /api/creation-modes', () => {
  const modesFor = async (childId: string) => call(modesRoute(get(`/api/creation-modes?childId=${childId}`)));
  const born = (age: number) => `${new Date().getFullYear() - age}-01-01`; // `age` since 1 January
  const setAge = (age: number) => bench.db.collection('children').doc('c1').set({ dateOfBirth: born(age) }, { merge: true });

  it('with a child: modes outside their ages are left out and the mode for the age leads', async () => {
    await bench.db.collection('storyGenerators').doc('beat').set({ enabledForKids: true }, { merge: true });
    await setAge(3);
    let modes = (await modesFor('c1')).body.data.modes as Array<{ modeId: string; recommended: boolean }>;
    expect(modes.map((m) => m.modeId)).not.toContain('friends'); // offered from 6
    expect(modes[0]).toMatchObject({ modeId: 'guided', recommended: true }); // recommended to 4
    expect(modes[1].modeId).toBe('adventure'); // every age, listed second
    expect(modes.filter((m) => m.recommended)).toHaveLength(1);

    await setAge(9);
    modes = (await modesFor('c1')).body.data.modes;
    expect(modes.map((m) => m.modeId)).toEqual(expect.arrayContaining(['friends', 'adventure']));
    expect(modes[0]).toMatchObject({ modeId: 'freeplay', recommended: true }); // recommended from 5
    expect(modes[1].modeId).toBe('adventure');

    await bench.db.collection('storyGenerators').doc('beat').set({ listSecond: false, order: 99 }, { merge: true });
    modes = (await modesFor('c1')).body.data.modes;
    expect(modes[modes.length - 1].modeId).toBe('adventure'); // back to its display order
  });

  it('stored bands replace the defaults, field by field; null removes a bound', async () => {
    await setAge(3);
    await bench.db.collection('storyGenerators').doc('friends').set({ ageFrom: null }, { merge: true });
    await bench.db.collection('storyGenerators').doc('wizard').set({ recommendFrom: 0, recommendTo: 3 }, { merge: true });
    await bench.db.collection('storyGenerators').doc('gemini4').set({ recommendTo: null }, { merge: true });
    const modes = (await modesFor('c1')).body.data.modes as Array<{ modeId: string; recommended: boolean }>;
    expect(modes.map((m) => m.modeId)).toContain('friends');
    expect(modes[0]).toMatchObject({ modeId: 'wizard', recommended: true });
  });

  it("someone else's child, or a missing one, is refused; no date of birth offers every mode", async () => {
    expect((await modesFor('k2')).status).toBe(403);
    expect((await modesFor('nobody')).status).toBe(404);
    await bench.db.collection('children').doc('c1').update({ dateOfBirth: null });
    const modes = (await modesFor('c1')).body.data.modes as Array<{ modeId: string; recommended: boolean }>;
    expect(modes.map((m) => m.modeId).sort()).toEqual(['freeplay', 'friends', 'guided', 'wizard']);
    expect(modes.find((m) => m.recommended)?.modeId).toBe('wizard');
  });

  it('lists live modes enabled for kids, kid-safe, with exactly one recommended', async () => {
    const response = await call(modesRoute(get('/api/creation-modes')));
    expect(response.status).toBe(200);
    const modes = response.body.data.modes as Array<{ modeId: string; name: string; recommended: boolean }>;
    // beat (adventure) is not enabled for kids in the seed.
    expect(modes.map((m) => m.modeId).sort()).toEqual(['freeplay', 'friends', 'guided', 'wizard']);
    expect(modes.filter((m) => m.recommended).map((m) => m.modeId)).toEqual(['wizard']);
    expect(modes.map((m) => m.name).join(' ')).not.toMatch(/gemini/i);
    expect(modes[0]).not.toHaveProperty('prompts');
    const guided = response.body.data.modes.find((m: { modeId: string }) => m.modeId === 'guided');
    expect(guided.guide).toEqual({ about: expect.stringMatching(/one step at a time/), howTo: expect.stringMatching(/own words/) });

    await bench.db.collection('storyGenerators').doc('wizard').set({ status: 'draft', enabledForKids: true }, { merge: true });
    const later = (await call(modesRoute(get('/api/creation-modes')))).body.data.modes as Array<{ modeId: string; recommended: boolean }>;
    expect(later.map((m) => m.modeId)).not.toContain('wizard');
    expect(later.filter((m) => m.recommended)).toHaveLength(1);
  });
});

describe('GET /api/stories/{id}/music', () => {
  const music = (storyId: string) => call(musicRoute(get(`/api/stories/${storyId}/music`), { params: Promise.resolve({ storyId }) }));

  it("returns the StoryType's track, else the mode's, and the child's preference", async () => {
    const created = await createStory(bench.services, p1, { childId: 'c1', modeId: 'wizard', idempotencyKey: key() });
    expect((await music(created.storyId)).body.data).toEqual({ audioUrl: null, source: null, musicEnabled: true });

    await bench.db.collection('storyGenerators').doc('wizard').set({ backgroundMusic: { audioUrl: 'https://music.test/wizard.mp3' } }, { merge: true });
    expect((await music(created.storyId)).body.data).toEqual({ audioUrl: 'https://music.test/wizard.mp3', source: 'mode', musicEnabled: true });

    await bench.db.collection('storyTypes').doc('quest').set({ backgroundMusic: { audioUrl: 'https://music.test/quest.mp3' } }, { merge: true });
    await bench.db.collection('stories').doc(created.storyId).update({ storyTypeId: 'quest' });
    await bench.db.collection('children').doc('c1').update({ musicEnabled: false });
    expect((await music(created.storyId)).body.data).toEqual({ audioUrl: 'https://music.test/quest.mp3', source: 'storyType', musicEnabled: false });

    verifyUserToken.mockResolvedValue(user('p2'));
    expect((await music(created.storyId)).status).toBe(403);
    verifyUserToken.mockResolvedValue(p1);
    expect((await music('missing')).body.error.code).toBe('STORY_NOT_FOUND');
  });

  it('falls back to a live StoryType\'s track when the type and mode have none', async () => {
    const created = await createStory(bench.services, p1, { childId: 'c1', modeId: 'wizard', idempotencyKey: key() });
    await bench.db.collection('storyTypes').doc('draft').set({ backgroundMusic: { audioUrl: 'https://music.test/draft.mp3' } }, { merge: true });
    expect((await music(created.storyId)).body.data.audioUrl).toBeNull(); // drafts never lend their music

    await bench.db.collection('storyTypes').doc('quest').set({ backgroundMusic: { audioUrl: 'https://music.test/quest.mp3' } }, { merge: true });
    await bench.db.collection('stories').doc(created.storyId).update({ storyTypeId: 'teen' }); // a type without music
    const first = (await music(created.storyId)).body.data;
    expect(first).toEqual({ audioUrl: 'https://music.test/quest.mp3', source: 'default', musicEnabled: true });
    expect((await music(created.storyId)).body.data).toEqual(first);
  });
});
