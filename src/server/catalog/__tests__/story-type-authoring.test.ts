import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import { listStoryTypesForAge, loadStoryType } from '../../creation/story-types';
import { listStoryTypeSummaries, patchStoryType, putStoryType, readStoryType, recordStoryTypeMusic, type StoryTypeCaller } from '../story-type-authoring';
import type { VerifiedUser } from '../../http/auth';
import { STORY_TESTS, storyTypeContentHash } from '../story-type-tested';

const DIR = join(process.cwd(), 'docs/testing/creation-eval/2026-12-10-sprint5/story-types');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const load = (file: string) => JSON.parse(readFileSync(join(DIR, file), 'utf8')) as Record<string, unknown> & { id: string };

const user = (uid: string, claims: Record<string, unknown> = {}): StoryTypeCaller => ({
  kind: 'user',
  user: { uid, email: `${uid}@test.local`, claims: { uid, ...claims } } as unknown as VerifiedUser,
});
const mcpWriter: StoryTypeCaller = { kind: 'mcp', uid: 'w2', isAdmin: false, isWriter: true };
const admin = user('u1', { isAdmin: true });
const writer = user('w1', { isWriter: true });
const parent = user('p1');

function db() {
  return new FakeFirestore(() => Date.UTC(2026, 11, 10)).asFirestore();
}

/** A judged test of exactly this content, as a draft played inline under its id. */
async function judgedTestOf(d: ReturnType<typeof db>, doc: Record<string, unknown> & { id: string }) {
  await d.collection(STORY_TESTS).add({ storyTypeId: doc.id, storyTypeHash: storyTypeContentHash(doc), storyTypeVersion: null, draft: true, judged: true });
}

describe('story type authoring (one write path for storyTypes)', () => {
  it.each(files)('%s passes the check and is read back by the adventure engine', async (file) => {
    const d = db();
    const doc = load(file);
    await judgedTestOf(d, doc);
    const result = await putStoryType(d, mcpWriter, doc.id, { storyType: doc, replace: false });
    expect(result.created).toBe(true);
    const engine = await loadStoryType(d, doc.id);
    expect(engine?.arcSteps.length).toBeGreaterThan(0);
    expect(engine?.promptConfig.roleDefinition).toBeTruthy();
    expect(engine?.status).toBe(doc.status);
    expect(engine?.promptConfig.ledger).toEqual((doc.promptConfig as { ledger?: unknown }).ledger);
    // A child inside the band is offered it once it is live.
    const forAge = await listStoryTypesForAge(d, doc.ageFrom as number);
    expect(forAge.some((t) => t.storyTypeId === doc.id)).toBe(doc.status === 'live');
  });

  it('refuses to overwrite without replace, and keeps the previous version when replacing', async () => {
    const d = db();
    const doc = load('draft-pirate-map.json');
    await putStoryType(d, mcpWriter, doc.id, { storyType: { ...doc, status: 'draft' }, replace: false });
    await expect(putStoryType(d, mcpWriter, doc.id, { storyType: doc, replace: false })).rejects.toMatchObject({ status: 409, code: 'STORY_TYPE_EXISTS' });
    await judgedTestOf(d, { ...doc, name: 'The Pirate Map II' });
    const replaced = await putStoryType(d, admin, doc.id, { storyType: { ...doc, name: 'The Pirate Map II' }, replace: true });
    expect(replaced.created).toBe(false);
    expect((await readStoryType(d, doc.id)).name).toBe('The Pirate Map II');
    const history = await d.collection('storyTypes').doc(doc.id).collection('history').get();
    expect(history.docs.map((h) => h.data())).toMatchObject([{ name: 'The Pirate Map', status: 'draft', replacedBy: 'admin:u1' }]);
  });

  it('checks the shape the engine reads', async () => {
    const d = db();
    const doc = load('draft-rockpool-friends.json');
    const bad = async (storyType: Record<string, unknown>) => expect(putStoryType(d, writer, doc.id, { storyType, replace: false })).rejects.toMatchObject({ status: 400, code: 'INVALID_STORY_TYPE' });
    await bad({ ...doc, arcTemplate: { steps: [] } });
    await bad({ ...doc, promptConfig: { roleDefinition: 'x' } }); // no storyBeatInstructions
    await bad({ ...doc, ageFrom: 9, ageTo: 5 });
    await bad({ ...doc, surprise: true }); // unknown fields are refused
    await bad({ ...doc, tags: ['sea'] }); // removed fields too
    await bad({ ...doc, promptConfig: { ...(doc.promptConfig as object), warmupInstructions: 'Hi' } });
    await bad({ ...doc, promptConfig: { ...(doc.promptConfig as object), model: { name: 'googleai/gemini-2.5-pro' } } });
    await bad({ ...doc, backgroundMusic: { prompt: 'calm', audioUrl: 'https://x' } }); // the track is server-owned
    await bad({ ...doc, promptConfig: { ...(doc.promptConfig as object), pacing: 'zippy' } });
    await bad({ ...doc, promptConfig: { ...(doc.promptConfig as object), ledger: { threadKinds: [] } } });
    await bad({ ...doc, promptConfig: { ...(doc.promptConfig as object), ledger: { threadKinds: [{ kind: 'Clue!', meaning: 'x' }] } } });
    await expect(putStoryType(d, writer, 'other-id', { storyType: doc, replace: false })).rejects.toMatchObject({ status: 409, code: 'ID_MISMATCH' });
  });

  it('patches status and ages; a document not in the shape cannot be changed and is left out of the list', async () => {
    const d = db();
    const doc = load('draft-deep-ocean.json');
    await putStoryType(d, writer, doc.id, { storyType: { ...doc, status: 'draft' }, replace: false });
    await judgedTestOf(d, { ...doc, status: 'live', ageFrom: 9 });
    const live = await patchStoryType(d, writer, doc.id, { status: 'live', ageFrom: 9 });
    expect(live.summary).toMatchObject({ status: 'live', ageFrom: 9, ageTo: 12, lastWrittenBy: 'writer:w1', hasMusic: false });
    await expect(patchStoryType(d, writer, doc.id, { ageFrom: 13 })).rejects.toMatchObject({ status: 400 });
    await expect(patchStoryType(d, writer, 'missing', { status: 'live' })).rejects.toMatchObject({ status: 404 });
    await d.collection('storyTypes').doc('bare').set({ name: 'Bare', status: 'draft' });
    await expect(patchStoryType(d, writer, 'bare', { status: 'live' })).rejects.toMatchObject({ status: 400, code: 'INVALID_STORY_TYPE' });
    expect((await listStoryTypeSummaries(d)).map((t) => t.id)).toEqual([doc.id]);
    expect(await loadStoryType(d, 'bare')).toBeNull();
  });

  it('lets writers and admins write, and nobody else', async () => {
    const d = db();
    const doc = load('draft-moon-picnic.json');
    await expect(putStoryType(d, parent, doc.id, { storyType: doc, replace: false })).rejects.toMatchObject({ status: 403 });
    await expect(patchStoryType(d, parent, doc.id, { status: 'draft' })).rejects.toMatchObject({ status: 403 });
    await judgedTestOf(d, doc);
    await putStoryType(d, writer, doc.id, { storyType: doc, replace: false });
    expect((await readStoryType(d, doc.id)).lastWrittenBy).toBe('writer:w1');
  });

  it('keeps the music track across a replace, and refuses a replace when the document changed since it was read', async () => {
    const d = db();
    const doc = load('draft-rockpool-friends.json');
    await judgedTestOf(d, doc); // the music prompt is not part of what is tested
    const first = await putStoryType(d, writer, doc.id, { storyType: { ...doc, backgroundMusic: { prompt: 'gentle waves' } }, replace: false });
    await recordStoryTypeMusic(d, doc.id, { status: 'ready', audioUrl: 'https://storage.test/a.mp3', storagePath: 'story-types/a.mp3', durationMs: 45000 });
    const current = (await listStoryTypeSummaries(d))[0];
    expect(current.hasMusic).toBe(true);
    expect(current.updatedAt).toBe(first.summary.updatedAt); // the fake clock stands still
    // A replace from a current read, without the prompt, keeps the generated track.
    await putStoryType(d, writer, doc.id, { storyType: doc, replace: true, ifUpdatedAt: current.updatedAt ?? undefined });
    const stored = await readStoryType(d, doc.id);
    expect(stored.backgroundMusic).toMatchObject({ audioUrl: 'https://storage.test/a.mp3', generation: { status: 'ready' } });
    expect(stored.backgroundMusic?.prompt).toBeUndefined();
    // A replace from a stale read is refused.
    await expect(
      putStoryType(d, writer, doc.id, { storyType: doc, replace: true, ifUpdatedAt: '2020-01-01T00:00:00.000Z' })
    ).rejects.toMatchObject({ status: 409, code: 'STORY_TYPE_CHANGED' });
  });

  it('refuses any write that leaves a type live without a judged test of what it then says', async () => {
    const d = db();
    const doc = { ...load('draft-pirate-map.json'), status: 'live' };
    const refused = { status: 409, code: 'NOT_TESTED' };
    await expect(putStoryType(d, admin, doc.id, { storyType: doc, replace: false })).rejects.toMatchObject(refused);
    await putStoryType(d, admin, doc.id, { storyType: { ...doc, status: 'draft' }, replace: false }); // a draft needs no test
    await expect(patchStoryType(d, admin, doc.id, { status: 'live' })).rejects.toMatchObject(refused);
    await judgedTestOf(d, doc);
    await patchStoryType(d, admin, doc.id, { status: 'live' });
    // Changing the live type's words or ages needs a test of the new content; a test of the old one is not enough.
    await expect(putStoryType(d, admin, doc.id, { storyType: { ...doc, name: 'Changed' }, replace: true })).rejects.toMatchObject(refused);
    await expect(patchStoryType(d, admin, doc.id, { ageTo: 12 })).rejects.toMatchObject(refused);
    await d.collection(STORY_TESTS).add({ storyTypeId: doc.id, storyTypeHash: storyTypeContentHash({ ...doc, name: 'Changed' }), storyTypeVersion: null, draft: true, judged: false });
    await expect(putStoryType(d, admin, doc.id, { storyType: { ...doc, name: 'Changed' }, replace: true })).rejects.toMatchObject(refused); // not judged
    expect((await readStoryType(d, doc.id)).name).toBe('The Pirate Map');
    // Taking it down never needs a test.
    await patchStoryType(d, admin, doc.id, { status: 'draft' });
  });

  it('reads a stored document with fields outside the schema by leaving them out', async () => {
    const d = db();
    const doc = load('draft-pirate-map.json');
    await d.collection('storyTypes').doc(doc.id).set({ ...doc, tags: ['x'], defaultPhaseId: 'story_beat_phase_v1', promptConfig: { ...(doc.promptConfig as object), warmupInstructions: 'Hi', model: { name: 'old', temperature: 0.8 } } });
    const engine = await loadStoryType(d, doc.id);
    expect(engine?.promptConfig.model).toEqual({ temperature: 0.8 });
    expect(Object.keys((await readStoryType(d, doc.id)) as object)).not.toContain('tags');
  });
});
