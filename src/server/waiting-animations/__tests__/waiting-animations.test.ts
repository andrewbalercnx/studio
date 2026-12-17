import { describe, expect, it, vi } from 'vitest';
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
import { generateForLibrary } from '../generate';
import { characterPrompt, registerWaitingAnimationJobs, type WaitingAnimationJobDeps } from '../jobs';
import { InProcessDispatcher } from '../../jobs/dispatcher';
import { JobRegistry } from '../../jobs/registry';
import { JobRunner } from '../../jobs/runner';
import { ANIMATE_FIRST_CHECK_MS } from '../../characters/likeness-jobs';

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

  describe('generate one in Admin', () => {
    const PNG = 'data:image/png;base64,iVBORw0KGgo=';

    async function generator(options: { testMode?: boolean; check?: ReturnType<typeof vi.fn> } = {}) {
      const { db, deps } = await setup({ feature: false });
      const dispatcher = new InProcessDispatcher({ sleep: async () => undefined });
      const ai = {
        generateImage: vi.fn(async (_options: { flowName: string; prompt: string }) => ({ mediaUrl: PNG, text: '', model: {}, attempts: 1 })),
        call: vi.fn(async (o: { run: (model: { model: string }) => Promise<unknown> }) => ({ result: await o.run({ model: 'fal-ai/fake' }), model: {}, attempts: 1 })),
      };
      const video = {
        submit: vi.fn(async () => ({ provider: 'fal' as const, model: 'fal-ai/fake', statusUrl: 'https://fal/status', responseUrl: 'https://fal/response' })),
        check: options.check ?? vi.fn(async () => ({ state: 'done' as const, video: { bytes: Buffer.from('mp4'), contentType: 'video/mp4', generatedWith: 'fake' } })),
      };
      const jobDeps: WaitingAnimationJobDeps = {
        ai: ai as unknown as WaitingAnimationJobDeps['ai'],
        blobs: deps.blobs,
        fetchImage: async () => PNG,
        testMode: () => options.testMode === true,
        video: video as unknown as WaitingAnimationJobDeps['video'],
      };
      const runner = new JobRunner({ registry: registerWaitingAnimationJobs(new JobRegistry(), async () => jobDeps), dispatcher, db, retryDelayMs: () => 0 });
      return { db, deps, runner, dispatcher, ai, video };
    }

    it('draws the character, animates it, and makes the first ready one the default', async () => {
      const pending = { state: 'pending' as const };
      const check = vi.fn().mockResolvedValueOnce(pending).mockResolvedValue({ state: 'done', video: { bytes: Buffer.from('mp4'), contentType: 'video/mp4', generatedWith: 'fake' } });
      const { db, deps, runner, dispatcher, ai, video } = await generator({ check });
      const started = await generateForLibrary({ db, runner }, admin, { name: 'Dragon', prompt: 'a small green dragon' });
      expect(started).toMatchObject([{ name: 'Dragon', status: 'generating', url: null, isDefault: false, source: 'generated', prompt: 'a small green dragon' }]);
      // Not offered to parents while it is being made.
      expect((await waitingAnimationsFor(deps, parent, 'c1')).choices).toEqual([]);
      await dispatcher.drain();
      expect(ai.generateImage.mock.calls[0][0]).toMatchObject({ flowName: 'waitingAnimation.still', prompt: characterPrompt('a small green dragon') });
      expect(video.submit).toHaveBeenCalledTimes(1);
      expect(check).toHaveBeenCalledTimes(2);
      expect(dispatcher.dispatched.find((d) => d.kind === 'waitingAnimation.check')?.delayMs).toBe(ANIMATE_FIRST_CHECK_MS);
      const [ready] = await listLibrary(db);
      expect(ready).toMatchObject({ status: 'ready', isDefault: true, active: true, contentType: 'video/mp4', error: null });
      expect(ready.url).toContain('.mp4');
      expect(ready.stillUrl).toContain('.png');
      const view = await waitingAnimationsFor(deps, parent, 'c1');
      expect(view.playing?.id).toBe(ready.id);
    });

    it('a failed render is shown to the admin and never offered; it cannot be made the default', async () => {
      const check = vi.fn(async () => ({ state: 'failed' as const, message: 'boom' }));
      const { db, deps, runner, dispatcher } = await generator({ check });
      const [item] = await generateForLibrary({ db, runner }, admin, { name: 'Robot', prompt: 'a friendly robot' });
      await expect(updateLibraryItem(db, item.id, { isDefault: true })).rejects.toMatchObject({ code: 'ANIMATION_NOT_READY' });
      await dispatcher.drain();
      const [failed] = await listLibrary(db);
      expect(failed).toMatchObject({ status: 'failed', url: null, isDefault: false });
      expect(failed.error).toContain('boom');
      expect((await waitingAnimationsFor(deps, parent, 'c1')).choices).toEqual([]);
      expect(await deleteLibraryItem(deps, item.id)).toEqual([]);
    });

    it('TEST_MODE stores the fixture picture without calling a model', async () => {
      const { db, runner, dispatcher, ai, video } = await generator({ testMode: true });
      await generateForLibrary({ db, runner }, admin, { name: 'Cat', prompt: 'a cat' });
      await dispatcher.drain();
      expect(ai.generateImage).not.toHaveBeenCalled();
      expect(video.submit).not.toHaveBeenCalled();
      expect(await listLibrary(db)).toMatchObject([{ status: 'ready', contentType: 'image/png', isDefault: true }]);
    });
  });
});
