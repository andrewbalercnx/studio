/**
 * Creation evaluation: synthetic children play the creation modes through the
 * real engines, nothing stored, and a judge scores the result. Used by the
 * /api/internal/creation-eval routes. See docs/SYSTEM_DESIGN.md §13.
 */
import type { z } from 'zod';
import { BadRequestError } from '../../errors';

export * from './session';
export * from './judge';
export * from './personas';
export { readability, targetGradeFor, type Readability } from './readability';
export { EVAL_STORY_TYPES } from './story-types';
export { defaultEvalDeps, directAIHarness } from './deps';
export { assertEvalCaller } from './auth';

/** Parse a JSON body after the caller is authenticated (so validation never runs for strangers). */
export async function parseEvalBody<S extends z.ZodTypeAny>(request: Request, schema: S): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new BadRequestError('Body must be JSON', { code: 'INVALID_JSON' });
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new BadRequestError('Invalid body', { code: 'INVALID_BODY', details: parsed.error.issues });
  return parsed.data;
}
