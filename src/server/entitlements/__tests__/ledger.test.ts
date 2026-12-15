import { describe, expect, it, vi } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import { seedFreePlan } from '../../testing/free-plan';
import { chargeIn, checkAllowance, readLedgerIn } from '../ledger';

const NOW = new Date('2026-12-14T10:00:00Z');

async function charge(db: FirebaseFirestore.Firestore, component: 'story_allowance' | 'storybook_allowance', childId: string | null = null) {
  return db.runTransaction(async (tx) => {
    const ledger = await readLedgerIn(tx, db, 'p1', NOW);
    const result = chargeIn(tx, ledger, component, childId, NOW);
    if (result.allowed) result.write();
    return result;
  });
}

describe('ledger', () => {
  it('gives a new family the free plan once, and stores it with the first spend', async () => {
    const fake = new FakeFirestore(() => NOW.getTime());
    const db = fake.asFirestore();
    await seedFreePlan(db);
    expect(await checkAllowance(db, 'storybook_allowance', 'p1', null, NOW)).toEqual({ allowed: true, remaining: 2 });
    expect(fake.store.has('entitlementLedgers/p1')).toBe(false);

    expect(await charge(db, 'storybook_allowance')).toMatchObject({ allowed: true, remaining: 1, taken: [{ lotId: 'free:free-plan:storybook_allowance', units: 1 }] });
    // Raising the free plan later does not top up a family that already has it.
    await seedFreePlan(db, [{ component: 'storybook_allowance', quantity: 9, reset: 'lifetime' }]);
    expect(await checkAllowance(db, 'storybook_allowance', 'p1', null, NOW)).toMatchObject({ remaining: 1 });
    expect(await charge(db, 'storybook_allowance')).toMatchObject({ allowed: true, remaining: 0 });
    expect(await charge(db, 'storybook_allowance')).toMatchObject({ allowed: false, remaining: 0 });
  });

  it('without an active free product a new family gets nothing, and says why in the log', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const db = new FakeFirestore(() => NOW.getTime()).asFirestore();
    expect(await checkAllowance(db, 'story_allowance', 'p1', null, NOW)).toEqual({ allowed: false, remaining: 0 });
    expect(error).toHaveBeenCalledWith(expect.stringContaining('no active free product'));
    error.mockRestore();
  });

  it('converts an old ledger on its first write and drops the old fields', async () => {
    const fake = new FakeFirestore(() => NOW.getTime());
    const db = fake.asFirestore();
    await seedFreePlan(db);
    fake.store.set('entitlementLedgers/p1', { freeTierGranted: true, family: { story_allowance: { allowance: 3, used: 1 } }, children: {} });
    expect(await charge(db, 'story_allowance')).toMatchObject({ allowed: true, remaining: 1 });
    const stored = fake.store.get('entitlementLedgers/p1')!;
    expect(Object.keys(stored).sort()).toEqual(['lots', 'updatedAt']);
    expect((stored.lots as Array<{ id: string; spent: number }>).map((l) => [l.id, l.spent])).toEqual([
      ['legacy:family:story_allowance:free', 1],
      ['legacy:family:story_allowance', 1],
      ['legacy:family:storybook_allowance:free', 0],
    ]);
  });
});

describe('migrateLedgerLots', () => {
  it('creates the free plan when none is active and converts old ledgers once; a dry run writes nothing', async () => {
    const { migrateLedgerLots } = await import('../migrate-lots');
    const fake = new FakeFirestore(() => NOW.getTime());
    const db = fake.asFirestore();
    fake.store.set('entitlementLedgers/p1', { freeTierGranted: true, family: { storybook_allowance: { allowance: 2, used: 2 } } });
    fake.store.set('entitlementLedgers/p2', { lots: [] });

    expect(await migrateLedgerLots(db, { confirm: false, now: NOW })).toEqual({ freePlan: 'to create', ledgers: 2, converted: 1 });
    expect(fake.store.get('entitlementLedgers/p1')!.family).toBeDefined();

    expect(await migrateLedgerLots(db, { confirm: true, now: NOW })).toEqual({ freePlan: 'created', ledgers: 2, converted: 1 });
    expect(fake.store.get('entitlementLedgers/p1')!.family).toBeUndefined();
    expect(await checkAllowance(db, 'storybook_allowance', 'p1', null, NOW)).toMatchObject({ remaining: 0 });
    expect(await checkAllowance(db, 'storybook_allowance', 'p3', null, NOW)).toMatchObject({ remaining: 2 });

    expect(await migrateLedgerLots(db, { confirm: true, now: NOW })).toEqual({ freePlan: 'exists', ledgers: 2, converted: 0 });
  });
});
