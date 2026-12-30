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
  pagesFromStory,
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

describe('page text from the story', () => {
  const page = (text: string): RawPage => ({ text, actors: [], scene: null });
  const STORY =
    '[[cast:c1]] meets Coach Otto at the stage door.\n\nThey learn the Bunny Hop and the Star Twirl together.\n\nShowtime! The crowd cheers as [[cast:c1]] takes a bow. The end.';

  it('cuts every page from the story, keeping its tokens and paragraph breaks, whatever the model wrote', () => {
    const { pages, dropped } = pagesFromStory(
      [page('$$c1$$ meets Coach Otto at the stage door, happily.'), page('They learn the Bunny Hop and the Star Twirl'), page('Showtime! The crowd cheers as $$c1$$ takes a bow.')],
      STORY
    );
    expect(dropped).toBe(0);
    expect(pages.map((p) => p.text)).toEqual([
      '[[cast:c1]] meets Coach Otto at the stage door.',
      'They learn the Bunny Hop and the Star Twirl together.',
      'Showtime! The crowd cheers as [[cast:c1]] takes a bow. The end.',
    ]);
  });

  it('drops a page that tells the ending again or is made up, so the book never repeats itself', () => {
    const { pages, dropped } = pagesFromStory(
      [
        page('[[cast:c1]] meets Coach Otto at the stage door.'),
        page('They learn the Bunny Hop and the Star Twirl together.'),
        page('Showtime! The crowd cheers as [[cast:c1]] takes a bow.'),
        page('Showtime! The crowd cheers as [[cast:c1]] takes a bow. The end.'),
        page('The next day they all had ice cream.'),
      ],
      STORY
    );
    expect(dropped).toBe(2);
    expect(pages.map((p) => p.text).join('\n\n')).toBe(STORY);
    // The count is made up from the story's own sentences.
    const fitted = fitPageCount(pages, 5)!;
    expect(fitted).toHaveLength(5);
    expect(fitted.map((p) => p.text).join(' ').split(/\s+/)).toEqual(STORY.split(/\s+/));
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
    } as unknown as PaginationOutput;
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
  it('are never taken from pagination: the continuity pass is their one source', async () => {
    const db = new FakeFirestore().asFirestore();
    await db.collection('children').doc('c1').set({ ownerUid: 'p1', displayName: 'Emma' });
    const cast = await loadCast(db, storyFromDocument('s', completeStory({ text: '[[cast:c1]].', castIds: [] })));
    // An old prompt (or a chatty model) may still send an outfit: it is dropped.
    const output = {
      pages: [{ pageNumber: 1, text: 'Hi.', actors: ['c1'], imageScene: { locationKey: 'home', locationDescription: 'the home', actors: [{ id: 'c1', outfit: 'a red raincoat' }] } }],
    } as unknown as PaginationOutput;
    const pages = toManuscriptPages(rawPagesFrom(output), cast);
    expect(pages[0].scene.castActions[0]).toEqual({ castId: 'c1', action: 'in the scene' });
    expect(outfitsFrom(pages, 'first')).toEqual({});
    expect(coverScene(output, pages, cast).castActions.every((c) => !c.outfit)).toBe(true);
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
