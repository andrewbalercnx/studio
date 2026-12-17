import { beforeEach, describe, expect, it, vi } from 'vitest';

const enforcePersonaScope = vi.fn();
vi.mock('@/lib/persona.server', () => ({
  enforcePersonaScope: (...args: unknown[]) => enforcePersonaScope(...args),
}));

import { DEFAULT_AI_CREDITS } from '@/lib/ai-credits';
import { createBench, key, seed, user, type Bench } from '../../creation/__tests__/helpers';
import { ledgerSpent, seedFreePlan, TEST_FREE_GRANTS } from '../../testing/free-plan';
import { createStory } from '../../creation/service';
import { animateAvatar, createPerson, refreshLikeness, setAvatar, type PeopleDeps } from '../service';

const p1 = user('p1');
const NOW = new Date('2026-12-14T10:00:00Z');

describe('AI credits on likeness and characters (purchasing on)', () => {
  let bench: Bench;
  let people: PeopleDeps;

  beforeEach(async () => {
    enforcePersonaScope.mockReset();
    enforcePersonaScope.mockResolvedValue({ ok: true, persona: null });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    bench = createBench({ testMode: true });
    await seed(bench.db);
    await seedFreePlan(bench.db, [...TEST_FREE_GRANTS, { component: 'child_slots', quantity: 5, reset: 'lifetime' }, { component: 'ai_credit', quantity: 16, reset: 'lifetime' }, { component: 'feature_dancing_avatar', quantity: 1, reset: 'lifetime' }]);
    await bench.db.collection('children').doc('c1').update({ likeness: { photos: ['https://img.test/c1.jpg'], avatar: 'https://img.test/a.png', portrait: 'https://img.test/p.png' } });
    people = {
      db: bench.db,
      runner: bench.runner,
      blobs: { save: async (storagePath: string) => ({ storagePath, url: `https://blob.test/${storagePath}` }), delete: async () => undefined },
      now: () => NOW,
      purchasingOn: async () => true,
    } as unknown as PeopleDeps;
    (people as unknown as { prices: () => Promise<typeof DEFAULT_AI_CREDITS> }).prices = async () => DEFAULT_AI_CREDITS;
  });

  it('charges each action its price and refuses once the credits run out', async () => {
    await refreshLikeness(people, p1, 'child', 'c1'); // 3
    await setAvatar(people, p1, 'child', 'c1', { source: 'portrait' }); // 2
    const ck = key();
    await createPerson(people, p1, 'character', { displayName: 'Bun', idempotencyKey: ck }); // 2
    await createPerson(people, p1, 'character', { displayName: 'Bun', idempotencyKey: ck }); // a repeat: free
    expect(await ledgerSpent(bench.db, 'p1', 'ai_credit')).toBe(7);
    await expect(animateAvatar(people, p1, 'c1')).rejects.toMatchObject({ status: 402, details: { remaining: 9, needed: 10 } });
    expect(await ledgerSpent(bench.db, 'p1', 'ai_credit')).toBe(7);
  });

  it('the dancing avatar is a paid-plan feature: no dance without it, and a new avatar stays still', async () => {
    // This family's plan gives credits but no dancing avatar.
    await seedFreePlan(bench.db, [...TEST_FREE_GRANTS, { component: 'child_slots', quantity: 5, reset: 'lifetime' }, { component: 'ai_credit', quantity: 16, reset: 'lifetime' }]);
    await expect(animateAvatar(people, p1, 'c1')).rejects.toMatchObject({ status: 402, code: 'PLAN_FEATURE' });
    bench.characterDeps.purchasingOn = async () => true;
    await setAvatar(people, p1, 'child', 'c1', { source: 'portrait' });
    await bench.drain();
    const jobs = await bench.db.collection('jobs').get();
    expect(jobs.docs.filter((d) => d.data().kind === 'likeness.animate')).toHaveLength(0);
    expect(jobs.docs.some((d) => d.data().kind === 'likeness.avatar')).toBe(true);
  });

  it('counts story starts towards the safety cap', async () => {
    const services = { ...bench.services, purchasingOn: async () => true, prices: async () => DEFAULT_AI_CREDITS };
    await createStory(services, p1, { childId: 'c1', modeId: 'wizard', idempotencyKey: key() });
    expect((await bench.db.collection('aiUsage').doc('p1').get()).data()).toMatchObject({ hourCount: 1, dayCount: 1 });
  });
});
