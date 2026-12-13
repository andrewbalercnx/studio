import { beforeEach, describe, expect, it } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import type { VerifiedUser } from '../../http/auth';
import { readChoosableStyleSample } from '../choices';
import { getPersonalStyle, type PersonalStyleDeps } from '../service';

const user = (uid: string): VerifiedUser => ({ uid, email: null, claims: { uid } as unknown as VerifiedUser['claims'] });
const style = (ownerUid: string, status: string) => ({
  ownerUid,
  name: 'Our crayons',
  status,
  submission: 1,
  stylePrompt: 'Wax crayon on paper.',
  sampleImageUrl: 'gs://bucket/users/p1/styles/ps_a/sample.png',
  sampleStoragePath: 'users/p1/styles/ps_a/sample.png',
  images: [
    {
      id: 'i1',
      url: 'gs://bucket/users/p1/styles/ps_a/i1.png',
      storagePath: 'users/p1/styles/ps_a/i1.png',
      uploadedAt: new Date(),
      source: { sourceUrl: null, licence: 'own-work', rightsHolder: null, attribution: null, notes: null },
      attestation: { textVersion: 'ps-attest-v0-draft', origin: 'made-it', uid: ownerUid, acceptedAt: new Date() },
      check: { verdict: 'pass', reasons: [], model: 'm', checkedAt: new Date() },
    },
  ],
  createdAt: new Date(),
});

let fake: FakeFirestore;
let flagOn: boolean;
let deps: PersonalStyleDeps;

beforeEach(() => {
  fake = new FakeFirestore();
  flagOn = true;
  const files = new Map([['users/p1/styles/ps_a/sample.png', { data: Buffer.from('png'), contentType: 'image/png' }]]);
  deps = {
    db: fake.asFirestore(),
    files: { save: async () => ({ url: '', storagePath: '' }), read: async (path) => files.get(path) ?? null, delete: async () => undefined },
    runner: { enqueueInTransaction: async () => ({ jobs: [], dispatch: async () => undefined }) },
    now: () => new Date(),
    enabledFor: async () => flagOn,
    activeChildPersona: async () => 'c1',
  };
  fake.store.set('personalStyles/ps_a', style('p1', 'ready'));
  fake.store.set('personalStyles/ps_draft', style('p1', 'draft'));
});

describe('readChoosableStyleSample (the Book chooser, child mode allowed)', () => {
  it("returns the sample of the family's ready Style", async () => {
    expect((await readChoosableStyleSample(deps, user('p1'), 'ps_a')).contentType).toBe('image/png');
  });

  it("answers not found for another family, a Style that is not ready, a curated id, or with the flag off", async () => {
    const notFound = { status: 404, code: 'STYLE_NOT_FOUND' };
    await expect(readChoosableStyleSample(deps, user('p2'), 'ps_a')).rejects.toMatchObject(notFound);
    await expect(readChoosableStyleSample(deps, user('p1'), 'ps_draft')).rejects.toMatchObject(notFound);
    await expect(readChoosableStyleSample(deps, user('p1'), 'watercolour')).rejects.toMatchObject(notFound);
    flagOn = false;
    await expect(readChoosableStyleSample(deps, user('p1'), 'ps_a')).rejects.toMatchObject(notFound);
  });
});

describe('books made in a Style', () => {
  it('lists them on the parent view, newest first, titled from their Story, linking to the parent Book page', async () => {
    deps.activeChildPersona = async () => null;
    fake.store.set('stories/s1', { ownerUid: 'p1', title: 'The Lost Kite' });
    fake.store.set('stories/s2', { ownerUid: 'p1', title: null });
    fake.store.set('books/b1', { ownerUid: 'p1', styleId: 'ps_a', storyId: 's1', createdAt: { toMillis: () => 1 } });
    fake.store.set('books/b2', { ownerUid: 'p1', styleId: 'ps_a', storyId: 's2', createdAt: { toMillis: () => 2 } });
    fake.store.set('books/b3', { ownerUid: 'p1', styleId: 'watercolour', storyId: 's1' });
    fake.store.set('books/b4', { ownerUid: 'p2', styleId: 'ps_a', storyId: 's1' });
    const view = await getPersonalStyle(deps, user('p1'), 'ps_a');
    expect(view.books).toEqual([
      { bookId: 'b2', title: 'Untitled book', href: '/parent/books/b2' },
      { bookId: 'b1', title: 'The Lost Kite', href: '/parent/books/b1' },
    ]);
  });
});
