/**
 * Names for the characters a storyteller makes up.
 *
 * Left to itself the story model reaches for the same few names: the
 * 2026-12-15 catalogue review found a new character called "Barnaby" in 7 of
 * 16 tests (a crab, a puppy, an owl, a pelican, an otter, a guard and a
 * juggler), and the names in a prompt's examples turn up in stories too
 * ("Pip" from the guided mode's example, 2026-12-09). So each story gets its
 * own short list, drawn from this pool by the story id: stable across the
 * turns of one story, different from one story to the next. The story rules
 * (./context.ts `storyRules`) give the list to every mode, and the prompts'
 * field descriptions point at it rather than giving example names.
 */
import { createHash } from 'node:crypto';

/**
 * Short, easy to read aloud, from many places, and none a common franchise name.
 * Rumi and Mira (the singers of the film KPop Demon Hunters) were taken out
 * after a pop-group story named its bandmates after them (2026-12-18).
 */
export const CHARACTER_NAMES: readonly string[] = [
  'Abebe', 'Ada', 'Agnes', 'Aiko', 'Alba', 'Alfie', 'Amara', 'Anouk', 'Arlo', 'Asha',
  'Astrid', 'Ayo', 'Bea', 'Benji', 'Bertie', 'Bilal', 'Bodhi', 'Bruno', 'Calla', 'Cosmo',
  'Dara', 'Dot', 'Duffy', 'Edie', 'Elio', 'Enzo', 'Esme', 'Ezra', 'Fen', 'Fern',
  'Fifi', 'Flick', 'Freya', 'Gus', 'Hana', 'Hettie', 'Hugo', 'Ida', 'Ines', 'Ivo',
  'Jabari', 'Juno', 'Kai', 'Kamal', 'Kiko', 'Kofi', 'Lark', 'Lena', 'Lio', 'Lola',
  'Lumi', 'Mabel', 'Mako', 'Malik', 'Marta', 'Milo', 'Mina', 'Mae', 'Mo', 'Nadia',
  'Nell', 'Niko', 'Nita', 'Noor', 'Obi', 'Odo', 'Olu', 'Otto', 'Paz', 'Percy',
  'Pia', 'Quill', 'Rafi', 'Remy', 'Rosa', 'Rhea', 'Sami', 'Sasha', 'Sela', 'Sol',
  'Suki', 'Taj', 'Tavi', 'Teo', 'Tilly', 'Timo', 'Tova', 'Ugo', 'Uma', 'Vida',
  'Wren', 'Yara', 'Yusuf', 'Zane', 'Zara', 'Zeb', 'Zuri', 'Basil', 'Clem', 'Dex',
  'Effie', 'Fitz', 'Gilly', 'Hollis', 'Iggy', 'Jinx', 'Kip', 'Lottie', 'Mungo', 'Nabil',
  'Ozzie', 'Plum', 'Rory', 'Sunny', 'Tufty', 'Vinnie', 'Waldo', 'Yuki', 'Ziggy', 'Bao',
];

/** How many names each story is offered: more than a story introduces, few enough to read. */
export const NAMES_PER_STORY = 8;

function rank(seed: string, name: string): string {
  return createHash('sha256').update(`${seed}|${name}`).digest('hex');
}

/**
 * The names a story's new characters take, chosen by the story id, leaving out
 * any name the family already uses so a made-up character never shares one.
 */
export function storyNames(storyId: string, familyNames: string[]): string[] {
  const taken = new Set(familyNames.map((n) => n.trim().toLowerCase()));
  return CHARACTER_NAMES.filter((name) => !taken.has(name.toLowerCase()))
    .map((name) => ({ name, key: rank(storyId, name) }))
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(0, NAMES_PER_STORY)
    .map((n) => n.name);
}
