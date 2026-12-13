import { beforeEach, describe, expect, it } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import { listBookStyles, suitsAge } from '../book-styles';

const image = (id: string, verdict = 'pass') => ({
  id,
  url: `gs://bucket/users/p1/styles/x/${id}.png`,
  storagePath: `users/p1/styles/x/${id}.png`,
  uploadedAt: new Date(),
  source: { sourceUrl: null, licence: 'own-work', rightsHolder: null, attribution: null, notes: null },
  attestation: { textVersion: 'ps-attest-v0-draft', origin: 'made-it', uid: 'p1', acceptedAt: new Date() },
  check: { verdict, reasons: [], model: 'm', checkedAt: new Date() },
});
const personal = (ownerUid: string, status: string, extra: Record<string, unknown> = {}) => ({
  ownerUid,
  name: 'Our crayons',
  status,
  stylePrompt: status === 'ready' ? 'Wax crayon on paper.' : null,
  sampleImageUrl: 'gs://bucket/sample.png',
  sampleStoragePath: 'users/p1/styles/x/sample.png',
  images: [image('i1')],
  ...extra,
});

let fake: FakeFirestore;
beforeEach(() => {
  fake = new FakeFirestore();
  fake.store.set('imageStyles/watercolour', { title: 'Watercolour', stylePrompt: 'Soft watercolour.', sampleImageUrl: 'https://img/w.png', ageFrom: 3, ageTo: 8 });
  fake.store.set('imageStyles/bold', { title: 'Bold', stylePrompt: 'Bold lines.', sampleImageUrl: 'https://img/b.png', preferred: true, exampleImages: [{ url: 'https://img/ref.png' }] });
  fake.store.set('imageStyles/teen', { title: 'Comic', stylePrompt: 'Comic.', ageFrom: 9 });
  fake.store.set('imageStyles/noprompt', { title: 'Broken' });
  fake.store.set('personalStyles/ps_ready', personal('p1', 'ready'));
  fake.store.set('personalStyles/ps_young', personal('p1', 'ready', { name: 'Toddler', ageFrom: 2, ageTo: 4 }));
  fake.store.set('personalStyles/ps_draft', personal('p1', 'draft'));
  fake.store.set('personalStyles/ps_held', personal('p1', 'held'));
  fake.store.set('personalStyles/ps_gone', personal('p1', 'deleted'));
  fake.store.set('personalStyles/ps_other', personal('p2', 'ready', { name: 'Not ours' }));
});

describe('listBookStyles', () => {
  it("offers the family's ready Styles first, then curated ones preferred first, each with kind and nothing private", async () => {
    const list = await listBookStyles(fake.asFirestore(), { ownerUid: 'p1', age: null, includePersonal: true });
    expect(list.familyCount).toBe(2);
    expect(list.styles.map((s) => s.id)).toEqual(['ps_ready', 'ps_young', 'bold', 'teen', 'watercolour']);
    expect(list.styles[0]).toEqual({
      id: 'ps_ready', kind: 'personal', title: 'Our crayons', sampleImageUrl: '/api/book-styles/ps_ready/sample', samplePrivate: true, ageFrom: null, ageTo: null,
    });
    expect(list.styles[2]).toEqual({ id: 'bold', kind: 'curated', title: 'Bold', sampleImageUrl: 'https://img/b.png', samplePrivate: false, ageFrom: null, ageTo: null });
    expect(JSON.stringify(list)).not.toMatch(/gs:\/\/|stylePrompt|ref\.png|storagePath/);
  });

  it("filters both kinds to the child's age on the server", async () => {
    const list = await listBookStyles(fake.asFirestore(), { ownerUid: 'p1', age: 6, includePersonal: true });
    expect(list.styles.map((s) => s.id)).toEqual(['ps_ready', 'bold', 'watercolour']);
    expect(list.familyCount).toBe(1);
  });

  it('leaves family Styles out while the flag is off', async () => {
    const list = await listBookStyles(fake.asFirestore(), { ownerUid: 'p1', age: null, includePersonal: false });
    expect(list.familyCount).toBe(0);
    expect(list.styles.every((s) => s.kind === 'curated')).toBe(true);
  });

  it('never offers another family a Style', async () => {
    const list = await listBookStyles(fake.asFirestore(), { ownerUid: 'p2', age: null, includePersonal: true });
    expect(list.styles.filter((s) => s.kind === 'personal').map((s) => s.id)).toEqual(['ps_other']);
  });
});

describe('suitsAge', () => {
  it('treats missing bounds as open and unknown age as suitable', () => {
    expect(suitsAge({ ageFrom: null, ageTo: null }, 4)).toBe(true);
    expect(suitsAge({ ageFrom: 5, ageTo: null }, 4)).toBe(false);
    expect(suitsAge({ ageFrom: null, ageTo: 8 }, 9)).toBe(false);
    expect(suitsAge({ ageFrom: 5, ageTo: 8 }, null)).toBe(true);
  });
});
