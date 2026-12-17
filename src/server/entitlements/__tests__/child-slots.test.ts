import { beforeEach, describe, expect, it, vi } from 'vitest';

const enforcePersonaScope = vi.fn();
vi.mock('@/lib/persona.server', () => ({
  enforcePersonaScope: (...args: unknown[]) => enforcePersonaScope(...args),
}));

import { createPerson, restorePerson, updatePerson, deletePerson, type PeopleDeps } from '../../characters/service';
import { DEFAULT_AI_CREDITS } from '@/lib/ai-credits';
import { createStory } from '../../creation/service';
import { createBench, key, seed, user, type Bench } from '../../creation/__tests__/helpers';
import { librarySummary } from '../../library/summary';
import { seedFreePlan, TEST_FREE_GRANTS } from '../../testing/free-plan';
import { assertChildMayStart, assertFreeChildSlot, readChildSlots } from '../child-slots';

const NOW = new Date('2026-12-14T10:00:00Z');
const p1 = user('p1');

describe('child slots (pure checks)', () => {
  it('lets one more child become active only while a slot is free; the child itself does not count against it', () => {
    expect(() => assertFreeChildSlot({ limit: 2, activeIds: ['a'] }, null)).not.toThrow();
    expect(() => assertFreeChildSlot({ limit: 1, activeIds: ['a'] }, null)).toThrow(expect.objectContaining({ code: 'CHILD_LIMIT' }));
    expect(() => assertFreeChildSlot({ limit: 1, activeIds: ['a'] }, 'a')).not.toThrow();
    expect(() => assertFreeChildSlot({ limit: 0, activeIds: [] }, null)).toThrow('Your plan has no child slots.');
  });

  it('refuses a story for a paused child, and for any child while more are active than the plan allows', () => {
    expect(() => assertChildMayStart({ limit: 1, activeIds: ['a'] }, 'a')).not.toThrow();
    expect(() => assertChildMayStart({ limit: 1, activeIds: ['a'] }, 'b')).toThrow(expect.objectContaining({ code: 'CHILD_PAUSED' }));
    expect(() => assertChildMayStart({ limit: 1, activeIds: ['a', 'b'] }, 'a')).toThrow(expect.objectContaining({ code: 'CHILD_LIMIT' }));
  });
});

describe('child slots (family)', () => {
  let bench: Bench;
  const withSlots = (n: number) => seedFreePlan(bench.db, [...TEST_FREE_GRANTS, { component: 'child_slots', quantity: n, reset: 'lifetime' }]);

  beforeEach(async () => {
    enforcePersonaScope.mockReset();
    enforcePersonaScope.mockResolvedValue({ ok: true, persona: null });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    bench = createBench({ testMode: true });
    await seed(bench.db); // p1: c1 and c2 active, `gone` deleted
  });

  it('counts the free plan slots and the active children (not deleted, not paused)', async () => {
    await withSlots(1);
    expect(await readChildSlots(bench.db, 'p1', NOW)).toEqual({ limit: 1, activeIds: ['c1', 'c2'] });
    await bench.db.collection('children').doc('c2').update({ paused: true });
    expect(await readChildSlots(bench.db, 'p1', NOW)).toEqual({ limit: 1, activeIds: ['c1'] });
    expect((await librarySummary(bench.db, 'p1', { personalStyles: false, childSlots: true })).childSlots).toEqual({ limit: 1, active: 1 });
    expect((await librarySummary(bench.db, 'p1')).childSlots).toBeNull();
  });

  it('with purchasing on, a paused child cannot start a story and an over-full family must pause first', async () => {
    await withSlots(1);
    const services = { ...bench.services, purchasingOn: async () => true, prices: async () => DEFAULT_AI_CREDITS };
    await expect(createStory(services, p1, { childId: 'c1', modeId: 'wizard', idempotencyKey: key() })).rejects.toMatchObject({ code: 'CHILD_LIMIT' });
    await bench.db.collection('children').doc('c2').update({ paused: true });
    await expect(createStory(services, p1, { childId: 'c2', modeId: 'wizard', idempotencyKey: key() })).rejects.toMatchObject({ code: 'CHILD_PAUSED' });
    await expect(createStory(services, p1, { childId: 'c1', modeId: 'wizard', idempotencyKey: key() })).resolves.toMatchObject({ created: true });
  });

  it('with purchasing off, nothing is checked', async () => {
    await withSlots(0);
    await bench.db.collection('children').doc('c2').update({ paused: true });
    await expect(createStory(bench.services, p1, { childId: 'c2', modeId: 'wizard', idempotencyKey: key() })).resolves.toMatchObject({ created: true });
  });

  it('with purchasing on, a new, restored or resumed child needs a free slot; pausing frees one', async () => {
    await withSlots(2);
    const people: PeopleDeps = {
      db: bench.db,
      runner: bench.runner,
      blobs: { save: async (storagePath: string) => ({ storagePath, url: `https://blob.test/${storagePath}` }), delete: async () => undefined },
      now: () => NOW,
      purchasingOn: async () => true,
    } as unknown as PeopleDeps;
    await expect(createPerson(people, p1, 'child', { displayName: 'Third', dateOfBirth: '2021-05-01', idempotencyKey: key() })).rejects.toMatchObject({ code: 'CHILD_LIMIT' });
    // A child added paused takes no slot.
    const third = await createPerson(people, p1, 'child', { displayName: 'Third', dateOfBirth: '2021-05-01', paused: true, idempotencyKey: key() });
    expect(third).toMatchObject({ paused: true });
    await expect(updatePerson(people, p1, 'child', third.id, { paused: false })).rejects.toMatchObject({ code: 'CHILD_LIMIT' });
    await updatePerson(people, p1, 'child', 'c2', { paused: true });
    await expect(updatePerson(people, p1, 'child', third.id, { paused: false })).resolves.toMatchObject({ paused: false });
    // Deleting frees a slot; restoring needs one back.
    await deletePerson(people, p1, 'child', 'c1');
    await updatePerson(people, p1, 'child', 'c2', { paused: false });
    await expect(restorePerson(people, p1, 'child', 'c1')).rejects.toMatchObject({ code: 'CHILD_LIMIT' });
    await updatePerson(people, p1, 'child', 'c2', { paused: true });
    await expect(restorePerson(people, p1, 'child', 'c1')).resolves.toMatchObject({ displayName: 'Emma' });
  });
});
