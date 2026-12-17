import { beforeEach, describe, expect, it, vi } from 'vitest';

const enforcePersonaScope = vi.fn();
vi.mock('@/lib/persona.server', () => ({
  enforcePersonaScope: (...args: unknown[]) => enforcePersonaScope(...args),
}));

import { keepFriend } from '../../characters/keep';
import { listPeople } from '../../characters/service';
import { loadFamilyRoster } from '../context';
import { getStoryWithTurns, MAX_NEW_FRIENDS } from '../views';
import { createStory, submitTurn } from '../service';
import { createBench, key, seed, user, type Bench } from './helpers';

const p1 = user('p1');
let bench: Bench;

beforeEach(async () => {
  enforcePersonaScope.mockReset();
  enforcePersonaScope.mockResolvedValue({ ok: true, persona: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  bench = createBench({ testMode: true });
  await seed(bench.db);
});

/** A finished story for Emma (c1) that made the given characters. */
async function storyThatMade(names: string[]): Promise<string> {
  const created = await createStory(bench.services, p1, { childId: 'c1', modeId: 'wizard', idempotencyKey: key() });
  for (let i = 0; i < 4; i++) {
    await submitTurn(bench.services, p1, created.storyId, { input: { kind: 'choice', optionId: 'A' }, idempotencyKey: key() });
  }
  await bench.drain();
  const ref = bench.db.collection('stories').doc(created.storyId);
  const cast = ((await ref.get()).data()?.cast ?? []) as unknown[];
  for (const name of names) {
    const id = `${created.storyId}-${name.toLowerCase()}`;
    await bench.db.collection('characters').doc(id).set({ ownerUid: 'p1', displayName: name, type: 'Other', childId: 'c1', origin: 'story', originStoryId: created.storyId });
    cast.push({ castId: id, ref: { kind: 'character', id }, role: 'supporting', addedBy: 'ai' });
  }
  await ref.update({ cast });
  return created.storyId;
}

const newFriends = async (storyId: string) => (await getStoryWithTurns(bench.db, p1, storyId)).story.newFriends.map((f) => f.displayName);

describe('Keep a friend', () => {
  it('asks about the characters a finished story made, at most three, until each is answered', async () => {
    const storyId = await storyThatMade(['Pickle', 'Moon', 'Bolt', 'Fizz']);
    expect(await newFriends(storyId)).toEqual(['Pickle', 'Moon', 'Bolt']);
    expect(MAX_NEW_FRIENDS).toBe(3);

    expect(await keepFriend(bench.db, p1, `${storyId}-pickle`, true)).toEqual({ id: `${storyId}-pickle`, keep: 'kept' });
    expect(await keepFriend(bench.db, p1, `${storyId}-moon`, false)).toEqual({ id: `${storyId}-moon`, keep: 'declined' });
    expect(await newFriends(storyId)).toEqual(['Bolt', 'Fizz']);
    // A second answer changes nothing.
    expect((await keepFriend(bench.db, p1, `${storyId}-moon`, true)).keep).toBe('declined');
  });

  it('brings back only kept characters in later stories, and lists only those for the parent', async () => {
    const storyId = await storyThatMade(['Pickle', 'Moon', 'Bolt']);
    await keepFriend(bench.db, p1, `${storyId}-pickle`, true);
    await keepFriend(bench.db, p1, `${storyId}-moon`, false);

    const roster = await loadFamilyRoster(bench.db, 'p1', 'c1', new Date());
    const names = roster.people.map((p) => p.displayName);
    expect(names).toContain('Pickle');
    expect(names).not.toContain('Moon');
    expect(names).not.toContain('Bolt'); // never answered: not kept
    // The story that made them still knows them all.
    const own = await loadFamilyRoster(bench.db, 'p1', 'c1', new Date(), [`${storyId}-moon`, `${storyId}-bolt`]);
    expect(own.people.map((p) => p.displayName)).toEqual(expect.arrayContaining(['Moon', 'Bolt']));

    const world = await listPeople(bench.db, p1, 'character', { childId: 'c1' });
    expect(world.map((c) => c.displayName)).toEqual(['Pickle', 'Rex']);
    expect(world.find((c) => c.displayName === 'Pickle')).toMatchObject({ origin: 'story', keep: 'kept' });
  });

  it("refuses a parent-made character, an unfinished story, another family's character and another child's persona", async () => {
    await expect(keepFriend(bench.db, p1, 'ch1', true)).rejects.toMatchObject({ code: 'NOT_FROM_A_STORY' });
    await expect(keepFriend(bench.db, p1, 'other1234567890xyz', true)).rejects.toMatchObject({ code: 'CHARACTER_NOT_FOUND' });

    const storyId = await storyThatMade(['Pickle']);
    await bench.db.collection('stories').doc(storyId).update({ status: 'finishing' });
    await expect(keepFriend(bench.db, p1, `${storyId}-pickle`, true)).rejects.toMatchObject({ code: 'STORY_NOT_COMPLETE' });
    await bench.db.collection('stories').doc(storyId).update({ status: 'complete' });

    enforcePersonaScope.mockResolvedValue({ ok: false, status: 403, code: 'PERSONA_SCOPE_MISMATCH', message: 'Not yours' });
    await expect(keepFriend(bench.db, p1, `${storyId}-pickle`, true)).rejects.toMatchObject({ code: 'PERSONA_SCOPE_MISMATCH' });
    expect(enforcePersonaScope).toHaveBeenLastCalledWith(expect.objectContaining({ effectiveChildId: 'c1' }));
  });
});
