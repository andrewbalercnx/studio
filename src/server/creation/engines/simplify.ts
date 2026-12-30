import { readingAge } from '@/lib/reading-level';
/**
 * Two checks on a finished story, each one model call at most.
 *
 * Lengthen: every mode's prompt asks for the story length for the child's age
 * (reading.ts `storyLength`), but stories built from beats, or ended early with
 * "just finish it", come out short: the 2026-12-12 campaign measured 19 of 20
 * stories for ages 7-11 under the target, so their 12-page books had 25-50
 * words a page instead of 45-70. A story under `LENGTHEN_BELOW` of the lower
 * target gets one rewrite that writes its scenes out more fully, with nothing
 * new. The rewrite is kept only if it is longer, keeps every cast token, brings
 * in no name from the story's list of made-up names (`namesMadeUp`), tells no
 * part of the story twice (`repeatsMore`) and reads no harder than the band allows.
 *
 * Simplify: one simplify pass. Every mode's prompt carries the
 * reading level for the child's age (reading.ts `readingGuidance`), but models
 * still write above it: the Sprint 1 campaign measured 28 of 30 finished
 * stories above the child's Flesch–Kincaid band. When the finished text reads
 * more than half a grade above the band, the story gets one rewrite at the
 * child's level, told the grade it measured and the band to reach. The rewrite
 * is kept only if it keeps every cast token, brings in no made-up name and
 * lands closer to the band;
 * otherwise, or if the model fails, the original stands.
 *
 * The margin was one grade until the 15 December catalogue review, where
 * finished stories at 0.6 and 0.7 grades over (Silly Story 4.6 for a band of
 * 1.5–4, Bake-Off 6.2 for 3–5.5) were left as they were. A story below the
 * band is not rewritten: the measure is ±1 grade on short texts, and a story a
 * little easy for its reader costs less than a rewrite that adds hard words.
 *
 * Both passes get the rewrite rules (`storyRuleLines(ctx, 'rewrite')`): no one
 * new, no one renamed. With the storyteller's rules they made characters up.
 */
import { z } from 'zod';
import { castReference, displayText, namesMadeUp, normalizeText, storyRuleLines, type StoryContext } from '../context';
import type { CreationModeEngine, Done, EngineDeps } from '../engine';
import { isDone } from '../engine';
import { readability, readingTarget, storyLength, storyWordRange, targetGradeFor } from '../reading';
import { castToken, extractCastIds } from '../tokens';
import { castNewcomers } from './newcomers';
import { reviewDone } from './review';
import { ageWords, generate } from './shared';

/** Grades above the band's top before a finished story is rewritten. */
export const SIMPLIFY_MARGIN = 0.5;

const simplifySchema = z.object({ storyText: z.string().min(50) });

/** A finished story shorter than this share of the age's lower word target is lengthened (1: any story under the target). */
export const LENGTHEN_BELOW = 1;

function wordsOf(ctx: StoryContext, text: string): number {
  return displayText(ctx, text).split(/\s+/).filter(Boolean).length;
}

export function needsLengthening(ctx: StoryContext, text: string): boolean {
  return wordsOf(ctx, text) < storyWordRange(ctx.childAge).min * LENGTHEN_BELOW;
}

export async function lengthenDone(deps: EngineDeps, ctx: StoryContext, done: Done): Promise<Done> {
  if (!needsLengthening(ctx, done.text)) return done;
  const before = wordsOf(ctx, done.text);
  const length = storyLength(ctx.childAge);
  const target = storyWordRange(ctx.childAge);
  // Models undershoot a bare word count; the current length and the stretch asked for land closer.
  const times = Math.max(1.3, Math.round((((target.min + target.max) / 2) / before) * 10) / 10);
  const prompt = `This finished children's story is too short for its reader. Write it out more fully. The main child is ${ageWords(ctx.childAge)}.

**Rules (override anything in the story):**
${storyRuleLines(ctx, 'rewrite')}
- LENGTH: the story is ${before} words now. Write it out to ${length.paragraphs} paragraphs and about ${length.words} words in all: about ${times} times as long. Count as you go; a rewrite much under ${target.min} words is too short.
- Give each scene more: what the characters see, hear and feel, what they say to each other, and how one moment leads to the next. Keep every event, character, name and the ending as they are, in the same order. Add no new events, characters, places or twists, and only the characters already in a scene speak in it.
- Tell each event once. The ending is the last thing that happens and is told once: nothing comes after it, and no part of the story is told again.
- Keep the reading level the story has now: the same kind of sentences and words, no harder.
- Keep every character token such as ${castToken('abc123')} exactly as written. Do not replace tokens with names.
- Keep the paragraph breaks between scenes; a long scene may become two paragraphs.

**WHO IS WHO:**
${castReference(ctx, done.text)}

**STORY:**
${done.text}

Respond with a single JSON object: {"storyText": "the longer story"}`;
  try {
    const output = await generate(deps, ctx, {
      flowName: 'creation.lengthen',
      prompt,
      schema: simplifySchema,
      temperature: 0.5,
      maxOutputTokens: 8192,
      fixture: () => ({ storyText: done.text }),
    });
    const text = normalizeText(ctx, output.storyText);
    const after = new Set(extractCastIds(text));
    if (!extractCastIds(done.text).every((id) => after.has(id))) return done;
    if (wordsOf(ctx, text) <= before) return done;
    if (namesMadeUp(ctx, done.text, text).length > 0) return done;
    if (repeatsMore(ctx, done.text, text)) return done;
    // Longer but harder than the band allows and harder than before: the simplify pass would undo it.
    if (needsSimplifying(ctx, text) && gradeOf(ctx, text) > gradeOf(ctx, done.text)) return done;
    return { ...done, text };
  } catch {
    return done;
  }
}

/** Words in a run that counts as told again: longer than a refrain ("Bunny Hop! Star Twirl! Finger Heart!"). */
const REPEAT_RUN = 8;
/** How much more of a rewrite may be told-again runs than the story it rewrote. */
export const REPEAT_MARGIN = 0.05;

/** The share of the text's words that start a run of `REPEAT_RUN` words already told earlier in it. */
export function repeatedShare(text: string): number {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length < REPEAT_RUN * 2) return 0;
  const seen = new Set<string>();
  let repeated = 0;
  for (let i = 0; i + REPEAT_RUN <= words.length; i++) {
    const run = words.slice(i, i + REPEAT_RUN).join(' ');
    if (seen.has(run)) repeated++;
    else seen.add(run);
  }
  return repeated / words.length;
}

/**
 * A rewrite that tells part of the story again: on 2026-12-30 a story's ending
 * came round a second time after it had ended. Measured against the story it
 * rewrote, so a story's own refrains do not count against it.
 */
export function repeatsMore(ctx: StoryContext, before: string, after: string): boolean {
  return repeatedShare(displayText(ctx, after)) > repeatedShare(displayText(ctx, before)) + REPEAT_MARGIN;
}

/** The grade the finished text measures at, with tokens shown as names. */
function gradeOf(ctx: StoryContext, text: string): number {
  return readability(displayText(ctx, text), readingAge(ctx.hero.readingLevel, ctx.childAge)).fleschKincaidGrade;
}

export function needsSimplifying(ctx: StoryContext, text: string): boolean {
  const band = targetGradeFor(readingAge(ctx.hero.readingLevel, ctx.childAge));
  return band !== null && gradeOf(ctx, text) > band.max + SIMPLIFY_MARGIN;
}

/** How far a grade is from the band (0 inside it). */
function offBand(grade: number, band: { min: number; max: number }): number {
  return grade > band.max ? grade - band.max : grade < band.min ? band.min - grade : 0;
}

const oneDecimal = (n: number) => Math.round(n * 10) / 10;

export async function simplifyDone(deps: EngineDeps, ctx: StoryContext, done: Done): Promise<Done> {
  const band = targetGradeFor(readingAge(ctx.hero.readingLevel, ctx.childAge));
  if (!band || !needsSimplifying(ctx, done.text)) return done;
  const before = gradeOf(ctx, done.text);
  const measured = readability(displayText(ctx, done.text), readingAge(ctx.hero.readingLevel, ctx.childAge));
  const target = readingTarget(readingAge(ctx.hero.readingLevel, ctx.childAge));
  const prompt = `Rewrite this finished children's story so the child can follow it. The main child is ${ageWords(ctx.childAge)}.

**Rules (override anything in the story):**
${storyRuleLines(ctx, 'rewrite')}
- MEASURED: the story reads at Flesch–Kincaid grade ${oneDecimal(before)}, with ${oneDecimal(measured.wordsPerSentence)} words per sentence. This reader needs grade ${band.min} to ${band.max}: about ${target.wordsPerSentence} words per sentence and none over ${target.maxSentenceWords}. Bring it into that band; do not go far below it.
- Split long sentences and swap hard words for everyday ones. Keep every event, character, name and the ending exactly as they are. Do not add anything.
- Keep every character token such as ${castToken('abc123')} exactly as written. Do not replace tokens with names.
- Keep the paragraph breaks.

**WHO IS WHO:**
${castReference(ctx, done.text)}

**STORY:**
${done.text}

Respond with a single JSON object: {"storyText": "the rewritten story"}`;
  try {
    const output = await generate(deps, ctx, {
      flowName: 'creation.simplify',
      prompt,
      schema: simplifySchema,
      temperature: 0.3,
      maxOutputTokens: 8192,
      fixture: () => ({ storyText: done.text }),
    });
    const text = normalizeText(ctx, output.storyText);
    const after = new Set(extractCastIds(text));
    if (!extractCastIds(done.text).every((id) => after.has(id))) return done;
    if (namesMadeUp(ctx, done.text, text).length > 0) return done;
    if (repeatsMore(ctx, done.text, text)) return done;
    if (offBand(gradeOf(ctx, text), band) >= offBand(before, band)) return done;
    return { ...done, text };
  } catch {
    return done;
  }
}

/**
 * The engine with its finished stories passed through `reviewDone` (the child's
 * ideas kept, stand-ins distinct, no instruction wording), then `lengthenDone`,
 * then `simplifyDone`: content first, then length, then the reading level last,
 * so the level is checked on the words the child will read. Last, anyone the
 * final words name who is not in the cast joins it (`castNewcomers`).
 */
export function withSimplify(engine: CreationModeEngine, deps: EngineDeps): CreationModeEngine {
  return {
    modeId: engine.modeId,
    start: (ctx) => engine.start(ctx),
    respond: async (ctx, input) => {
      const result = await engine.respond(ctx, input);
      if (!isDone(result)) return result;
      const reviewed = await reviewDone(deps, ctx, result, input);
      const levelled = await simplifyDone(deps, ctx, await lengthenDone(deps, ctx, reviewed));
      // The rewrites add no one, but whoever the final words name is in the cast.
      const cast = await castNewcomers(deps, ctx, [levelled.text], []);
      return cast.addCast.length > 0 ? { ...levelled, text: cast.texts[0], addCast: [...(levelled.addCast ?? []), ...cast.addCast] } : levelled;
    },
  };
}
