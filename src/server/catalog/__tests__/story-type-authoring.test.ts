import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import { listStoryTypesForAge, loadStoryType } from '../../creation/story-types';
import { listStoryTypeSummaries, patchStoryType, putStoryType, readStoryType } from '../story-type-authoring';
import { assertSecretOrAdmin } from '../../http/secret-or-admin';

const DIR = join(process.cwd(), 'docs/testing/creation-eval/2026-12-10-sprint5/story-types');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const load = (file: string) => JSON.parse(readFileSync(join(DIR, file), 'utf8')) as Record<string, unknown> & { id: string };

function db() {
  return new FakeFirestore(() => Date.UTC(2026, 11, 10)).asFirestore();
}

describe('story type authoring (/api/internal/story-types)', () => {
  it.each(files)('%s passes the check and is read back by the adventure engine', async (file) => {
    const d = db();
    const doc = load(file);
    const result = await putStoryType(d, doc.id, { storyType: doc, replace: false }, 'internal-secret');
    expect(result.created).toBe(true);
    const engine = await loadStoryType(d, doc.id);
    expect(engine?.arcSteps.length).toBeGreaterThan(0);
    expect(engine?.promptConfig?.roleDefinition).toBeTruthy();
    expect(engine?.status).toBe(doc.status);
    expect(engine?.promptConfig?.ledger).toEqual((doc.promptConfig as { ledger?: unknown }).ledger);
    // A child inside the band is offered it once it is live.
    const forAge = await listStoryTypesForAge(d, doc.ageFrom as number);
    expect(forAge.some((t) => t.storyTypeId === doc.id)).toBe(doc.status === 'live');
  });

  it('refuses to overwrite without replace, and keeps the previous version when replacing', async () => {
    const d = db();
    const doc = load('draft-pirate-map.json');
    await putStoryType(d, doc.id, { storyType: { ...doc, status: 'draft' }, replace: false }, 'internal-secret');
    await expect(putStoryType(d, doc.id, { storyType: doc, replace: false }, 'internal-secret')).rejects.toMatchObject({ status: 409, code: 'STORY_TYPE_EXISTS' });
    const replaced = await putStoryType(d, doc.id, { storyType: { ...doc, name: 'The Pirate Map II' }, replace: true }, 'admin:u1');
    expect(replaced.created).toBe(false);
    expect((await readStoryType(d, doc.id)).name).toBe('The Pirate Map II');
    const history = await d.collection('storyTypes').doc(doc.id).collection('history').get();
    expect(history.docs.map((h) => h.data())).toMatchObject([{ name: 'The Pirate Map', status: 'draft', replacedBy: 'admin:u1' }]);
  });

  it('checks the shape the engine reads', async () => {
    const d = db();
    const doc = load('draft-rockpool-friends.json');
    const bad = async (storyType: Record<string, unknown>) => expect(putStoryType(d, doc.id, { storyType, replace: false }, 'x')).rejects.toMatchObject({ status: 400, code: 'INVALID_STORY_TYPE' });
    await bad({ ...doc, arcTemplate: { steps: [] } });
    await bad({ ...doc, promptConfig: { roleDefinition: 'x' } }); // no storyBeatInstructions
    await bad({ ...doc, ageFrom: 9, ageTo: 5 });
    await bad({ ...doc, surprise: true }); // unknown fields are refused
    await bad({ ...doc, promptConfig: { ...(doc.promptConfig as object), pacing: 'zippy' } });
    await bad({ ...doc, promptConfig: { ...(doc.promptConfig as object), ledger: { threadKinds: [] } } });
    await bad({ ...doc, promptConfig: { ...(doc.promptConfig as object), ledger: { threadKinds: [{ kind: 'Clue!', meaning: 'x' }] } } });
    await expect(putStoryType(d, 'other-id', { storyType: doc, replace: false }, 'x')).rejects.toMatchObject({ status: 409, code: 'ID_MISMATCH' });
  });

  it('patches status and ages; going live needs arc steps and a prompt config', async () => {
    const d = db();
    const doc = load('draft-deep-ocean.json');
    await putStoryType(d, doc.id, { storyType: { ...doc, status: 'draft' }, replace: false }, 'x');
    const live = await patchStoryType(d, doc.id, { status: 'live', ageFrom: 9 }, 'x');
    expect(live.summary).toMatchObject({ status: 'live', ageFrom: 9, ageTo: 12 });
    await expect(patchStoryType(d, doc.id, { ageFrom: 13 }, 'x')).rejects.toMatchObject({ status: 400 });
    await expect(patchStoryType(d, 'missing', { status: 'live' }, 'x')).rejects.toMatchObject({ status: 404 });
    await d.collection('storyTypes').doc('bare').set({ name: 'Bare', status: 'draft' });
    await expect(patchStoryType(d, 'bare', { status: 'live' }, 'x')).rejects.toMatchObject({ status: 409, code: 'STORY_TYPE_INCOMPLETE' });
    const list = await listStoryTypeSummaries(d);
    expect(list.map((t) => t.id)).toEqual(['bare', doc.id]);
  });

  it('lets in the internal secret or an admin, and nobody else', async () => {
    const env = { INTERNAL_API_SECRET: 's3cret-value-for-tests' };
    const req = (headers: Record<string, string>) => new Request('https://x.test/api/internal/story-types', { headers });
    await expect(assertSecretOrAdmin(req({ 'X-Internal-Secret': 's3cret-value-for-tests' }), env)).resolves.toEqual({ kind: 'secret' });
    await expect(assertSecretOrAdmin(req({ 'X-Internal-Secret': 'wrong' }), env)).rejects.toMatchObject({ status: 401 });
    await expect(assertSecretOrAdmin(req({}), env)).rejects.toMatchObject({ status: 401 });
  });
});
