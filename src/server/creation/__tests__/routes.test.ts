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
let childPersona: string | null = null;
const deletedClips: string[] = [];
vi.mock('@/server/creation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../index')>();
  return {
    ...actual,
    getCreationServiceDeps: async () => bench.services,
    getCreationReadDb: async () => bench.db,
    getHiddenStoryDeps: async () => ({ db: bench.db, activeChildPersona: async () => childPersona, blobs: { delete: async (path: string) => void deletedClips.push(path) } }),
  };
});

import { Timestamp } from 'firebase-admin/firestore';
import { UnauthenticatedError } from '../../errors';
import { stories } from '../../data/repositories';
import { POST as createRoute } from '@/app/api/stories/route';
import { POST as turnRoute } from '@/app/api/stories/[storyId]/turns/route';
import { POST as hideRoute } from '@/app/api/stories/[storyId]/hide/route';
import { POST as unhideRoute } from '@/app/api/stories/[storyId]/unhide/route';
import { DELETE as deleteRoute } from '@/app/api/stories/[storyId]/route';
import { GET as hiddenRoute } from '@/app/api/stories/hidden/route';
import { GET as listRoute } from '@/app/api/stories/route';
import { POST as finishRoute } from '@/app/api/stories/[storyId]/finish/route';
import { createBench, ledgerUsed, NOW, seed, user } from './helpers';
import { ledgerWith } from '../../testing/free-plan';

function post(path: string, body?: unknown) {
  return new Request(`https://app.test${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const params = <T,>(value: T) => ({ params: Promise.resolve(value) });

async function call(response: Promise<Response>) {
  const res = await response;
  return { status: res.status, body: await res.json() };
}

const create = (body: Record<string, unknown>) => call(createRoute(post('/api/stories', body)));
const turn = (storyId: string, body: Record<string, unknown>) => call(turnRoute(post(`/api/stories/${storyId}/turns`, body), params({ storyId })));
const choice = (optionId: string, idempotencyKey: string) => ({ input: { kind: 'choice', optionId }, idempotencyKey });

beforeEach(async () => {
  enforcePersonaScope.mockReset();
  enforcePersonaScope.mockResolvedValue({ ok: true, persona: null });
  verifyUserToken.mockReset();
  verifyUserToken.mockResolvedValue(user('p1'));
  childPersona = null;
  deletedClips.length = 0;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  bench = createBench({ testMode: true });
  await seed(bench.db);
});

describe('story routes: auth, ownership, persona', () => {
  it('require a user token (401)', async () => {
    verifyUserToken.mockRejectedValue(new UnauthenticatedError('Missing ID token'));
    const responses = await Promise.all([
      create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0001' }),
      turn('s', choice('A', 'route-key-0002')),
      call(hideRoute(post('/api/stories/s/hide'), params({ storyId: 's' }))),
      call(unhideRoute(post('/api/stories/s/unhide'), params({ storyId: 's' }))),
      call(deleteRoute(new Request('https://app.test/api/stories/s', { method: 'DELETE' }), params({ storyId: 's' }))),
      call(hiddenRoute(new Request('https://app.test/api/stories/hidden?childId=c1'))),
      call(finishRoute(post('/api/stories/s/finish'), params({ storyId: 's' }))),
    ]);
    expect(responses.map((r) => r.status)).toEqual([401, 401, 401, 401, 401, 401, 401]);
  });

  it('validate bodies (400), and report missing children, modes and stories (404)', async () => {
    expect((await create({ childId: 'c1', modeId: 'wizard' })).status).toBe(400); // idempotency key required
    expect((await create({ childId: 'c1', modeId: 'chat', idempotencyKey: 'route-key-0003' })).status).toBe(400); // retired mode
    expect((await create({ childId: 'nope', modeId: 'wizard', idempotencyKey: 'route-key-0004' })).body.error.code).toBe('CHILD_NOT_FOUND');
    expect((await create({ childId: 'gone', modeId: 'wizard', idempotencyKey: 'route-key-0005' })).status).toBe(404);
    await bench.db.collection('storyGenerators').doc('gemini3').delete();
    expect((await create({ childId: 'c1', modeId: 'freeplay', idempotencyKey: 'route-key-0006' })).body.error.code).toBe('MODE_NOT_FOUND');
    expect((await turn('missing', choice('A', 'route-key-0007'))).status).toBe(404);
    // A legacy story (today's flows) is not a Story these routes act on.
    await bench.db.collection('stories').doc('legacy1').set({ parentUid: 'p1', childId: 'c1', storyText: 'Once.' });
    expect((await turn('legacy1', choice('A', 'route-key-0030'))).body.error.code).toBe('STORY_NOT_FOUND');
    expect((await turn('missing', { input: { kind: 'dance' }, idempotencyKey: 'route-key-0008' })).status).toBe(400);
    expect((await create({ childId: 'c1', modeId: 'wizard', castIds: ['other1234567890xyz'], idempotencyKey: 'route-key-0009' })).body.error.code).toBe('CAST_NOT_FOUND');
  });

  it("deny another family's child and story (403)", async () => {
    const own = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0010' });
    expect(own.status).toBe(201);
    verifyUserToken.mockResolvedValue(user('p2'));
    expect((await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0011' })).status).toBe(403);
    const storyId = own.body.data.storyId as string;
    expect((await turn(storyId, choice('A', 'route-key-0012'))).status).toBe(403);
    expect((await call(hideRoute(post(`/api/stories/${storyId}/hide`), params({ storyId })))).status).toBe(403);
  });

  it('apply the persona scope (403 PERSONA_SCOPE_MISMATCH) and give a child persona only modes enabled for kids', async () => {
    const own = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0013' });
    enforcePersonaScope.mockResolvedValue({ ok: false, status: 403, code: 'PERSONA_SCOPE_MISMATCH', message: 'mismatch' });
    expect((await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0014' })).body.error.code).toBe('PERSONA_SCOPE_MISMATCH');
    expect((await turn(own.body.data.storyId, choice('A', 'route-key-0015'))).body.error.code).toBe('PERSONA_SCOPE_MISMATCH');

    // As the child Emma: adventure (not enabled for kids) is refused; as the parent it is allowed.
    enforcePersonaScope.mockResolvedValue({ ok: true, persona: { uid: 'p1', childId: 'c1' } });
    expect((await create({ childId: 'c1', modeId: 'adventure', idempotencyKey: 'route-key-0016' })).body.error.code).toBe('MODE_NOT_FOR_KIDS');
    expect((await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0017' })).status).toBe(201);
    enforcePersonaScope.mockResolvedValue({ ok: true, persona: null });
    expect((await create({ childId: 'c1', modeId: 'adventure', idempotencyKey: 'route-key-0018' })).status).toBe(201);

    // A draft mode is refused to parents too.
    await bench.db.collection('storyGenerators').doc('gemini4').set({ status: 'draft', enabledForKids: true });
    expect((await create({ childId: 'c1', modeId: 'guided', idempotencyKey: 'route-key-0019' })).body.error.code).toBe('MODE_NOT_LIVE');
  });
});

describe('story routes: allowance and idempotency', () => {
  it('refuse to start when no story allowance is left (402), before creating anything', async () => {
    await bench.db.collection('entitlementLedgers').doc('p1').set(ledgerWith('story_allowance', 1, 1));
    const refused = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0020' });
    expect(refused).toMatchObject({ status: 402, body: { error: { code: 'ENTITLEMENT_LIMIT' } } });
    expect(bench.fake.store.size).toBe([...bench.fake.store.keys()].filter((k) => !k.startsWith('stories/')).length);
    expect(bench.ai).not.toHaveBeenCalled();
  });

  it('a repeated create returns the same Story and first turn (200)', async () => {
    const first = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0021' });
    const again = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0021' });
    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(again.body.data).toMatchObject({ storyId: first.body.data.storyId, created: false, turn: first.body.data.turn });
    const reused = await create({ childId: 'c1', modeId: 'friends', idempotencyKey: 'route-key-0021' });
    expect(reused.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('a repeated turn returns the same reply without a new turn; a different concurrent turn gets 409', async () => {
    const created = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0022' });
    const storyId = created.body.data.storyId as string;
    const first = await turn(storyId, choice('A', 'route-key-0023'));
    const repeat = await turn(storyId, choice('A', 'route-key-0023'));
    expect(first.status).toBe(201);
    expect(repeat).toMatchObject({ status: 200, body: { data: { created: false, turn: first.body.data.turn } } });
    expect((await stories.using(bench.db).require(storyId)).turnCount).toBe(3);

    // Hold the next turn inside the engine, then send a different one.
    bench.testMode.on = false;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    bench.ai.respond('wizard.askQuestion', async () => {
      await gate;
      return { question: 'Slow?', choices: [{ text: 'a' }, { text: 'b' }] };
    });
    const slow = turn(storyId, choice('A', 'route-key-0024'));
    await new Promise((resolve) => setTimeout(resolve, 10));
    const conflicting = await turn(storyId, choice('B', 'route-key-0025'));
    expect(conflicting).toMatchObject({ status: 409, body: { error: { code: 'TURN_CONFLICT' } } });
    const sameKey = await turn(storyId, choice('A', 'route-key-0024'));
    expect(sameKey).toMatchObject({ status: 409, body: { error: { code: 'TURN_IN_PROGRESS' } } });
    release();
    expect((await slow).status).toBe(201);
    expect((await turn(storyId, choice('A', 'route-key-0024'))).body.data.turn.promptDisplay).toBe('Slow?');
  });

  it('an expired claim does not block the next turn', async () => {
    const created = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0026' });
    const storyId = created.body.data.storyId as string;
    await stories.using(bench.db).update(storyId, { pendingTurn: { idempotencyKey: 'crashed-request', leaseUntil: Timestamp.fromMillis(NOW.getTime() - 1) } });
    expect((await turn(storyId, choice('A', 'route-key-0027'))).status).toBe(201);
  });
});

const hide = (storyId: string) => call(hideRoute(post(`/api/stories/${storyId}/hide`), params({ storyId })));
const unhide = (storyId: string) => call(unhideRoute(post(`/api/stories/${storyId}/unhide`), params({ storyId })));
const remove = (storyId: string) => call(deleteRoute(new Request(`https://app.test/api/stories/${storyId}`, { method: 'DELETE' }), params({ storyId })));
const hiddenList = (childId: string) => call(hiddenRoute(new Request(`https://app.test/api/stories/hidden?childId=${childId}`)));
const childList = (childId: string) => call(listRoute(new Request(`https://app.test/api/stories?childId=${childId}`)));

describe('hidden stories', () => {
  it("hides a story being made (idempotent): it leaves the child's list, refuses turns, charges nothing", async () => {
    const created = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0028' });
    const storyId = created.body.data.storyId as string;
    expect(await hide(storyId)).toMatchObject({ status: 200, body: { data: { storyId, hidden: true } } });
    expect((await hide(storyId)).status).toBe(200);
    expect((await stories.using(bench.db).get(storyId))?.status).toBe('creating');
    expect((await childList('c1')).body.data.stories).toEqual([]);
    expect((await turn(storyId, choice('A', 'route-key-0029'))).body.error.code).toBe('STORY_HIDDEN');
    expect((await call(finishRoute(post(`/api/stories/${storyId}/finish`), params({ storyId })))).body.error.code).toBe('STORY_NOT_FAILED');
    await bench.drain();
    expect(await ledgerUsed(bench.db)).toBe(0);
  });

  it('lets a grown-up list and unhide it, and the child carries on', async () => {
    const created = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0030' });
    const storyId = created.body.data.storyId as string;
    await hide(storyId);
    const listed = await hiddenList('c1');
    expect(listed.status).toBe(200);
    expect(listed.body.data.stories).toHaveLength(1);
    expect(listed.body.data.stories[0]).toMatchObject({ id: storyId, status: 'creating' });
    expect(typeof listed.body.data.stories[0].hiddenAt).toBe('string');
    expect(await unhide(storyId)).toMatchObject({ status: 200, body: { data: { hidden: false } } });
    expect((await hiddenList('c1')).body.data.stories).toEqual([]);
    expect((await childList('c1')).body.data.stories.map((s: { id: string }) => s.id)).toEqual([storyId]);
    expect((await turn(storyId, choice('A', 'route-key-0031'))).status).toBe(201);
  });

  it('keeps unhide, delete and the hidden list from a child (403 PARENT_ONLY)', async () => {
    const created = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0032' });
    const storyId = created.body.data.storyId as string;
    await hide(storyId);
    childPersona = 'c1';
    for (const response of [await unhide(storyId), await remove(storyId), await hiddenList('c1')]) {
      expect(response).toMatchObject({ status: 403, body: { error: { code: 'PARENT_ONLY' } } });
    }
    expect((await stories.using(bench.db).get(storyId))?.hiddenAt).toBeTruthy();
  });

  it('deletes an unfinished story with its turns, spoken clips and unkept story characters', async () => {
    const created = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0033' });
    const storyId = created.body.data.storyId as string;
    const [firstTurn] = (await bench.db.collection('stories').doc(storyId).collection('turns').get()).docs;
    await firstTurn.ref.update({
      narration: { voiceId: 'v', promptUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/stories%2Fs%2Fturns%2F0%2Fprompt-1.mp3?alt=media', optionUrls: {} },
    });
    await bench.db.collection('characters').doc('made').set({ ownerUid: 'p1', originStoryId: storyId, keep: null });
    await bench.db.collection('characters').doc('kept').set({ ownerUid: 'p1', originStoryId: storyId, keep: 'kept' });
    await hide(storyId);
    expect(await remove(storyId)).toMatchObject({ status: 200, body: { data: { storyId, deleted: true } } });
    expect((await bench.db.collection('stories').doc(storyId).get()).exists).toBe(false);
    expect((await bench.db.collection('stories').doc(storyId).collection('turns').get()).size).toBe(0);
    expect((await bench.db.collection('characters').doc('made').get()).exists).toBe(false);
    expect((await bench.db.collection('characters').doc('kept').get()).exists).toBe(true);
    expect(deletedClips).toEqual(['stories/s/turns/0/prompt-1.mp3']);
    expect((await remove(storyId)).status).toBe(404);
  });

  it('refuses to hide or delete a finished story (it is kept with its book)', async () => {
    const created = await create({ childId: 'c1', modeId: 'wizard', idempotencyKey: 'route-key-0034' });
    const storyId = created.body.data.storyId as string;
    await stories.using(bench.db).update(storyId, { status: 'complete' });
    expect((await hide(storyId)).body.error.code).toBe('STORY_NOT_HIDEABLE');
    expect((await remove(storyId)).body.error.code).toBe('STORY_HAS_BOOK');
  });
});
