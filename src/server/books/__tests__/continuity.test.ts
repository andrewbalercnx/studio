import { describe, expect, it } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import type { Scene } from '../../data/schemas/manuscript';
import { buildPagePrompt, continuityBlock, nightRule } from '../art-prompts';
import { loadCast, type Cast } from '../cast';
import { applyContinuity, buildContinuityPrompt, CONTINUITY_PROMPT_TITLE } from '../continuity';
import type { ManuscriptPageData } from '../pagination';
import { storyFromDocument } from '../story-source';
import { completeStory } from './helpers';

async function emmaCast(): Promise<Cast> {
  const db = new FakeFirestore().asFirestore();
  await db.collection('children').doc('c1').set({ ownerUid: 'p1', displayName: 'Emma' });
  return loadCast(db, storyFromDocument('s', completeStory({ text: '[[cast:c1]] plays.', castIds: [] })));
}

function scene(locationKey: string, location: string, tag = 'outdoor-day'): Scene {
  return { location, presentCast: ['c1'], action: 'Emma: playing', locationKey, mood: 'bright morning light', tag, castActions: [{ castId: 'c1', action: 'playing' }] };
}

function pages(): ManuscriptPageData[] {
  return [
    { pageNumber: 1, text: 'Emma runs into the garden.', narrationText: 'Emma runs into the garden.', scene: scene('garden', 'a sunny garden') },
    { pageNumber: 2, text: 'She climbs the apple tree.', narrationText: 'x', scene: scene('back-garden', 'a garden with an apple tree') },
    { pageNumber: 3, text: 'At bedtime she looks out of her window.', narrationText: 'x', scene: scene('bedroom', 'a small bedroom', 'indoor-day') },
  ];
}

const plan = {
  setting: { season: 'early autumn', timeline: 'one day, morning to bedtime', tone: 'cosy and gently funny', feelingArc: 'playful, then sleepy' },
  locations: [
    { key: 'garden', description: 'a narrow garden: a blue gate on the left, an old apple tree with a rope swing in the middle' },
    { key: 'bedroom', description: 'a small attic bedroom: a round window over the bed, star wallpaper' },
  ],
  pages: [
    { pageNumber: 1, locationKey: 'garden', timeOfDay: 'early morning', season: 'early autumn', weather: 'clear', lighting: 'low sun from the right', viewpoint: 'wide, from the gate', feeling: 'playful', notes: '' },
    // Page 2: the paginator's "back-garden" is the same place, merged into "garden".
    { pageNumber: 2, locationKey: 'garden', timeOfDay: 'mid-morning', notes: 'Same garden as page 1: the blue gate' },
    { pageNumber: 3, locationKey: 'bedroom', timeOfDay: 'bedtime', weather: 'a clear starry night', lighting: 'moonlight through the round window' },
  ],
  cover: { locationKey: 'garden', timeOfDay: 'golden hour' },
};

describe('continuity pass', () => {
  it('shows the model every page, both covers and the page count it must cover', async () => {
    const cast = await emmaCast();
    const prompt = buildContinuityPrompt({ pages: pages(), cover: scene('garden', 'cover garden'), backCover: scene('garden', 'back garden'), cast, title: 'Apple Day', synopsis: null });
    expect(prompt.startsWith(CONTINUITY_PROMPT_TITLE)).toBe(true);
    expect(prompt).toContain('PAGE 3\n  text: At bedtime she looks out of her window.');
    expect(prompt).toContain('[back-garden] a garden with an apple tree');
    expect(prompt).toContain('present: Emma');
    expect(prompt).toContain('1 to 3:');
    expect(prompt).toContain('TITLE: Apple Day');
    expect(prompt).toContain('setting.feelingArc');
    expect(prompt).toContain('60 to 100 words');
    expect(prompt).toContain('must NOT repeat the viewpoint of the page before');
  });

  it('gives every page at a place one look, merging duplicate keys, with time, season and weather per page', async () => {
    const cast = await emmaCast();
    const result = applyContinuity(plan, { pages: pages(), cover: scene('garden', 'cover garden'), backCover: scene('bedroom', 'a bedroom'), cast })!;
    const [p1, p2, p3] = result.pages.map((p) => p.scene);
    expect(p1.location).toBe(plan.locations[0].description);
    expect(p2.location).toBe(plan.locations[0].description);
    expect(p2.locationKey).toBe('garden');
    // Page 2 left season, weather and light out: they carry over from page 1; viewpoint and notes do not.
    expect(p2.continuity).toEqual({ timeOfDay: 'mid-morning', season: 'early autumn', weather: 'clear', lighting: 'low sun from the right', viewpoint: '', feeling: 'playful', notes: 'Same garden as page 1: the blue gate' });
    expect(p3.location).toMatch(/^a small attic bedroom/);
    expect(p3.tag).toBe('indoor-night');
    expect(p3.continuity?.notes).toBe('');
    // Text, cast and actions are never touched.
    expect(result.pages.map((p) => p.text)).toEqual(pages().map((p) => p.text));
    expect(p3.castActions).toEqual(pages()[2].scene.castActions);
    expect(result.cover.location).toBe(plan.locations[0].description);
    expect(result.cover.continuity?.timeOfDay).toBe('golden hour');
    // The back cover had no entry: it keeps its place's canonical look and the last page's time.
    expect(result.backCover.location).toMatch(/^a small attic bedroom/);
    expect(result.backCover.continuity?.timeOfDay).toBe('bedtime');
    // A cover without its own feeling takes the book's tone, not a page's moment.
    expect(result.cover.continuity?.feeling).toBe('cosy and gently funny');
    expect(result.setting).toEqual({
      season: 'early autumn',
      timeline: 'one day, morning to bedtime',
      tone: 'cosy and gently funny',
      feelingArc: 'playful, then sleepy',
      locations: { garden: plan.locations[0].description, bedroom: plan.locations[1].description },
    });
  });

  it('keeps a page whose key the plan does not know, and fills a skipped page from the one before', async () => {
    const cast = await emmaCast();
    const result = applyContinuity(
      { setting: { season: 'winter' }, locations: [{ key: 'garden', description: 'a snowy garden' }], pages: [{ pageNumber: 1, locationKey: 'nowhere', timeOfDay: 'noon', weather: 'snowing' }] },
      { pages: pages(), cover: scene('x', 'x'), backCover: scene('y', 'y'), cast }
    )!;
    expect(result.pages[0].scene.locationKey).toBe('garden');
    expect(result.pages[0].scene.location).toBe('a snowy garden');
    expect(result.pages[1].scene.location).toBe('a garden with an apple tree');
    expect(result.pages[1].scene.continuity).toEqual({ timeOfDay: 'noon', season: 'winter', weather: 'snowing', lighting: '', viewpoint: '', feeling: '', notes: '' });
    expect(result.pages[2].scene.tag).toBe('indoor-day');
  });

  it("dresses each character from the wardrobe: introduced once, changed only where the plan says", async () => {
    const cast = await emmaCast();
    const result = applyContinuity(
      {
        pages: [{ pageNumber: 1, timeOfDay: 'morning' }],
        wardrobe: [
          { castId: 'c1', fromPage: 3, outfit: 'blue star pyjamas' },
          { castId: 'c1', fromPage: 1, outfit: 'a red raincoat and yellow wellies' },
          { castId: 'nobody', fromPage: 1, outfit: 'a cape' },
        ],
      },
      { pages: pages(), cover: scene('garden', 'a garden'), backCover: scene('bedroom', 'a bedroom'), cast }
    )!;
    const wearing = (n: number) => result.pages[n - 1].scene.castActions[0].outfit;
    expect([wearing(1), wearing(2), wearing(3)]).toEqual(['a red raincoat and yellow wellies', 'a red raincoat and yellow wellies', 'blue star pyjamas']);
    // The cover in the clothes they are introduced in, the back cover in the clothes they end in.
    expect(result.cover.castActions[0].outfit).toBe('a red raincoat and yellow wellies');
    expect(result.backCover.castActions[0].outfit).toBe('blue star pyjamas');
  });

  it('dresses a character the plan started late in their first outfit, and leaves the undressed bare', async () => {
    const cast = await emmaCast();
    const late = applyContinuity({ wardrobe: [{ castId: 'c1', fromPage: 2, outfit: 'a green coat' }] }, { pages: pages(), cover: scene('g', 'g'), backCover: scene('g', 'g'), cast })!;
    expect(late.pages[0].scene.castActions[0].outfit).toBe('a green coat');
    const bare = applyContinuity({ pages: [{ pageNumber: 1, timeOfDay: 'noon' }] }, { pages: pages(), cover: scene('g', 'g'), backCover: scene('g', 'g'), cast })!;
    expect(bare.pages[0].scene.castActions[0]).toEqual({ castId: 'c1', action: 'playing' });
  });

  it('asks for clothes only, chosen for the whole story', async () => {
    const cast = await emmaCast();
    const prompt = buildContinuityPrompt({ pages: pages(), cover: scene('g', 'g'), backCover: scene('g', 'g'), cast, title: null, synopsis: null });
    expect(prompt).toContain('- c1: Emma');
    expect(prompt).toContain('Clothes and accessories only: never hair, face, skin or body');
  });

  it('returns null for an empty plan, so pagination scenes are kept', async () => {
    const cast = await emmaCast();
    const input = { pages: pages(), cover: scene('g', 'g'), backCover: scene('g', 'g'), cast };
    expect(applyContinuity(null, input)).toBeNull();
    expect(applyContinuity({ pages: [], locations: [] }, input)).toBeNull();
  });
});

describe('continuity in the page prompt', () => {
  const continuous: Scene = {
    ...scene('garden', 'a narrow garden with a blue gate'),
    continuity: { timeOfDay: 'dusk', season: 'early autumn', weather: 'light drizzle', lighting: 'grey-violet sky', viewpoint: 'close on the kite, looking up', feeling: 'hushed and a little spooky', notes: 'The kite from page 4 is still in the tree' },
  };

  it('tells the artist the time, season, weather, light and what carries over, at every level', async () => {
    const cast = await emmaCast();
    const member = cast.byId.get('c1')!;
    for (const level of ['full', 'noStyleImages', 'minimal'] as const) {
      const prompt = buildPagePrompt({
        kind: 'story',
        scene: continuous,
        present: [{ member, action: 'playing', referenceImage: null, referenceKind: null }],
        stylePrompt: 'watercolour',
        styleImageCount: 0,
        globalPrefix: null,
        title: null,
        heroName: 'Emma',
        heroAge: '5',
        level,
      });
      expect(prompt).toContain('SETTING CONTINUITY');
      expect(prompt).toContain('- Time of day: dusk');
      expect(prompt).toContain('- Weather: light drizzle');
      expect(prompt).toContain('- Feeling: hushed and a little spooky');
      expect(prompt).toContain('- Viewpoint: close on the kite, looking up');
      expect(prompt).not.toContain('NIGHT:'); // a day tag
      expect(prompt).toContain('- Keep from other pages: The kite from page 4 is still in the tree');
    }
  });

  it('tells every night picture it is dark, by its tag, with or without the pass', () => {
    expect(nightRule(scene('bedroom', 'a bedroom', 'indoor-night'))).toMatch(/^NIGHT: it is dark/);
    expect(nightRule(scene('garden', 'a garden', 'outdoor-day'))).toBe('');
  });

  it('adds nothing for a scene paginated before the pass', () => {
    expect(continuityBlock(scene('garden', 'a garden'))).toBe('');
    expect(continuityBlock({ ...scene('garden', 'a garden'), continuity: { timeOfDay: '', season: '', weather: '', lighting: '', viewpoint: '', feeling: '', notes: '' } })).toBe('');
  });
});
