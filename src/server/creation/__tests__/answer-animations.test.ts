import { describe, expect, it } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import { listAnswerAnimations } from '../answer-animations';

const anim = (type: string, order: number, extra: Record<string, unknown> = {}) => ({
  type,
  order,
  isActive: true,
  cssAnimationName: `a${order}`,
  cssKeyframes: `@keyframes a${order} {}`,
  durationMs: 400,
  easing: 'ease-in',
  ...extra,
});

describe('listAnswerAnimations', () => {
  it('returns active exits in admin order and the first active selection, with sound URLs', async () => {
    const fake = new FakeFirestore();
    fake.store.set('answerAnimations/exit-b', anim('exit', 2));
    fake.store.set('answerAnimations/exit-a', anim('exit', 1, { soundEffect: { audioUrl: 'https://x/whoosh.mp3' } }));
    fake.store.set('answerAnimations/exit-off', anim('exit', 0, { isActive: false }));
    fake.store.set('answerAnimations/exit-broken', anim('exit', 3, { cssKeyframes: undefined }));
    fake.store.set('answerAnimations/sel', anim('selection', 1, { durationMs: 99_999 }));

    const set = await listAnswerAnimations(fake.asFirestore());

    expect(set.exit.map((a) => a.id)).toEqual(['exit-a', 'exit-b']);
    expect(set.exit[0]).toEqual({
      id: 'exit-a',
      cssAnimationName: 'a1',
      cssKeyframes: '@keyframes a1 {}',
      durationMs: 400,
      easing: 'ease-in',
      soundUrl: 'https://x/whoosh.mp3',
    });
    expect(set.exit[1].soundUrl).toBeNull();
    expect(set.selection?.id).toBe('sel');
    expect(set.selection?.durationMs).toBe(5_000);
  });

  it('is empty when nothing is configured', async () => {
    expect(await listAnswerAnimations(new FakeFirestore().asFirestore())).toEqual({ exit: [], selection: null });
  });
});
