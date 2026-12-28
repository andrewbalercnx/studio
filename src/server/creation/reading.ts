import { readingAge, type Level } from '@/lib/reading-level';
/**
 * Reading level by age: the guidance every story prompt carries, and the
 * deterministic measures that check it (used by the simplify pass in
 * ./engines/index.ts and by the creation evaluation, where they anchor the
 * judge's age-fit score to numbers that do not depend on a model's opinion).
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

/**
 * Sentence-length and word targets for one age, worked back from the grade
 * band above (Flesch–Kincaid grade ≈ 0.39 × words per sentence + 11.8 ×
 * syllables per word − 15.6). They aim at the middle of the band, because
 * models write longer than they are asked to.
 */
export function readingTarget(age: number | null): { wordsPerSentence: number; maxSentenceWords: number; words: string; audience: string } {
  if (age === null || age <= 4) {
    return { wordsPerSentence: 6, maxSentenceWords: 10, words: 'almost all short, everyday words of one syllable; repeat key phrases', audience: 'read aloud to' };
  }
  if (age <= 6) {
    return { wordsPerSentence: 8, maxSentenceWords: 12, words: 'mostly one-syllable everyday words; at most one new word on a page, explained by what happens', audience: 'read aloud to' };
  }
  if (age <= 8) return { wordsPerSentence: 10, maxSentenceWords: 16, words: 'mostly one- and two-syllable words', audience: 'read by' };
  if (age <= 10) return { wordsPerSentence: 12, maxSentenceWords: 20, words: 'plain words, with a longer one only where it earns its place', audience: 'read by' };
  if (age <= 12) return { wordsPerSentence: 14, maxSentenceWords: 24, words: 'varied words, but not adult or literary ones', audience: 'read by' };
  return { wordsPerSentence: 16, maxSentenceWords: 28, words: 'varied words, but not adult or literary ones', audience: 'read by' };
}

/** The reading-level instruction every story prompt carries. */
export function readingGuidance(age: number | null, level?: Level | null): string {
  const t = readingTarget(readingAge(level, age));
  // "an 8-year-old", "an 11-year-old", "an 18-year-old": the number is said starting with a vowel.
  const article = age !== null && (age === 8 || age === 11 || age === 18 || String(age).startsWith('8')) ? 'an' : 'a';
  const who = age === null ? 'a young child' : age === 0 ? 'a baby' : `${article} ${age}-year-old`;
  return `READING LEVEL: write to be ${level ? 'suit the reading ability selected by the parent' : `${t.audience} ${who}`}. About ${t.wordsPerSentence} words per sentence on average, and no sentence over ${t.maxSentenceWords} words; ${t.words}. Do not stack adjectives ("an ancient, jewel-encrusted chest" → "an old chest covered in jewels"). This applies to questions and choices as well as the story.`;
}

/**
 * How long a finished story is for the child's age. Older children read more,
 * not only longer sentences: a 10-year-old's book with a young child's length
 * leaves a few words on each page. `beatSentences` is one adventure beat.
 */
export function storyLength(age: number | null): { paragraphs: string; words: string; beatSentences: string } {
  if (age === null || age <= 4) return { paragraphs: '5-6', words: '200-300', beatSentences: '2-3' };
  if (age <= 6) return { paragraphs: '5-7', words: '300-400', beatSentences: '3-4' };
  if (age <= 8) return { paragraphs: '6-8', words: '450-600', beatSentences: '4-5' };
  if (age <= 10) return { paragraphs: '8-10', words: '700-900', beatSentences: '5-6' };
  if (age <= 12) return { paragraphs: '9-12', words: '900-1200', beatSentences: '5-7' };
  return { paragraphs: '10-12', words: '1000-1400', beatSentences: '6-8' };
}

/** The story length for this age in words, as numbers (`storyLength().words`). */
export function storyWordRange(age: number | null): { min: number; max: number } {
  const [min, max] = storyLength(age).words.split('-').map(Number);
  return { min, max };
}

/** The length instruction for a prompt that writes a whole story (overrides any paragraph count in the template). */
export function storyLengthGuidance(age: number | null): string {
  const l = storyLength(age);
  return `STORY LENGTH: the finished story is ${l.paragraphs} paragraphs, about ${l.words} words in all. This overrides any other paragraph count above.`;
}

/** The length instruction for one adventure beat. */
export function beatLengthGuidance(age: number | null): string {
  return `BEAT LENGTH: the paragraph is about ${storyLength(age).beatSentences} sentences.`;
}
