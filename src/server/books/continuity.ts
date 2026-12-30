/**
 * Scene continuity: the pass that runs inside `manuscript.paginate` once the pages are fitted, and
 * before they are committed. Each picture is drawn on its own, from its own page's scene, so
 * without this pass nothing keeps the place, the time of day, the weather or the season the same
 * from one picture to the next.
 *
 * One text-model call reads the whole paginated book and decides:
 * - the book-wide setting: the season and how time passes across the story, and the feel of the
 *   pictures (happy, thrilling, cosy) and how it changes through the book;
 * - one canonical look for each place (layout, colours, materials, landmarks), merging places the
 *   paginator labelled twice; every page set there gets exactly that description;
 * - what each character wears, chosen for the whole story, and the pages where the text changes it
 *   (the only source of outfits: pagination does not choose clothes);
 * - for each page (and both covers): time of day, season, weather, light, viewpoint, feeling, and notes on what the
 *   picture must keep from other pages (a landmark, the viewpoint, something left behind).
 *
 * The pass is an improvement, never a gate: if the model fails or returns nothing usable the
 * pages keep the scenes pagination gave them, and the job carries on.
 */
import { z } from 'zod';
import type { Manuscript, Scene, SceneContinuity } from '../data/schemas/manuscript';
import { castFor, displayText, type Cast } from './cast';
import { dressScene, outfitsFrom, SCENE_TAGS, withOutfit, type ManuscriptPageData } from './pagination';

// ---------------------------------------------------------------------------
// Model output (loose, like pagination's: repaired below)
// ---------------------------------------------------------------------------

const looseContinuitySchema = z.object({
  locationKey: z.string().optional(),
  feeling: z.string().optional(),
  timeOfDay: z.string().optional(),
  season: z.string().optional(),
  weather: z.string().optional(),
  lighting: z.string().optional(),
  viewpoint: z.string().optional(),
  notes: z.string().optional(),
  sceneTag: z.string().optional(),
});
type LooseContinuity = z.infer<typeof looseContinuitySchema>;

export const continuityOutputSchema = z.object({
  setting: z
    .object({
      season: z.string().optional(),
      timeline: z.string().optional(),
      tone: z.string().optional(),
      feelingArc: z.string().optional(),
    })
    .optional(),
  locations: z
    .array(
      z.object({
        key: z.string(),
        description: z.string(),
      })
    )
    .optional(),
  pages: z.array(looseContinuitySchema.extend({ pageNumber: z.number().int() })).optional(),
  /** What each character wears: one entry per outfit, worn from `fromPage` until their next entry. */
  wardrobe: z.array(z.object({ castId: z.string(), fromPage: z.number().int(), outfit: z.string() })).optional(),
  cover: looseContinuitySchema.optional(),
  backCover: looseContinuitySchema.optional(),
});
export type ContinuityOutput = z.infer<typeof continuityOutputSchema>;

/** Marker the prompt opens with (tests and traces tell the two text calls apart by it). */
export const CONTINUITY_PROMPT_TITLE = 'SCENE CONTINUITY PLAN';

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------

export type ContinuityPromptInput = {
  pilot?: boolean;
  pages: ReadonlyArray<Pick<ManuscriptPageData, 'pageNumber' | 'text' | 'scene'>>;
  cover: Scene;
  backCover: Scene;
  cast: Cast;
  title: string | null;
  synopsis: string | null;
};

function castSummary(cast: Cast): string {
  return cast.members
    .map((m) => {
      const about = [m.role === 'hero' ? 'the main character' : m.characterType, m.age, m.description, m.likeness.appearance ? `looks: ${m.likeness.appearance}` : null]
        .filter(Boolean)
        .join('; ');
      return `- ${m.castId}: ${m.displayName}${about ? ` (${about})` : ''}`;
    })
    .join('\n');
}

function sceneSummary(scene: Scene, cast: Cast): string {
  const who = scene.presentCast.map((id) => cast.byId.get(id)?.displayName ?? id).join(', ') || 'nobody';
  return [
    `  place: [${scene.locationKey || 'none'}] ${scene.location || '(not described)'}`,
    `  mood: ${scene.mood || '(none)'} | tag: ${scene.tag || '(none)'}`,
    `  present: ${who}`,
  ].join('\n');
}

export function buildContinuityPrompt(input: ContinuityPromptInput): string {
  const pages = input.pages
    .map((p) => `PAGE ${p.pageNumber}\n  text: ${p.text.replace(/\s+/g, ' ').trim()}\n${sceneSummary(p.scene, input.cast)}`)
    .join('\n\n');
  return `${CONTINUITY_PROMPT_TITLE}

You are the art director and continuity supervisor for an illustrated children's picture book. Each page's picture is painted separately by an artist who sees ONLY that page's notes. The story is finished: read all of it first, then write the notes that make every picture belong to the same book. Most important: a place that appears on more than one page must be described identically, in enough detail that separately painted pictures of it come out recognisably the same. Then: time passing in the right order, season and weather that fit the story, and an emotional feel for the pictures that follows the story's arc.
${input.title ? `\nTITLE: ${input.title}` : ''}${input.synopsis ? `\nSYNOPSIS: ${input.synopsis}` : ''}

CHARACTERS (id: name):
${castSummary(input.cast) || 'none'}

THE BOOK AS PAGINATED (each page's text, and the scene notes the paginator wrote):

${pages}

FRONT COVER (draft notes)
${sceneSummary(input.cover, input.cast)}

BACK COVER (draft notes)
${sceneSummary(input.backCover, input.cast)}

DECIDE, READING THE WHOLE STORY:
1. setting.season: take it from the story where the text says or implies it (snow, a summer holiday, Halloween, conkers); otherwise choose the season that best suits the story's mood. One season for the book, with what shows it (blossom, golden leaves, snow), unless the story clearly moves through seasons. Weather likewise comes from the story first, then from its mood. setting.timeline: how time passes across the pages, e.g. "one day, morning on page 1 to bedtime on page 12".
2. setting.tone: the overall emotional feel of the pictures in a few words (e.g. "warm, cosy and gently funny", "an exciting quest with a moment of real danger"). setting.feelingArc: how that feeling changes through the book, if it does, e.g. "playful (pages 1-4), tense and shadowy in the cave (5-8), triumphant and golden (9-12)". Keep it right for young children: scary means thrilling, never horrifying.
3. locations: every distinct place the pictures show. Where the paginator gave one place two keys (e.g. "garden" and "back-garden"), keep ONE key; where two pages are the same place under different names, give them ONE key. For each place write ONE canonical visual description, 60 to 100 words, detailed enough that two artists who never met would paint the same place. Give every position from ONE stated reference view and say which (e.g. "Seen from the doorway: ..."), so an artist drawing it from another side can work out where everything is. Include its shape and size, what the ground, walls or sky are made of, the main colours and materials, and three to five fixed landmarks with their positions (e.g. "a crooked blue gate on the left, an old apple tree in the middle with a rope swing, a green shed at the far end"). Keep everything the paginator and the story text already say; add detail, never contradict the text. Describe the place itself, without people, time of day, weather or mood.
4. pages: one entry for EVERY page, 1 to ${input.pages.length}:
   * locationKey: one of your location keys
   * timeOfDay: concrete and consistent with the timeline and the text (if the text says night, it is night; time only moves forward unless the story says otherwise)
   * season: the book's season as it looks in this picture
   * weather: the same as the page before unless the text changes it
   * lighting: where the light comes from and its colour, matching time of day, weather and feeling (indoors: lamps, windows). At night the picture is DARK: deep blue-black shadows, lit only where a light source reaches (a lantern, a torch, a window, the moon); moonlight is dim, cool and blue-silver, never as bright as day
   * viewpoint: where we look from, how close, and at what height, chosen for what matters on this page, e.g. "wide, from the doorway at eye level", "close on the overturned tub, low down", "looking up into the rafters from below", "from behind the grain sacks towards the door". Pages at the same place must NOT repeat the viewpoint of the page before: move around the place and between wide, medium and close. The place's landmarks stay where they are; a new viewpoint shows them from another side
   * feeling: the emotional feel of this picture, following setting.feelingArc and this page's text (e.g. "hushed and suspenseful", "bursting with joy")
   * notes: one or two sentences on what this picture must keep from other pages, naming the page, e.g. "Same kitchen as page 3: the red kettle on the stove, the window over the sink" or "The kite stuck in the apple tree on page 5 is still there". Empty if nothing carries over.
   * sceneTag: exactly one of ${SCENE_TAGS.join(', ')}
5. wardrobe: what each character wears, so they are drawn in the same clothes on every page. For EVERY character who appears in any picture, one entry with fromPage = the first page they appear on and an outfit chosen for the WHOLE story: what they do in it (riding, swimming, climbing), its place, season and weather, and who they are. Write concrete garments, colours and footwear, e.g. "a red hooded raincoat over blue dungarees, yellow wellies". Clothes and accessories only: never hair, face, skin or body. Add another entry for a character ONLY at a page whose story text says their clothes change (they put on pyjamas, a costume, a coat, a crown); they keep it until their next entry. A new place, a new day or a new picture is NOT a reason to change clothes. Use the character ids above.
6. cover and backCover: the same fields (no pageNumber). Use a story location's key where the cover is set there; the covers may choose the most appealing time of day the story has.

RULES:
- Never change what happens or who is present; ${input.pilot ? "report missing participants separately and decide" : "you decide only"} place, time, season, weather, light, feeling and clothes.
- No people, names or actions in location descriptions.
- Write plain visual English an illustrator can follow; no camera jargon beyond "from the left", "in the background".

Return a JSON object with exactly this structure:
{
  ${input.pilot ? '"supportingFigures": [],\n  ' : ''}"setting": { "season": "early autumn: golden leaves, a few on the ground", "timeline": "one Saturday, from breakfast (page 1) to bedtime (page 12)", "tone": "warm, cosy and gently funny", "feelingArc": "playful (1-5), worried when the kite is lost (6-8), proud and golden (9-12)" },
  "locations": [
    { "key": "garden", "description": "a long, narrow back garden behind a red-brick terraced house. Seen from the house: a crooked blue wooden gate in the left-hand fence, an old gnarled apple tree in the middle with a rope swing on its lowest branch, a small wooden shed with a green door and a tin roof at the far end, a winding grey stone path between beds of orange marigolds, a low brick wall on the right with ivy along its top" }
  ],
  "pages": [
    { "pageNumber": 1, "locationKey": "garden", "timeOfDay": "early morning", "season": "early autumn", "weather": "clear and still, dew on the grass", "lighting": "low golden sun from the right, long soft shadows", "viewpoint": "wide, from the blue gate at a child's eye level", "feeling": "fresh and full of promise", "notes": "", "sceneTag": "outdoor-day" }
  ],
  "wardrobe": [
    { "castId": "actor-id-1", "fromPage": 1, "outfit": "a yellow knitted jumper over green cord dungarees, red wellies" },
    { "castId": "actor-id-1", "fromPage": 11, "outfit": "blue pyjamas with white stars, fluffy grey slippers" }
  ],
  "cover": { "locationKey": "garden", "timeOfDay": "late afternoon", "season": "early autumn", "weather": "clear", "lighting": "warm golden light", "notes": "the apple tree and blue gate as in the story", "sceneTag": "outdoor-day" },
  "backCover": { "locationKey": "garden", "timeOfDay": "sunset", "season": "early autumn", "weather": "clear", "lighting": "pink and gold sunset glow", "notes": "", "sceneTag": "outdoor-day" }
}`;
}

// ---------------------------------------------------------------------------
// Applying the plan
// ---------------------------------------------------------------------------

export type ContinuityResult = {
  pages: ManuscriptPageData[];
  cover: Scene;
  backCover: Scene;
  setting: NonNullable<Manuscript['setting']>;
};

const NIGHT = /night|moon|star|dark|bedtime|midnight|twilight|dusk|evening/i;

function clean(value: string | undefined, cast: Cast): string {
  return displayText(value?.trim() ?? '', cast).trim();
}

/** The tag the model gave, or the old tag's indoor/outdoor with day/night from the new time of day. */
function tagFor(previous: string, entry: LooseContinuity, timeOfDay: string): string {
  const given = entry.sceneTag?.trim();
  if (given && (SCENE_TAGS as readonly string[]).includes(given)) return given;
  if (!timeOfDay) return previous;
  const indoor = previous.startsWith('indoor');
  const night = NIGHT.test(timeOfDay);
  return `${indoor ? 'indoor' : 'outdoor'}-${night ? 'night' : 'day'}`;
}

function continuityOf(entry: LooseContinuity, cast: Cast, fallback: SceneContinuity | undefined, season: string): SceneContinuity {
  const timeOfDay = clean(entry.timeOfDay, cast) || fallback?.timeOfDay || '';
  return {
    timeOfDay,
    season: clean(entry.season, cast) || fallback?.season || season,
    weather: clean(entry.weather, cast) || fallback?.weather || '',
    lighting: clean(entry.lighting, cast) || fallback?.lighting || '',
    // Never inherited: a viewpoint belongs to one picture.
    viewpoint: clean(entry.viewpoint, cast),
    feeling: clean(entry.feeling, cast) || fallback?.feeling || '',
    notes: clean(entry.notes, cast),
  };
}

function hasAny(c: SceneContinuity): boolean {
  return !!(c.timeOfDay || c.season || c.weather || c.lighting || c.viewpoint || c.feeling || c.notes);
}

function applyTo(
  scene: Scene,
  entry: LooseContinuity | undefined,
  locations: Map<string, string>,
  cast: Cast,
  fallback: SceneContinuity | undefined,
  season: string
): Scene {
  const requested = entry?.locationKey?.trim() ?? '';
  const key = locations.has(requested) ? requested : scene.locationKey;
  const canonical = locations.get(key);
  const continuity = continuityOf(entry ?? {}, cast, fallback, season);
  const next: Scene = {
    ...scene,
    locationKey: key,
    location: canonical ?? scene.location,
    tag: tagFor(scene.tag, entry ?? {}, entry?.timeOfDay?.trim() ?? ''),
  };
  return hasAny(continuity) ? { ...next, continuity } : next;
}

/**
 * What a character wears on a page: their latest outfit from that page or earlier; before their
 * first entry (a plan that started them late), the outfit they are introduced in.
 */
function outfitOn(wardrobe: ReadonlyArray<{ castId: string; fromPage: number; outfit: string }>, castId: string, pageNumber: number): string | undefined {
  const theirs = wardrobe.filter((w) => w.castId === castId);
  return [...theirs].reverse().find((w) => w.fromPage <= pageNumber)?.outfit ?? theirs[0]?.outfit;
}

/**
 * Apply a continuity plan to the paginated pages and covers. Returns null when the plan is
 * unusable (no page entries and no locations), so the caller keeps pagination's scenes.
 */
export function applyContinuity(
  output: ContinuityOutput | null | undefined,
  input: { pages: ManuscriptPageData[]; cover: Scene; backCover: Scene; cast: Cast }
): ContinuityResult | null {
  if (!output) return null;
  const { cast } = input;
  const locations = new Map<string, string>();
  for (const location of output.locations ?? []) {
    const key = location.key?.trim();
    const description = clean(location.description, cast);
    if (key && description && !locations.has(key)) locations.set(key, description);
  }
  const entries = new Map<number, LooseContinuity>();
  for (const entry of output.pages ?? []) if (!entries.has(entry.pageNumber)) entries.set(entry.pageNumber, entry);
  const wardrobe = (output.wardrobe ?? [])
    .map((w) => ({ castId: castFor(cast, w.castId.replace(/\$/g, '').trim())?.castId, fromPage: w.fromPage, outfit: clean(w.outfit, cast) }))
    .filter((w): w is { castId: string; fromPage: number; outfit: string } => !!w.castId && !!w.outfit)
    .sort((a, b) => a.fromPage - b.fromPage);
  if (entries.size === 0 && locations.size === 0 && wardrobe.length === 0) return null;

  const season = clean(output.setting?.season, cast);
  const tone = clean(output.setting?.tone, cast);
  let previous: SceneContinuity | undefined;
  const pages = input.pages.map((page) => {
    const entry = entries.get(page.pageNumber);
    // A page the plan skipped keeps the time, weather and light of the page before it.
    const placed = applyTo(page.scene, entry, locations, cast, previous, season);
    if (placed.continuity) previous = { ...placed.continuity, notes: '' };
    const scene = { ...placed, castActions: placed.castActions.map((c) => withOutfit(c, outfitOn(wardrobe, c.castId, page.pageNumber))) };
    return { ...page, scene };
  });
  // A cover the plan left partly blank borrows the nearest page's time, weather and light, but
  // its feeling is the whole book's tone, not that page's moment (a run gave the midnight cover
  // page 1's "settling dusk mystery").
  const coverFallback = (c: SceneContinuity | undefined) => c && { ...c, notes: '', feeling: tone || c.feeling };
  const first = coverFallback(pages[0]?.scene.continuity);
  const last = coverFallback(pages[pages.length - 1]?.scene.continuity);
  return {
    pages,
    // The cover in the clothes everyone is introduced in; the back cover in the clothes they end in.
    cover: dressScene(applyTo(input.cover, output.cover, locations, cast, first, season), outfitsFrom(pages, 'first')),
    backCover: dressScene(applyTo(input.backCover, output.backCover, locations, cast, last, season), outfitsFrom(pages, 'last')),
    setting: {
      season,
      timeline: clean(output.setting?.timeline, cast),
      tone,
      feelingArc: clean(output.setting?.feelingArc, cast),
      locations: Object.fromEntries(locations),
    },
  };
}
