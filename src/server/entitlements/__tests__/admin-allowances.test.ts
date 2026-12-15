import { describe, expect, it } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import { adjustAllowance, getFamilyAllowances, type AdminAllowanceDeps } from '../admin-allowances';

const admin = { uid: 'a1', email: 'admin@example.com' };

function setup() {
  const fake = new FakeFirestore();
  fake.store.set('children/c1', { ownerUid: 'p1', displayName: 'Emma' });
  fake.store.set('children/x', { ownerUid: 'p2', displayName: 'Other' });
  fake.store.set('products/free1', {
    kind: 'free',
    set: 'plans',
    active: true,
    grants: [
      { component: 'story_allowance', quantity: 1, reset: 'lifetime' },
      { component: 'storybook_allowance', quantity: 2, reset: 'lifetime' },
    ],
  });
  // The free plan, partly spent: 1 of 1 story and 1 of 2 books.
  fake.store.set('entitlementLedgers/p1', {
    lots: [
      { id: 'free:free1:story_allowance', component: 'story_allowance', scope: 'family', childId: null, quantity: 1, spent: 1, source: 'free', sourceRef: 'free1', validFrom: new Date(0), validTo: null, endedAt: null },
      { id: 'free:free1:storybook_allowance', component: 'storybook_allowance', scope: 'family', childId: null, quantity: 2, spent: 1, source: 'free', sourceRef: 'free1', validFrom: new Date(0), validTo: null, endedAt: null },
    ],
  });
  const deps: AdminAllowanceDeps = {
    db: fake.asFirestore(),
    findAccount: async (q) => (q === 'p1' || q === 'parent@example.com' ? { uid: 'p1', email: 'parent@example.com' } : q === 'p3' ? { uid: 'p3', email: null } : null),
    now: () => new Date('2026-11-02T10:00:00Z'),
  };
  return { fake, deps };
}

const remaining = (rows: Array<{ component: string; remaining: number }>, component: string) => rows.find((r) => r.component === component)!.remaining;

describe('admin allowances', () => {
  it("shows a family's balances by email, with each child, and 404s an unknown account", async () => {
    const { deps } = setup();
    const view = await getFamilyAllowances(deps, 'parent@example.com');
    expect(view.uid).toBe('p1');
    expect(remaining(view.family, 'story_allowance')).toBe(0);
    expect(remaining(view.family, 'storybook_allowance')).toBe(1);
    expect(view.children.map((c) => c.displayName)).toEqual(['Emma']);
    await expect(getFamilyAllowances(deps, 'nobody@example.com')).rejects.toMatchObject({ status: 404 });
  });

  it('a family with no ledger yet shows the free plan it starts with', async () => {
    const { deps } = setup();
    const view = await getFamilyAllowances(deps, 'p3');
    expect(view.ledgerExists).toBe(false);
    expect(remaining(view.family, 'story_allowance')).toBe(1);
    expect(view.family.find((r) => r.component === 'storybook_allowance')!.lots).toEqual([
      { id: 'free:free1:storybook_allowance', source: 'free', quantity: 2, spent: 0, remaining: 2, validTo: null },
    ]);
  });

  it('adjusts the family pool or a child, and records who, what and why', async () => {
    const { deps, fake } = setup();
    let view = await adjustAllowance(deps, admin, { uid: 'p1', component: 'story_allowance', mode: 'add', quantity: 10, reason: 'testing' });
    expect(remaining(view.family, 'story_allowance')).toBe(10);
    view = await adjustAllowance(deps, admin, { uid: 'p1', childId: 'c1', component: 'storybook_allowance', mode: 'setRemaining', quantity: 3, reason: 'gift' });
    expect(remaining(view.children[0].rows, 'storybook_allowance')).toBe(3);
    expect(remaining(view.family, 'storybook_allowance')).toBe(1);
    expect(view.history.map((h) => [h.scope, h.component, h.remainingBefore, h.remainingAfter, h.by, h.reason])).toEqual(
      expect.arrayContaining([
        ['family', 'story_allowance', 0, 10, 'admin@example.com', 'testing'],
        ['child:Emma', 'storybook_allowance', 0, 3, 'admin@example.com', 'gift'],
      ])
    );
    const stored = fake.store.get('entitlementLedgers/p1')!;
    expect((stored.lots as Array<{ id: string; source: string; quantity: number; spent: number }>).map((l) => [l.source, l.quantity, l.spent])).toEqual(
      expect.arrayContaining([
        ['free', 1, 1],
        ['free', 2, 1],
        ['admin', 10, 0],
        ['admin', 3, 0],
      ])
    );
  });

  it('takes units away from the latest-expiring lots of that scope only', async () => {
    const { deps } = setup();
    await adjustAllowance(deps, admin, { uid: 'p1', component: 'storybook_allowance', mode: 'add', quantity: 4, reason: 'top up' });
    const view = await adjustAllowance(deps, admin, { uid: 'p1', component: 'storybook_allowance', mode: 'setRemaining', quantity: 2, reason: 'too many' });
    expect(remaining(view.family, 'storybook_allowance')).toBe(2);
    expect(view.history.find((h) => h.reason === 'too many')).toMatchObject({ remainingBefore: 5, remainingAfter: 2 });
  });

  it("refuses another family's child", async () => {
    const { deps } = setup();
    await expect(adjustAllowance(deps, admin, { uid: 'p1', childId: 'x', component: 'story_allowance', mode: 'add', quantity: 1, reason: 'nope' })).rejects.toMatchObject({ status: 404 });
  });
});

describe('allowanceTotals', () => {
  it("sums each family's lots and children's own, with the free plan for families without a ledger", async () => {
    const { deps, fake } = setup();
    const lot = (id: string, component: string, scope: 'family' | 'child', childId: string | null, quantity: number, spent: number) => ({
      id, component, scope, childId, quantity, spent, source: 'admin', sourceRef: null, validFrom: new Date(0), validTo: null, endedAt: null,
    });
    // No free lot yet: counted with the free plan added (1 story, 2 books).
    fake.store.set('entitlementLedgers/p9', {
      lots: [lot('a', 'story_allowance', 'family', null, 5, 2), lot('b', 'story_allowance', 'child', 'k1', 3, 0), lot('c', 'storybook_allowance', 'child', 'k1', 1, 1)],
    });
    const { allowanceTotals } = await import('../admin-allowances');
    const totals = await allowanceTotals(deps.db, deps.now());
    expect(totals.byUid.p1).toEqual({ stories: 0, books: 1 });
    expect(totals.byUid.p9).toEqual({ stories: 7, books: 2 });
    expect(totals.freeTier).toEqual({ stories: 1, books: 2 });
  });
});
