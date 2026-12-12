import { describe, expect, it } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import { displayText, extractCastTokens, isPlaceholderImageUrl, loadCast } from '../cast';
import { castSheetReferences, castSheetSource, rollupArt, statusFromArt } from '../jobs';
import {
  backCoverScene,
  coerceSceneTag,
  coverScene,
  degenerateReason,
  fitPageCount,
  outfitsFrom,
  rawPagesFrom,
  repairScene,
  toManuscriptPages,
  type PaginationOutput,
  type RawPage,
} from '../pagination';
import { storyFromDocument } from '../story-source';
import { completeStory } from './helpers';

describe('cast tokens', () => {
  it('finds every token format in order', () => {
    expect(extractCastTokens('[[cast:a]] met $$b$$ and $ccccccccccccccc$ and $$b$$')).toEqual(['a', 'b', 'ccccccccccccccc']);
  });
});

describe('loadCast', () => {
  it('is owner-scoped, drops placeholders and never uses the avatar', async () => {
    const db = new FakeFirestore().asFirestore();
    await db.collection('children').doc('c1').set({
      ownerUid: 'p1',
      displayName: 'Emma',
      photos: ['https://picsum.photos/seed/x/1', 'https://img/real.jpg'],
      likeness: {
        photos: ['https://picsum.photos/seed/x/1', 'https://img/real.jpg'],
        portrait: 'https://picsum.photos/seed/portrait/1',
        avatar: 'https://img/avatar.png',
      },
    });
    await db.collection('characters').doc('mine').set({ ownerUid: 'p1', displayName: 'Granny', type: 'Family' });
    await db.collection('characters').doc('theirs').set({ ownerUid: 'p2', displayName: 'Other' });
    await db.collection('characters').doc('gone').set({ ownerUid: 'p1', displayName: 'Gone', deletedAt: 1 });
    await db.collection('characters').doc('x2').set({ ownerUid: 'p2', displayName: 'Granny Smith' });
    await db.collection('characters').doc('x3').set({ ownerUid: 'p1', displayName: 'Granny Smith' });

    const story = storyFromDocument('s', completeStory({ text: '[[cast:c1]] visits $$theirs$$, [[cast:gone]] and $$Granny Smith$$.', castIds: ['mine'] }));
    const cast = await loadCast(db, story);
    expect(cast.members.map((m) => [m.castId, m.role])).toEqual([
      ['c1', 'hero'],
      ['mine', 'supporting'],
      ['x3', 'supporting'],
    ]);
    const emma = cast.byId.get('c1')!;
    expect(emma.likeness).toEqual({ portrait: null, appearance: null, photos: ['https://img/real.jpg'] });
    expect(castSheetSource(emma)).toBe('photos');
    expect(castSheetReferences(emma)).toEqual(['https://img/real.jpg']);
    expect(castSheetSource(cast.byId.get('mine')!)).toBe('appearance');
    expect(displayText(story.text, cast)).toBe('Emma visits a friend, a friend and Granny Smith.');
    expect(isPlaceholderImageUrl('https://via.placeholder.com/1')).toBe(true);
  });
});

describe('pagination repair and fitting', () => {
  it('coerces scene tags from the words', () => {
    expect(coerceSceneTag('indoor-night', '')).toBe('indoor-night');
    expect(coerceSceneTag('night-time', 'bedroom by lamplight')).toBe('indoor-night');
    expect(coerceSceneTag(undefined, 'a forest')).toBe('outdoor-day');
  });

  it('repairs scenes and fills gaps from the previous page', () => {
    expect(repairScene({ locationDescription: 'a hall', actors: [] }, ['a'], 2)).toMatchObject({ locationKey: 'scene-2', actors: [{ id: 'a' }], sceneTag: 'indoor-day' });
    const pages = rawPagesFrom({
      pages: [
        { pageNumber: 1, text: 'One.', actors: ['a'], imageScene: { locationKey: 'park', locationDescription: 'a park' } },
        { pageNumber: 2, text: 'Two.', actors: ['$$b$$'] },
        { pageNumber: 3, text: '  ', actors: [] },
      ],
    });
    expect(pages).toHaveLength(2);
    expect(pages[1].scene).toMatchObject({ locationKey: 'park', actors: [{ id: 'b', action: 'in the scene' }] });
  });

  it('fits to exactly the length by merging and splitting', () => {
    const page = (text: string): RawPage => ({ text, actors: [], scene: null });
    const merged = fitPageCount([page('A.'), page('B.'), page('C long sentence here.'), page('D.')], 2)!;
    expect(merged.map((p) => p.text)).toEqual(['A. B.', 'C long sentence here. D.']);
    const split = fitPageCount([page('One. Two. Three. Four.')], 3)!;
    expect(split).toHaveLength(3);
    expect(split.map((p) => p.text).join(' ')).toBe('One. Two. Three. Four.');
    expect(fitPageCount([page('Hi')], 2)).toBeNull();
    expect(degenerateReason(merged, 3)).toBe('no text page has a usable scene');
  });
});

describe('back cover scene', () => {
  async function twoCast() {
    const db = new FakeFirestore().asFirestore();
    await db.collection('children').doc('c1').set({ ownerUid: 'p1', displayName: 'Emma' });
    await db.collection('characters').doc('g').set({ ownerUid: 'p1', displayName: 'Granny', type: 'Family' });
    const story = storyFromDocument('s', completeStory({ text: '[[cast:c1]] and [[cast:g]].', castIds: ['g'] }));
    return loadCast(db, story);
  }
  const lastPage = {
    scene: { location: 'a moonlit garden', presentCast: ['g'], action: '', locationKey: 'garden', mood: '', tag: 'outdoor-night', castActions: [] },
  };

  it("keeps the model's scene and guarantees the hero", async () => {
    const cast = await twoCast();
    const output = {
      pages: [],
      backCover: { locationKey: 'picnic', locationDescription: 'a hilltop picnic', actors: [{ id: 'g', action: 'waving' }], sceneTag: 'outdoor-day' },
    } as PaginationOutput;
    const scene = backCoverScene(output, [lastPage], cast);
    expect(scene.location).toBe('a hilltop picnic');
    expect(scene.presentCast).toEqual(['c1', 'g']);
    expect(scene.action.split('\n')[0]).toBe('Emma: smiling and celebrating together, happy the adventure is over');
  });

  it("falls back to everyone at the last page's place", async () => {
    const cast = await twoCast();
    const scene = backCoverScene(null, [lastPage], cast);
    expect(scene).toMatchObject({ location: 'a moonlit garden', locationKey: 'garden', tag: 'outdoor-night', presentCast: ['c1', 'g'] });
    expect(scene.castActions.every((c) => c.action.startsWith('smiling'))).toBe(true);
    expect(backCoverScene(null, [], cast)).toMatchObject({ location: 'a magical storybook world', locationKey: 'back-cover' });
  });
});

describe('outfits', () => {
  async function twoCast() {
    const db = new FakeFirestore().asFirestore();
    await db.collection('children').doc('c1').set({ ownerUid: 'p1', displayName: 'Emma' });
    await db.collection('characters').doc('g').set({ ownerUid: 'p1', displayName: 'Granny', type: 'Family' });
    const story = storyFromDocument('s', completeStory({ text: '[[cast:c1]] and [[cast:g]].', castIds: ['g'] }));
    return loadCast(db, story);
  }
  const at = (key: string, actors: Array<{ id: string; action?: string; outfit?: string }>) => ({
    locationKey: key,
    locationDescription: `the ${key}`,
    actors,
  });
  const output: PaginationOutput = {
    pages: [
      { pageNumber: 1, text: 'Emma got ready.', actors: ['c1'], imageScene: at('home', [{ id: 'c1', outfit: 'a red raincoat and yellow wellies' }]) },
      { pageNumber: 2, text: 'Off to the woods.', actors: ['c1', 'g'], imageScene: at('woods', [{ id: 'c1' }, { id: 'g', outfit: 'a green cardigan' }]) },
      { pageNumber: 3, text: 'Granny alone.', actors: ['g'], imageScene: at('woods', [{ id: 'g' }]) },
      { pageNumber: 4, text: 'Emma put on her pyjamas.', actors: ['c1'], imageScene: at('home', [{ id: 'c1', outfit: 'blue star pyjamas' }]) },
      { pageNumber: 5, text: 'Goodnight.', actors: ['c1', 'g'] },
    ],
  };

  it('keeps the clothes a character is introduced in until the text changes them', async () => {
    const cast = await twoCast();
    const pages = toManuscriptPages(rawPagesFrom(output), cast);
    const wearing = (n: number, castId: string) => pages[n - 1].scene.castActions.find((c) => c.castId === castId)?.outfit;
    expect(wearing(1, 'c1')).toBe('a red raincoat and yellow wellies');
    expect(wearing(2, 'c1')).toBe('a red raincoat and yellow wellies');
    expect(wearing(3, 'g')).toBe('a green cardigan');
    expect(wearing(4, 'c1')).toBe('blue star pyjamas');
    // Page 5 had no scene: it inherits page 4's place, not page 4's change of clothes as a new one.
    expect(wearing(5, 'c1')).toBe('blue star pyjamas');
    expect(wearing(5, 'g')).toBe('a green cardigan');
    expect(outfitsFrom(pages, 'first')).toEqual({ c1: 'a red raincoat and yellow wellies', g: 'a green cardigan' });

    // The cover dresses everyone as introduced; the back cover as they end.
    const front = coverScene(null, pages, cast);
    expect(front.castActions.find((c) => c.castId === 'c1')?.outfit).toBe('a red raincoat and yellow wellies');
    const back = backCoverScene(null, pages, cast);
    expect(back.castActions.find((c) => c.castId === 'c1')?.outfit).toBe('blue star pyjamas');
    expect(back.castActions.find((c) => c.castId === 'g')?.outfit).toBe('a green cardigan');
  });

  it('keeps a change of clothes when two pages are merged', async () => {
    const cast = await twoCast();
    const fitted = fitPageCount(rawPagesFrom(output), 4)!;
    const pages = toManuscriptPages(fitted, cast);
    expect(pages.at(-1)!.scene.castActions.find((c) => c.castId === 'c1')?.outfit).toBe('blue star pyjamas');
  });

  it('leaves outfits out when the model described none', async () => {
    const cast = await twoCast();
    const pages = toManuscriptPages(rawPagesFrom({ pages: [{ pageNumber: 1, text: 'Hi.', actors: ['c1'], imageScene: at('home', [{ id: 'c1' }]) }] }), cast);
    expect(pages[0].scene.castActions[0]).toEqual({ castId: 'c1', action: 'in the scene' });
    expect(outfitsFrom(pages, 'first')).toEqual({});
  });
});

describe('art rollup', () => {
  const page = (n: number, artUrl: string | null, status: 'running' | 'failed' | 'succeeded' | null, kind: 'cover' | 'story' | 'title' = 'story') =>
    ({ id: String(n), pageNumber: n, kind, artUrl, artJob: status ? { jobId: `j${n}`, status } : null }) as never;

  it('is ready, partial, failed or still illustrating', () => {
    expect(statusFromArt(rollupArt([page(1, 'u', 'succeeded', 'cover'), page(2, 'u', 'succeeded'), page(3, null, null, 'title')]))).toBe('ready');
    expect(statusFromArt(rollupArt([page(1, 'u', 'succeeded'), page(2, null, 'failed')]))).toBe('partial');
    expect(statusFromArt(rollupArt([page(1, null, 'failed')]))).toBe('failed');
    expect(statusFromArt(rollupArt([page(1, null, 'running')]))).toBe('illustrating');
    expect(rollupArt([page(1, null, 'running')], new Map([[1, 'failed']])).art).toEqual({ total: 1, done: 0, failed: 1 });
  });
});
