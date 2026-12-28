import { expect, it } from 'vitest';
import { levels, readingAge } from './reading-level';
import { editableChildSchema } from '@/server/data/schemas/people';
import { readingTarget } from '@/server/creation/reading';

it('keeps automatic and legacy profiles on their age-based target', () => {
  for (const level of [null, undefined, 'unknown']) {
    expect(readingAge(level, 7)).toBe(7);
    expect(readingAge(level, null)).toBeNull();
  }
});

it('allows only known targets and a reset in profile updates', () => {
  const patch = editableChildSchema.partial();
  for (const readingLevel of [...levels, null]) {
    expect(patch.parse({ readingLevel })).toEqual({ readingLevel });
  }
  expect(patch.safeParse({ readingLevel: 'unknown' }).success).toBe(false);
});

it('increases sentence targets across all five options independently of birthday', () => {
  for (const age of [null, 3, 10]) {
    expect(levels.map(level => readingTarget(readingAge(level, age)).wordsPerSentence)).toEqual([6, 8, 10, 12, 14]);
  }
});
