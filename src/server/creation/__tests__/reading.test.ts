import { describe, expect, it } from 'vitest';
import { readability, readingGuidance, readingTarget, targetGradeFor } from '../reading';

describe('reading level by age', () => {
  it('targets aim inside the grade band they come from', () => {
    for (const age of [3, 5, 7, 9, 11, 13]) {
      const band = targetGradeFor(age)!;
      const t = readingTarget(age);
      // A sentence of the target length in two-syllable-or-less words lands at or under the band top.
      const sentence = `${Array.from({ length: t.wordsPerSentence - 1 }, () => 'cat').join(' ')} ran.`;
      expect(readability(sentence, age).fleschKincaidGrade).toBeLessThanOrEqual(band.max);
    }
  });

  it('the guidance names the reader, the sentence length and the hard limit', () => {
    expect(readingGuidance(5)).toContain('read aloud to a 5-year-old. About 8 words per sentence on average, and no sentence over 12 words');
    expect(readingGuidance(10)).toContain('read by a 10-year-old. About 12 words per sentence');
    expect(readingGuidance(null)).toContain('a young child');
    expect(readingGuidance(8)).toContain('read by an 8-year-old');
    expect(readingGuidance(11)).toContain('read by an 11-year-old');
    expect(readingGuidance(10)).toContain('questions and choices as well');
  });
});
