import { beforeEach, describe, expect, it, vi } from 'vitest';

const enforcePersonaScope = vi.fn();
vi.mock('@/lib/persona.server', () => ({
  enforcePersonaScope: (...args: unknown[]) => enforcePersonaScope(...args),
}));

import { bookPages, books, jobs, manuscriptPages } from '../../data/repositories';
import { createBook } from '../service';
import { changePageWords, checkBook, readSharedBook, shareBook, unshareBook, type ParentBookDeps } from '../check-share';
import { createBench, seed, user, type Bench } from './helpers';

const p1 = user('p1');
const p2 = user('p2');

let bench: Bench;
let childMode: boolean;
let deps: ParentBookDeps;

beforeEach(async () => {
  enforcePersonaScope.mockReset();
  enforcePersonaScope.mockResolvedValue({ ok: true, persona: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  bench = createBench();
  await seed(bench.db);
  childMode = false;
  deps = { ...bench.services, activeChildPersona: async () => (childMode ? 'c1' : null) };
});

async function readyBook(): Promise<string> {
  const { bookId } = await createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'water' });
  await bench.drain();
  return bookId;
}

/** The Book page number of the first story page, and the Manuscript page it shows. */
async function firstStoryPage(bookId: string): Promise<{ pageNumber: number; storyPage: number; manuscriptId: string }> {
  const book = await books.using(bench.db).require(bookId);
  const pages = await bookPages.using(bench.db).of(bookId).where({});
  const page = pages.filter((p) => p.kind === 'story').sort((a, b) => a.pageNumber - b.pageNumber)[0];
  return { pageNumber: page.pageNumber, storyPage: page.manuscriptPage!, manuscriptId: book.manuscriptId };
}

describe('change the words on a page', () => {
  it("saves the parent's words and reads the page aloud again", async () => {
    const bookId = await readyBook();
    const { pageNumber, storyPage, manuscriptId } = await firstStoryPage(bookId);
    const narrateBefore = (await jobs.using(bench.db).where({ kind: 'manuscript.narrate' })).length;

    const result = await changePageWords(deps, p1, bookId, pageNumber, '  Emma and Rex dance in the rain.  ');
    expect(result).toEqual({ bookId, pageNumber, text: 'Emma and Rex dance in the rain.' });
    const changed = await manuscriptPages.using(bench.db).of(manuscriptId).require(String(storyPage));
    expect(changed.text).toBe('Emma and Rex dance in the rain.');
    // The child's name is read as pronounced.
    expect(changed.narrationText).toBe('EM-uh and Rex dance in the rain.');

    await bench.drain();
    expect((await jobs.using(bench.db).where({ kind: 'manuscript.narrate' })).length).toBe(narrateBefore + 1);
    const narrated = await manuscriptPages.using(bench.db).of(manuscriptId).require(String(storyPage));
    expect(narrated.narrationUrl).toBeTruthy();
  });

  it('refuses empty words, a page with no words, a locked book, child mode and another family', async () => {
    const bookId = await readyBook();
    const { pageNumber } = await firstStoryPage(bookId);
    await expect(changePageWords(deps, p1, bookId, pageNumber, '   ')).rejects.toMatchObject({ code: 'WORDS_REQUIRED' });
    await expect(changePageWords(deps, p1, bookId, 1, 'Cover words')).rejects.toMatchObject({ code: 'PAGE_NOT_FOUND' });
    await expect(changePageWords(deps, p2, bookId, pageNumber, 'Hello')).rejects.toMatchObject({ status: 403 });
    childMode = true;
    await expect(changePageWords(deps, p1, bookId, pageNumber, 'Hello')).rejects.toMatchObject({ code: 'PARENT_ONLY' });
    childMode = false;
    await books.using(bench.db).update(bookId, { status: 'locked' }); // as an order does
    await expect(changePageWords(deps, p1, bookId, pageNumber, 'Hello')).rejects.toMatchObject({ code: 'BOOK_LOCKED' });
  });
});

describe('check and share', () => {
  it('shares only a checked book, the same link each time, and turns it off', async () => {
    const bookId = await readyBook();
    await expect(shareBook(deps, p1, bookId)).rejects.toMatchObject({ code: 'BOOK_NOT_CHECKED' });

    await checkBook(deps, p1, bookId);
    const checked = await books.using(bench.db).require(bookId);
    expect(checked.checkedAt).not.toBeNull();
    expect(checked.checkedBy).toBe('p1');

    const first = await shareBook(deps, p1, bookId);
    const again = await shareBook(deps, p1, bookId);
    expect(again.shareId).toBe(first.shareId);
    expect(first.path).toBe(`/share/${first.shareId}`);

    const shared = await readSharedBook(bench.db, first.shareId);
    expect(shared.title).toBeTruthy();
    expect(shared.pages[0].kind).toBe('cover');
    const story = shared.pages.find((p) => p.kind === 'story')!;
    expect(story.text).toBeTruthy();
    expect(story.narrationUrl).toBeTruthy();
    expect(shared.pages.every((p) => ['cover', 'story', 'back'].includes(p.kind))).toBe(true);

    await unshareBook(deps, p1, bookId);
    await expect(readSharedBook(bench.db, first.shareId)).rejects.toMatchObject({ code: 'SHARE_NOT_FOUND' });
    const next = await shareBook(deps, p1, bookId);
    expect(next.shareId).not.toBe(first.shareId);
  });

  it('refuses an unfinished book, child mode, another family and a malformed link', async () => {
    const { bookId } = await createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'water' });
    await expect(checkBook(deps, p1, bookId)).rejects.toMatchObject({ code: 'BOOK_NOT_FINISHED' });
    await bench.drain();
    childMode = true;
    await expect(checkBook(deps, p1, bookId)).rejects.toMatchObject({ code: 'PARENT_ONLY' });
    childMode = false;
    await expect(checkBook(deps, p2, bookId)).rejects.toMatchObject({ status: 403 });
    await expect(readSharedBook(bench.db, 'short')).rejects.toMatchObject({ code: 'SHARE_NOT_FOUND' });
  });
});
