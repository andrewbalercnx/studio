import { describe, expect, it } from 'vitest';
import { MAX_PAGE_CHARS, readerPages } from '../views';

describe('readerPages', () => {
  it('gives one paragraph a page and drops empty ones', () => {
    expect(readerPages('Once upon a time.\n\n  Ezra   found a door. \n\n\n\nThe end.')).toEqual(['Once upon a time.', 'Ezra found a door.', 'The end.']);
  });

  it('is empty without text', () => {
    expect(readerPages(null)).toEqual([]);
    expect(readerPages('')).toEqual([]);
  });

  it('splits a long paragraph at sentence ends', () => {
    const sentence = 'The little fox ran all the way down the hill and over the bridge. ';
    const paragraph = sentence.repeat(12).trim();
    const pages = readerPages(paragraph);
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      expect(page.length).toBeLessThanOrEqual(MAX_PAGE_CHARS);
      expect(page.endsWith('.')).toBe(true);
    }
    expect(pages.join(' ')).toBe(paragraph);
  });

  it('keeps a single over-long sentence whole', () => {
    const long = `${'very '.repeat(120)}long.`;
    expect(readerPages(long)).toEqual([long]);
  });
});
