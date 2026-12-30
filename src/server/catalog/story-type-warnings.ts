/**
 * Things in a story type that the schema accepts but that no longer do what
 * they say, found when it is saved or listed. They are warnings, not errors:
 * the document still saves, so an urgent fix is never blocked by them.
 *
 * The 2026-12-15 catalogue review found the eight oldest story types carrying
 * instructions from an engine that no longer exists ($$id$$ placeholders, a
 * `storyContinuation` output format, `warmupData` inputs) and beat
 * instructions written for three- to five-year-olds in types offered up to 8.
 * An author new to the codebase cannot tell any of that is dead, so the
 * server says so, beside each type in `list_story_types` and after each save.
 */
import type { StoryTypeAuthored } from '@/lib/story-type-schema';

/** The tested story types use this many arc steps or fewer. */
export const STEPS_TESTED = 5;

const NUMBER_WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
};

/** Every age a text writes for ("a five-year-old", "three- to five-year-olds", "7 year old"). */
export function agesWrittenFor(text: string): number[] {
  const ages: number[] = [];
  for (const m of text.matchAll(/\b(\w+)(?:-?\s*(?:to|or|and|-)\s*(\w+))?[- ]years?[- ]olds?\b/gi)) {
    for (const word of [m[1], m[2]]) {
      if (!word) continue;
      const n = /^\d+$/.test(word) ? Number(word) : NUMBER_WORDS[word.toLowerCase()];
      if (n !== undefined) ages.push(n);
    }
  }
  return [...new Set(ages)];
}

/** Every string in the document, for the text checks. */
function stringsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringsIn);
  if (value && typeof value === 'object') return Object.values(value).flatMap(stringsIn);
  return [];
}

type Checked = Pick<StoryTypeAuthored, 'ageFrom' | 'ageTo' | 'arcTemplate' | 'promptConfig'>;

/**
 * Text that asks the storyteller to name or bring in the story type's own
 * characters ("a name from the story's list", "introduce their dance coach").
 * Pictures draw only the cast, and a character the storyteller makes up gets a
 * look from one sentence; a declared one (`characters`) is cast before the
 * first beat with its look word for word. On 2026-12-30 dance-debut named its
 * coach and bandmates this way and their pictures came out without them.
 */
const OWN_CHARACTER_PATTERNS = [
  /\bnames?\b[^.\n]{0,60}\bstory's (?:own )?list\b/i,
  /\bintroduce\b[^.\n]{0,50}\b(?:coach|guide|mentor|helper|friend|bandmates?|teammates?|sidekick|companion|partner)s?\b/i,
];

function ownCharacterAsk(text: string): string | null {
  for (const pattern of OWN_CHARACTER_PATTERNS) {
    const m = pattern.exec(text);
    if (m) return m[0];
  }
  return null;
}

export function storyTypeWarnings(doc: Checked): string[] {
  const text = stringsIn({ promptConfig: doc.promptConfig, arc: doc.arcTemplate.steps }).join('\n');
  const warnings: string[] = [];
  if (/\$\$[A-Za-z_]+\$\$/.test(text)) {
    warnings.push('Uses $$…$$ placeholders. The engine names characters with its own tokens and does not fill these in; describe characters in words instead.');
  }
  if (/storyContinuation|"?options"?\s*:\s*\[|output format|respond (?:only )?with (?:a )?json/i.test(text)) {
    warnings.push('Describes an output format. The engine sets the format itself (see preview_story_type_prompt); a second one in the instructions contradicts it.');
  }
  if (/warmupData|warmup data/i.test(text)) {
    warnings.push('Refers to warmupData, which the engine no longer sends. The child profile, family and story so far are added to every prompt.');
  }
  const outside = agesWrittenFor(text).filter((age) => (doc.ageFrom !== null && age < doc.ageFrom) || (doc.ageTo !== null && age > doc.ageTo));
  const band = `${doc.ageFrom ?? 'any'}–${doc.ageTo ?? 'any'}`;
  if (outside.length) warnings.push(`Writes for age ${outside.join(', ')}, outside its age band (${band}). The engine already sets the reading level from each child's own age.`);
  if (doc.ageFrom === null) warnings.push('No lower age bound (ageFrom): it is offered to the youngest children too.');
  if (doc.ageTo === null) warnings.push('No upper age bound (ageTo): it is offered to the oldest children too.');
  const ask = ownCharacterAsk(text);
  if (ask) {
    warnings.push(
      `Asks the storyteller to name or bring in characters of its own ("${ask}"). Declare them in characters (role, type, look) and refer to them by role, so each is cast with the same look from the first beat and drawn in every picture.`
    );
  }
  if (doc.arcTemplate.steps.length > STEPS_TESTED) {
    warnings.push(`${doc.arcTemplate.steps.length} arc steps; the tested story types use 4 or 5, and longer arcs lose the child's interest.`);
  }
  return warnings;
}
