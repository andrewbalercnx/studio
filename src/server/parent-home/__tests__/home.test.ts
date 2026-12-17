import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase-admin/firestore';
import { FakeFirestore } from '../../testing/fake-firestore';
import { dismissSuggestion, parentHome } from '../home';

const NOW = new Date('2026-12-17T09:00:00Z');
const user = { uid: 'p1' };
const at = (iso: string) => Timestamp.fromDate(new Date(iso));
const manuscript = (title: string) => ({ ownerUid: 'p1', storyId: 's', childId: 'mia', form: 'picture_book', readingLevel: 'early', length: 1, density: 'low', status: 'ready', title, createdAt: at('2026-12-01T00:00:00Z'), updatedAt: at('2026-12-01T00:00:00Z') });

function child(name: string, extra: Record<string, unknown> = {}) {
  return { ownerUid: 'p1', displayName: name, likes: [], dislikes: [], likeness: { photos: [] }, ...extra };
}

function seed(fake: FakeFirestore) {
  fake.store.set('children/mia', child('Mia', { dateOfBirth: '2021-06-01', likes: ['dinosaurs', 'baking', 'animals'], likeness: { photos: ['https://storage.example/m1.jpg'] }, description: 'Laughs at silly voices' }));
  fake.store.set('children/noah', child('Noah'));
  fake.store.set('children/other', { ...child('Zed'), ownerUid: 'p2' });
}

describe('parentHome', () => {
  it('suggests each child the most valuable step not done, in order', async () => {
    const fake = new FakeFirestore();
    seed(fake);
    const home = await parentHome(fake.asFirestore(), user, { now: NOW, purchasing: false });
    expect(home.children.map((c) => [c.displayName, c.age, c.suggestion?.kind])).toEqual([
      ['Mia', 5, 'add_friend'],
      ['Noah', null, 'add_age'],
    ]);
    expect(home.children[1].suggestion?.text).toBe("Add Noah's age, so stories use words and rules that suit Noah.");
  });

  it('counts a family-made friend for every child but not one a story made up', async () => {
    const fake = new FakeFirestore();
    seed(fake);
    fake.store.set('characters/pickle', { ownerUid: 'p1', displayName: 'Captain Pickle', childId: 'mia', origin: 'story', likeness: { photos: [] } });
    let home = await parentHome(fake.asFirestore(), user, { now: NOW, purchasing: false });
    expect(home.children[0].suggestion?.kind).toBe('add_friend');
    fake.store.set('characters/biscuit', { ownerUid: 'p1', displayName: 'Biscuit', childId: null, origin: 'parent', likeness: { photos: [] } });
    home = await parentHome(fake.asFirestore(), user, { now: NOW, purchasing: false });
    expect(home.children[0].suggestion).toBeNull();
  });

  it('suggests a family voice only once the child has a Book, and none once a voice exists', async () => {
    const fake = new FakeFirestore();
    seed(fake);
    fake.store.set('characters/biscuit', { ownerUid: 'p1', displayName: 'Biscuit', childId: null, origin: 'parent', likeness: { photos: [] } });
    fake.store.set('manuscripts/m1', manuscript('The Midnight Pond'));
    fake.store.set('books/b1', { ownerUid: 'p1', childId: 'mia', storyId: 's1', manuscriptId: 'm1', styleId: 'st', status: 'ready', createdAt: at('2026-12-16T10:00:00Z'), updatedAt: at('2026-12-16T10:00:00Z') });
    let home = await parentHome(fake.asFirestore(), user, { now: NOW, purchasing: false });
    expect(home.children[0].suggestion?.kind).toBe('record_voice');
    fake.store.set('users/p1/voices/v1', { name: 'Dad' });
    home = await parentHome(fake.asFirestore(), user, { now: NOW, purchasing: false });
    expect(home.children[0].suggestion).toBeNull();
  });

  it('moves on to the next step after "Not now", and refuses another family\'s child', async () => {
    const fake = new FakeFirestore();
    seed(fake);
    await dismissSuggestion(fake.asFirestore(), user, 'noah', 'add_age');
    const home = await parentHome(fake.asFirestore(), user, { now: NOW, purchasing: false });
    expect(home.children[1].suggestion?.kind).toBe('add_photo');
    await expect(dismissSuggestion(fake.asFirestore(), user, 'other', 'add_age')).rejects.toThrow('Child not found');
  });

  it('suggests nothing for a paused child', async () => {
    const fake = new FakeFirestore();
    fake.store.set('children/noah', child('Noah', { paused: true }));
    const home = await parentHome(fake.asFirestore(), user, { now: NOW, purchasing: false });
    expect(home.children[0].suggestion).toBeNull();
  });

  it("shows the newest Books in a parent's words, with the order's state over the Book's", async () => {
    const fake = new FakeFirestore();
    seed(fake);
    const book = (id: string, status: string, createdAt: string, art = { total: 12, done: 6, failed: 0 }, checkedAt: unknown = null) =>
      fake.store.set(`books/${id}`, { ownerUid: 'p1', childId: 'mia', storyId: 's', manuscriptId: 'm', styleId: 'st', status, art, checkedAt, createdAt: at(createdAt), updatedAt: at(createdAt) });
    fake.store.set('manuscripts/m', manuscript('A Book'));
    book('drawing', 'illustrating', '2026-12-17T08:00:00Z');
    book('partial', 'partial', '2026-12-16T08:00:00Z', { total: 12, done: 10, failed: 2 });
    book('ready', 'ready', '2026-12-15T08:00:00Z', undefined, at('2026-12-15T10:00:00Z'));
    book('unread', 'ready', '2026-12-15T07:00:00Z');
    book('printed', 'locked', '2026-12-14T08:00:00Z');
    fake.store.set('printOrders/o1', { ownerUid: 'p1', bookId: 'printed', status: 'shipped', createdAt: at('2026-12-15T09:00:00Z') });
    fake.store.set('printOrders/o0', { ownerUid: 'p1', bookId: 'ready', status: 'cancelled', createdAt: at('2026-12-15T09:00:00Z') });
    const home = await parentHome(fake.asFirestore(), user, { now: NOW, purchasing: false });
    expect(home.books.map((b) => [b.id, b.status, b.statusText, b.action, b.orderId])).toEqual([
      ['drawing', 'being_drawn', 'Being drawn · 6 of 12 pictures', 'read', null],
      ['partial', 'ready', 'Ready · 2 pictures to draw again', 'fix_pictures', null],
      ['ready', 'ready', 'Ready', 'print', null],
      ['unread', 'to_check', 'Ready to check', 'check', null],
      ['printed', 'on_its_way', 'On its way', 'order_details', 'o1'],
    ]);
    expect(home.books[0].childName).toBe('Mia');
  });

  it('asks the parent to choose who stays active when children outnumber the plan places', async () => {
    const fake = new FakeFirestore();
    seed(fake);
    fake.store.set('entitlementLedgers/p1', { lots: [{ id: 'l1', component: 'child_slots', quantity: 1, used: 0, childId: null, source: 'grant' }] });
    const home = await parentHome(fake.asFirestore(), user, { now: NOW, purchasing: true });
    expect(home.waiting).toEqual([
      { kind: 'choose_active_children', limit: 1, active: 2, text: 'Your plan has 1 place for children. Choose who keeps making stories.' },
    ]);
    const off = await parentHome(fake.asFirestore(), user, { now: NOW, purchasing: false });
    expect(off.waiting).toEqual([]);
    expect(off.plan.canGetMore).toBe(false);
  });
});
