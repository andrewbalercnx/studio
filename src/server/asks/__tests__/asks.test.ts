import { describe, expect, it } from 'vitest';
import { recordingMailer } from '../../parent-email/testing';
import { FakeFirestore } from '../../testing/fake-firestore';
import type { VerifiedUser } from '../../http';
import { parentHome } from '../../parent-home/home';
import { askGrownUp, declineAsk, DECLINE_HOLD_MS, type AskDeps } from '../asks';

const p1 = { uid: 'p1', email: null, claims: { uid: 'p1' } } as unknown as VerifiedUser;
const p2 = { uid: 'p2', email: null, claims: { uid: 'p2' } } as unknown as VerifiedUser;

function bench(books: { quantity: number; used: number }) {
  const fake = new FakeFirestore();
  const child = (name: string) => ({ ownerUid: 'p1', displayName: name, likes: [], dislikes: [], likeness: { photos: [] } });
  fake.store.set('children/mia', child('Mia'));
  fake.store.set('children/noah', child('Noah'));
  fake.store.set('entitlementLedgers/p1', {
    lots: [
      { id: 'b', component: 'storybook_allowance', quantity: books.quantity, spent: books.used, childId: null, source: 'grant' },
      { id: 's', component: 'story_allowance', quantity: 5, spent: 0, childId: null, source: 'grant' },
    ],
  });
  let now = new Date('2026-12-17T09:00:00Z');
  let persona: string | null = null;
  const mailer = recordingMailer({ p1: 'parent@family.test' });
  const deps: AskDeps = { db: fake.asFirestore(), now: () => now, activeChildPersona: async () => persona, mailer };
  return {
    fake,
    deps,
    mailer,
    setNow: (d: Date) => (now = d),
    setPersona: (id: string | null) => (persona = id),
  };
}

describe('ask a grown-up', () => {
  it('asks only at the limit, shows the ask on the parent home, and answers it when more come', async () => {
    const plenty = bench({ quantity: 2, used: 1 });
    expect(await askGrownUp(plenty.deps, p1, 'mia', 'books')).toEqual({ kind: 'books', status: 'not_needed', left: 1 });
    expect(plenty.fake.store.has('asks/p1_mia_books')).toBe(false);

    const out = bench({ quantity: 2, used: 2 });
    out.setPersona('mia');
    expect(await askGrownUp(out.deps, p1, 'mia', 'books')).toEqual({ kind: 'books', status: 'open', left: 0 });
    expect(await askGrownUp(out.deps, p1, 'mia', 'books')).toMatchObject({ status: 'open' });
    // One email for the ask, not one per tap.
    expect(out.mailer.sent.map((m) => [m.to, m.subject])).toEqual([['parent@family.test', 'Mia would like more books']]);
    expect(plenty.mailer.sent).toEqual([]);

    let home = await parentHome(out.deps.db, p1, { now: new Date('2026-12-17T09:00:00Z'), purchasing: false });
    expect(home.waiting).toEqual([
      { kind: 'child_ask', askId: 'p1_mia_books', childId: 'mia', want: 'books', canGetMore: false, text: 'Mia has used all the books on your plan and asked for more.' },
    ]);

    // A top-up answers the ask: it is no longer waiting.
    out.fake.store.set('entitlementLedgers/p1', { lots: [{ id: 'b', component: 'storybook_allowance', quantity: 5, spent: 2, childId: null, source: 'grant' }] });
    home = await parentHome(out.deps.db, p1, { now: new Date('2026-12-17T09:00:00Z'), purchasing: false });
    expect(home.waiting).toEqual([]);
  });

  it('"Not now" holds for a day, then the child may ask again', async () => {
    const out = bench({ quantity: 1, used: 1 });
    await askGrownUp(out.deps, p1, 'noah', 'books');
    await expect(declineAsk({ ...out.deps, activeChildPersona: async () => 'noah' }, p1, 'p1_noah_books')).rejects.toMatchObject({ code: 'PARENT_ONLY' });
    await expect(declineAsk(out.deps, p2, 'p1_noah_books')).rejects.toMatchObject({ code: 'ASK_NOT_FOUND' });
    expect(await declineAsk(out.deps, p1, 'p1_noah_books')).toEqual({ askId: 'p1_noah_books', status: 'declined' });

    const home = await parentHome(out.deps.db, p1, { now: new Date('2026-12-17T09:00:00Z'), purchasing: false });
    expect(home.waiting).toEqual([]);
    expect(await askGrownUp(out.deps, p1, 'noah', 'books')).toMatchObject({ status: 'declined' });
    out.setNow(new Date(Date.parse('2026-12-17T09:00:00Z') + DECLINE_HOLD_MS + 1));
    // The parent switched the ask email off: the ask opens again without one.
    out.fake.store.set('users/p1', { emailPrefs: { asks: false } });
    expect(await askGrownUp(out.deps, p1, 'noah', 'books')).toMatchObject({ status: 'open' });
    expect(out.mailer.sent.map((m) => m.subject)).toEqual(['Noah would like more books']);
  });

  it("refuses another child's ask in child mode and a child that is not the family's", async () => {
    const out = bench({ quantity: 1, used: 1 });
    out.setPersona('mia');
    await expect(askGrownUp(out.deps, p1, 'noah', 'books')).rejects.toMatchObject({ code: 'PERSONA_SCOPE_MISMATCH' });
    out.setPersona(null);
    await expect(askGrownUp(out.deps, p2, 'mia', 'books')).rejects.toMatchObject({ code: 'CHILD_NOT_FOUND' });
  });
});
