/**
 * One simplify pass for a finished story. Every mode's prompt carries the
 * reading level for the child's age (reading.ts `readingGuidance`), but models
 * still write above it: the Sprint 1 campaign measured 28 of 30 finished
 * stories above the child's Flesch–Kincaid band. When the finished text reads
 * more than one grade above the band, the story gets one rewrite at the
 * child's level. The rewrite is kept only if it keeps every cast token and
 * measures easier; otherwise, or if the model fails, the original stands.
 */
import { z } from 'zod';
import { displayText, normalizeText, storyRules, type StoryContext } from '../context';
import type { CreationModeEngine, Done, EngineDeps } from '../engine';
import { isDone } from '../engine';
import { readability, targetGradeFor } from '../reading';
import { castToken, extractCastIds } from '../tokens';
import { ageWords, generate } from './shared';

/** Grades above the band's top before a finished story is rewritten. */
export const SIMPLIFY_MARGIN = 1;

const simplifySchema = z.object({ storyText: z.string().min(50) });

/** The grade the finished text measures at, with tokens shown as names. */
function gradeOf(ctx: StoryContext, text: string): number {
  return readability(displayText(ctx, text), ctx.childAge).fleschKincaidGrade;
}

export function needsSimplifying(ctx: StoryContext, text: string): boolean {
  const band = targetGradeFor(ctx.childAge);
  return band !== null && gradeOf(ctx, text) > band.max + SIMPLIFY_MARGIN;
}

export async function simplifyDone(deps: EngineDeps, ctx: StoryContext, done: Done): Promise<Done> {
  if (!needsSimplifying(ctx, done.text)) return done;
  const before = gradeOf(ctx, done.text);
  const prompt = `Rewrite this finished children's story so the child can follow it. The main child is ${ageWords(ctx.childAge)}.

**Rules (override anything in the story):**
${storyRules(ctx).split('\n').slice(1).join('\n')}
- Split long sentences and swap hard words for everyday ones. Keep every event, character, name and the ending exactly as they are. Do not add anything.
- Keep every character token such as ${castToken('abc123')} exactly as written. Do not replace tokens with names.
- Keep the paragraph breaks.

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
    if (gradeOf(ctx, text) >= before) return done;
    return { ...done, text };
  } catch {
    return done;
  }
}

/** The engine with its finished stories passed through `simplifyDone`. */
export function withSimplify(engine: CreationModeEngine, deps: EngineDeps): CreationModeEngine {
  return {
    modeId: engine.modeId,
    start: (ctx) => engine.start(ctx),
    respond: async (ctx, input) => {
      const result = await engine.respond(ctx, input);
      return isDone(result) ? simplifyDone(deps, ctx, result) : result;
    },
  };
}
