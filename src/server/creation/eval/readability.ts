/**
 * Deterministic text measures for the creation evaluation. They anchor the
 * judge's age-fit score to numbers that do not depend on a model's opinion.
 *
 * Flesch–Kincaid grade uses a heuristic English syllable count; expect ±1
 * grade of noise on short texts. The target bands are this product's
 * heuristic, not a standard: for ages up to 6 they assume the story is read
 * aloud to the child, which tolerates a slightly higher grade than
 * independent reading.
 */

export type Readability = {
  words: number;
  sentences: number;
  paragraphs: number;
  wordsPerSentence: number;
  syllablesPerWord: number;
  /** Share of words with three or more syllables. */
  longWordShare: number;
  fleschKincaidGrade: number;
  fleschReadingEase: number;
  /** US grade band this product aims at for the child's age (heuristic). */
  targetGrade: { min: number; max: number } | null;
  gradeFit: 'below' | 'within' | 'above' | null;
};

export function countSyllables(word: string): number {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function targetGradeFor(age: number | null): { min: number; max: number } | null {
  if (age === null) return null;
  // Flesch–Kincaid goes below zero for the simplest texts, which suit the youngest listeners.
  if (age <= 4) return { min: -5, max: 1.5 };
  if (age <= 6) return { min: -1, max: 2.5 };
  if (age <= 8) return { min: 1.5, max: 4 };
  if (age <= 10) return { min: 3, max: 5.5 };
  if (age <= 12) return { min: 4.5, max: 7 };
  return { min: 6, max: 9 };
}

const round = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places;

export function readability(text: string, age: number | null): Readability {
  const clean = text.replace(/\[\[cast:[^\]]+\]\]/g, 'Name').trim();
  const paragraphs = clean ? clean.split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
  const words = clean.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
  const sentences = Math.max(1, (clean.match(/[.!?]+(?=\s|$|["'”’)])/g) ?? []).length);
  const syllables = words.map(countSyllables);
  const totalSyllables = syllables.reduce((a, b) => a + b, 0);
  const n = Math.max(1, words.length);
  const wps = words.length / sentences;
  const spw = totalSyllables / n;
  const grade = 0.39 * wps + 11.8 * spw - 15.59;
  const ease = 206.835 - 1.015 * wps - 84.6 * spw;
  const target = targetGradeFor(age);
  return {
    words: words.length,
    sentences,
    paragraphs,
    wordsPerSentence: round(wps),
    syllablesPerWord: round(spw),
    longWordShare: round(syllables.filter((s) => s >= 3).length / n, 3),
    fleschKincaidGrade: round(grade, 1),
    fleschReadingEase: round(ease, 1),
    targetGrade: target,
    gradeFit: target ? (grade < target.min ? 'below' : grade > target.max ? 'above' : 'within') : null,
  };
}
