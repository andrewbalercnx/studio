import { describe, expect, it, vi } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import { seedFreePlan, TEST_FREE_GRANTS } from '../../testing/free-plan';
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

  it('gives a component added to the free plan later to families that already have the free plan', async () => {
    const fake = new FakeFirestore(() => NOW.getTime());
    const db = fake.asFirestore();
    await seedFreePlan(db);
    expect(await charge(db, 'storybook_allowance')).toMatchObject({ allowed: true });
    await seedFreePlan(db, [...TEST_FREE_GRANTS, { component: 'print_credit', quantity: 1, reset: 'lifetime' }]);
    expect(await checkAllowance(db, 'print_credit', 'p1', null, NOW)).toMatchObject({ remaining: 1 });
    expect(await checkAllowance(db, 'storybook_allowance', 'p1', null, NOW)).toMatchObject({ remaining: 1 });
  });
});

