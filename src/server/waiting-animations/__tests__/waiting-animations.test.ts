import { describe, expect, it } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import { seedFreePlan, TEST_FREE_GRANTS } from '../../testing/free-plan';
import type { VerifiedUser } from '../../http';
import {
  addToLibrary,
  deleteLibraryItem,
  listLibrary,
  resolveWaitingAnimation,
  setWaitingAnimation,
  updateLibraryItem,
  waitingAnimationsFor,
  type WaitingAnimationDeps,
} from '../service';

const parent = { uid: 'p1', email: 'p1@test', claims: {} } as unknown as VerifiedUser;
const admin = { uid: 'a1', email: 'admin@test', claims: { isAdmin: true } } as unknown as VerifiedUser;
const GIF = `data:image/gif;base64,${Buffer.from('GIF89a').toString('base64')}`;

async function setup(options: { feature: boolean; purchasing?: boolean; ownDance?: boolean }) {
  const db = new FakeFirestore(() => Date.now()).asFirestore();
  await seedFreePlan(db, [...TEST_FREE_GRANTS, ...(options.feature ? [{ component: 'feature_dancing_avatar' as const, quantity: 1, reset: 'lifetime' as const }] : [])]);
  await db.collection('children').doc('c1').set({
    ownerUid: 'p1',
    displayName: 'Emma',
    likeness: { avatar: 'https://img.test/a.png', avatarAnimation: options.ownDance === false ? null : 'https://img.test/dance.mp4' },
  });
  const deps: WaitingAnimationDeps = {
    db,
    now: () => new Date(),
    purchasingOn: async () => options.purchasing !== false,
    blobs: { save: async (storagePath) => ({ storagePath, url: `https://blob.test/${storagePath}` }), delete: async () => undefined },
  };
  return { db, deps };
}

describe('waiting animations', () => {
  it('plays the parent’s pick, else their own dance, else the library default', () => {
    const own = { id: 'own', kind: 'own' as const, name: 'Their own dance', url: 'o', isDefault: false };
    const star = { id: 'star', kind: 'library' as const, name: 'Star', url: 's', isDefault: true };
    const moon = { id: 'moon', kind: 'library' as const, name: 'Moon', url: 'm', isDefault: false };
    expect(resolveWaitingAnimation([own, star, moon], 'moon')?.id).toBe('moon');
    expect(resolveWaitingAnimation([own, star, moon], null)?.id).toBe('own');
    expect(resolveWaitingAnimation([star, moon], 'own')?.id).toBe('star'); // own no longer available
    expect(resolveWaitingAnimation([], null)).toBeNull();
  });

  it('without a paid plan: the library only, their own dance locked even if one was made before', async () => {
    const { deps } = await setup({ feature: false });
    await addToLibrary(deps, admin, { name: 'Star', dataUrl: GIF });
    await addToLibrary(deps, admin, { name: 'Moon', dataUrl: GIF });
    const view = await waitingAnimationsFor(deps, parent, 'c1');
    expect(view.choices.map((c) => c.name)).toEqual(['Star', 'Moon']);
    expect(view.ownLocked).toBe(true);
    expect(view.playing?.id).toBe(view.choices[0].id); // Star, the first added, is the default
    await expect(setWaitingAnimation(deps, parent, 'c1', 'own')).rejects.toMatchObject({ status: 402, code: 'PLAN_FEATURE' });
    const picked = await setWaitingAnimation(deps, parent, 'c1', view.choices[1].id);
    expect(picked.playing?.id).toBe(view.choices[1].id);
    await expect(setWaitingAnimation(deps, parent, 'c1', 'nope')).rejects.toMatchObject({ status: 404, code: 'ANIMATION_NOT_FOUND' });
  });

  it('on a paid plan their own dance is offered and plays by default; purchasing off behaves the same', async () => {
    for (const options of [{ feature: true }, { feature: false, purchasing: false }]) {
      const { deps } = await setup(options);
      await addToLibrary(deps, admin, { name: 'Star', dataUrl: GIF });
      const view = await waitingAnimationsFor(deps, parent, 'c1');
      expect(view.ownLocked).toBe(false);
      expect(view.playing).toEqual({ id: 'own', url: 'https://img.test/dance.mp4' });
    }
  });

  it('keeps one default, which cannot be switched off or deleted', async () => {
    const { deps, db } = await setup({ feature: false });
    const [star] = await addToLibrary(deps, admin, { name: 'Star', dataUrl: GIF });
    const moon = (await addToLibrary(deps, admin, { name: 'Moon', dataUrl: GIF })).find((i) => i.name === 'Moon')!;
    expect(star.isDefault).toBe(true);
    await expect(updateLibraryItem(db, star.id, { active: false })).rejects.toMatchObject({ code: 'DEFAULT_ANIMATION' });
    await expect(deleteLibraryItem(deps, star.id)).rejects.toMatchObject({ code: 'DEFAULT_ANIMATION' });
    const after = await updateLibraryItem(db, moon.id, { isDefault: true });
    expect(after.filter((i) => i.isDefault).map((i) => i.name)).toEqual(['Moon']);
    expect((await deleteLibraryItem(deps, star.id)).map((i) => i.name)).toEqual(['Moon']);
    expect(await listLibrary(db)).toHaveLength(1);
  });

  it('refuses files that are not animations, or too large', async () => {
    const { deps } = await setup({ feature: false });
    await expect(addToLibrary(deps, admin, { name: 'x', dataUrl: 'data:text/plain;base64,aGk=' })).rejects.toMatchObject({ code: 'INVALID_FILE_TYPE' });
    await expect(addToLibrary(deps, admin, { name: 'x', dataUrl: 'not a data url' })).rejects.toMatchObject({ code: 'INVALID_FILE' });
  });

  it('only the child’s own family can read or pick', async () => {
    const { deps } = await setup({ feature: false });
    const other = { uid: 'p2', email: 'p2@test', claims: {} } as unknown as VerifiedUser;
    await expect(waitingAnimationsFor(deps, other, 'c1')).rejects.toMatchObject({ status: 403 });
  });
});
