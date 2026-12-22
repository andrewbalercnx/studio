import { describe, expect, it } from 'vitest';
import { wordAt, wordStarts } from './use-turn-voice';

describe('word highlighting for a clip with no timings', () => {
  const text = 'What is waiting there?';

  it('finds where each word starts', () => {
    expect(wordStarts(text)).toEqual([0, 5, 8, 16]);
    expect(wordStarts('  two  words ')).toEqual([2, 7]);
    expect(wordStarts('')).toEqual([]);
  });

  it('follows the clip through the text by length', () => {
    expect(wordAt(text, 0)).toBe(0);
    expect(wordAt(text, 0.3)).toBe(1);
    expect(wordAt(text, 0.5)).toBe(2);
    expect(wordAt(text, 1)).toBe(3);
    expect(wordAt(text, 2)).toBe(3);
    expect(wordAt('', 0.5)).toBe(-1);
  });
});
