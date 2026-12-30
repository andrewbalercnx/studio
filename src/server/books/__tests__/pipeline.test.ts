import { beforeEach, describe, expect, it, vi } from 'vitest';

const enforcePersonaScope = vi.fn();
vi.mock('@/lib/persona.server', () => ({
  enforcePersonaScope: (...args: unknown[]) => enforcePersonaScope(...args),
}));

import { TEST_MODE_AUDIO_DATA_URL, TEST_MODE_IMAGE_DATA_URL } from '@/lib/test-mode';
import { NoImageReturnedError } from '../../ai/harness';
import { bookPages, books, castSheets, jobs, manuscriptPages, manuscripts } from '../../data/repositories';
import { createBook, createManuscript, reillustrateBook, retryPage, setBookLayout } from '../service';
import { completeStory, continuityResponse, paginationResponse, createBench, seed, user, type Bench } from './helpers';
import { ledgerSpent } from '../../testing/free-plan';

const p1 = user('p1');
const p2 = user('p2');

let bench: Bench;

beforeEach(async () => {
  enforcePersonaScope.mockReset();
  enforcePersonaScope.mockResolvedValue({ ok: true, persona: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  bench = createBench();
  await seed(bench.db);
});

async function ledgerUsed(uid = 'p1'): Promise<number> {
  return ledgerSpent(bench.db, uid, 'storybook_allowance');
}

/** An order locks its Book (print/service.ts); tests lock one directly. */
async function lock(bookId: string) {
  await books.using(bench.db).update(bookId, { status: 'locked' });
}

async function jobsOfKind(kind: string) {
  return (await jobs.using(bench.db).where({ kind })).sort((a, b) => a.jobId.localeCompare(b.jobId));
}

async function makeBook(extra: Record<string, unknown> = {}) {
  const result = await createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'water', ...extra });
  await bench.drain();
  return result;
}

describe('story → manuscript → book (happy path)', () => {
  it('paginates, narrates, draws cast sheets and every page, and ends ready', async () => {
    const result = await makeBook();
    expect(result).toMatchObject({ status: 'illustrating', created: true });

    const manuscript = await manuscripts.using(bench.db).require(result.manuscriptId);
    expect(manuscript).toMatchObject({ status: 'ready', length: 12, density: 'balanced', form: 'picture', ownerUid: 'p1', childId: 'c1', title: 'The Big Day' });
    expect(manuscript.narration).toEqual({ voiceId: 'voice-emma' });
    expect(manuscript.cover?.presentCast[0]).toBe('c1'); // the hero is guaranteed on the cover

    const pages = await manuscriptPages.using(bench.db).of(result.manuscriptId).where({});
    expect(pages).toHaveLength(12);
    for (const page of pages) {
      expect(page.text).toContain('Emma and Rex play');
      expect(page.text).not.toMatch(/\$|\[giggles\]/);
      expect(page.narrationText).toContain('EM-uh and Rex'); // pronunciation for the narrator
      expect(page.narrationText).toContain('[giggles]');
      expect(page.scene.presentCast).toEqual(['c1', 'ch1']);
      expect(page.scene.castActions[0].action).not.toContain('$$');
      expect(page.narrationUrl).toMatch(/^https:\/\/storage\.test\/manuscripts\//);
    }
    // The continuity pass: one canonical look per place, and time, season and weather per page.
    const sorted = pages.sort((a, b) => a.pageNumber - b.pageNumber);
    expect(sorted.slice(0, 6).every((p) => p.scene.location.startsWith('a walled garden: a blue gate'))).toBe(true);
    expect(sorted[11].scene.location).toMatch(/^a cosy yellow kitchen: a round oak table/);
    expect(sorted[1].scene.continuity).toEqual({
      timeOfDay: 'morning',
      season: 'late spring',
      weather: 'clear and still',
      lighting: 'soft sun from the right',
      viewpoint: '',
      feeling: 'playful',
      notes: 'Same garden as page 1: the blue gate and the birdbath',
    });
    // Evening indoors: the tag follows the time of day, so the night scene reference is used.
    expect(sorted[11].scene.tag).toBe('indoor-night');
    expect(manuscript.setting).toMatchObject({ season: 'late spring', timeline: 'one day, morning to evening', tone: 'sunny and playful' });
    expect(Object.keys(manuscript.setting!.locations).sort()).toEqual(['garden', 'kitchen']);
    // The cover is set in the garden, so it gets the garden's look; its own time of day.
    expect(manuscript.cover?.location).toMatch(/^a walled garden/);
    expect(manuscript.cover?.continuity?.timeOfDay).toBe('golden hour');

    const book = await books.using(bench.db).require(result.bookId);
    // Art for the front cover, the 12 story pages and the back cover; the title and end pages are typeset.
    expect(book).toMatchObject({ status: 'ready', art: { total: 14, done: 14, failed: 0 }, layoutId: null, childId: 'c1' });
    const bookPageList = (await bookPages.using(bench.db).of(result.bookId).where({})).sort((a, b) => a.pageNumber - b.pageNumber);
    expect(bookPageList.map((p) => p.kind)).toEqual(['cover', 'title', ...Array(12).fill('story'), 'end', 'back']);
    expect(bookPageList.filter((p) => p.kind === 'story').map((p) => p.manuscriptPage)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    const drawn = bookPageList.filter((p) => p.kind !== 'title' && p.kind !== 'end');
    expect(drawn.every((p) => p.artUrl?.startsWith(`https://storage.test/books/${result.bookId}/pages/`))).toBe(true);
    expect(drawn.every((p) => p.artJob?.status === 'succeeded')).toBe(true);
    expect(bookPageList.filter((p) => p.kind === 'title' || p.kind === 'end').every((p) => p.artUrl === null && p.artJob === null)).toBe(true);
    // The back cover has its own scene: the hero there with everyone, celebrating.
    const paginated = await manuscripts.using(bench.db).require(result.manuscriptId);
    expect(paginated.backCover?.presentCast[0]).toBe('c1');

    // Cast: Emma (portrait) and Rex (no photos → appearance); another family's character is not in it.
    const sheets = await castSheets.using(bench.db).of(result.bookId).where({});
    expect(sheets.map((s) => [s.castId, s.source]).sort()).toEqual([
      ['c1', 'portrait'],
      ['ch1', 'appearance'],
    ]);
    expect(sheets.every((s) => s.imageUrl?.startsWith(`https://storage.test/books/${result.bookId}/castSheets/${s.castId}/`))).toBe(true);
    expect(bench.fetched).not.toContain('https://img.test/stranger.jpg');
    expect(pages[0].text).not.toContain('Stranger');

    // Narration got the child's voice; one job per page.
    expect(bench.tts).toHaveBeenCalledWith(expect.objectContaining({ voiceId: 'voice-emma', modelId: 'eleven_v3' }));
    expect(await jobsOfKind('manuscript.narrate')).toHaveLength(12);
    expect(await jobsOfKind('book.pageArt')).toHaveLength(14);
  });

  it('never uses a picsum avatar as a likeness', async () => {
    await makeBook();
    expect(bench.fetched.some((url) => url.includes('picsum'))).toBe(false);
    // Emma's sheet is drawn from her canonical portrait, after the style example.
    const sheetCall = bench.ai.generateImage.mock.calls.find(
      ([options]) => options.flowName === 'book.castSheet' && JSON.stringify(options.prompt).includes('Name: Emma')
    );
    const media = (sheetCall![0].prompt as Array<{ media?: { url: string } }>).filter((p) => p.media).map((p) => Buffer.from(p.media!.url.split(',')[1], 'base64').toString());
    expect(media).toEqual(['https://img.test/style-1.png', 'https://img.test/portrait-c1.png']);
  });

  it('attaches the scene reference for the page tag and the cast sheets of who is present', async () => {
    const result = await makeBook();
    const call = bench.ai.generateImage.mock.calls.find(
      ([options]) => options.flowName === 'book.pageArt' && JSON.stringify(options.prompt).includes('Same garden as page 1')
    );
    const prompt = call![0].prompt as Array<{ media?: { url: string }; text?: string }>;
    expect(prompt.at(-1)!.text).toContain('SETTING CONTINUITY');
    expect(prompt.at(-1)!.text).toContain('- Season: late spring');
    const media = prompt.filter((p) => p.media).map((p) => Buffer.from(p.media!.url.split(',')[1], 'base64').toString());
    expect(media[0]).toBe('https://img.test/scene-outdoor.png');
    expect(media.slice(1).every((url) => url.startsWith(`https://storage.test/books/${result.bookId}/castSheets/`))).toBe(true);
    expect(prompt.at(-1)!.text).toContain('- Image 2: Emma');
    expect(prompt.at(-1)!.text).toContain('EXACTLY 2 characters');
  });

  it('keeps the clothes a character is introduced in on the cast sheet, every page and both covers', async () => {
    const result = await makeBook();
    const manuscript = await manuscripts.using(bench.db).require(result.manuscriptId);
    expect(manuscript.outfits).toEqual({ c1: 'a yellow sundress and red sandals' });
    expect(manuscript.cover?.castActions.find((c) => c.castId === 'c1')?.outfit).toBe('a yellow sundress and red sandals');
    expect(manuscript.backCover?.castActions.find((c) => c.castId === 'c1')?.outfit).toBe('a yellow sundress and red sandals');

    const texts = (flow: string) =>
      bench.ai.generateImage.mock.calls
        .filter(([options]) => options.flowName === flow)
        .map(([options]) => (options.prompt as Array<{ text?: string }>).at(-1)!.text!);
    const emmaSheet = texts('book.castSheet').find((t) => t.includes('Name: Emma'))!;
    expect(emmaSheet).toContain('Dress the character in exactly this outfit, in all four views: a yellow sundress and red sandals');
    expect(texts('book.castSheet').find((t) => t.includes('Name: Rex'))).toContain('Choose clothing');
    const pageArt = texts('book.pageArt');
    expect(pageArt).toHaveLength(14);
    expect(pageArt.every((t) => t.includes('Wearing: a yellow sundress and red sandals'))).toBe(true);
  });

  it('starts cast sheets at once when the manuscript is already ready', async () => {
    const ms = await createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture' });
    await bench.drain();
    expect(ms).toMatchObject({ created: true, status: 'paginating' });
    const result = await createBook(bench.services, p1, { manuscriptId: ms.manuscriptId, styleId: 'water' });
    expect(await jobsOfKind('book.prepareCast')).toHaveLength(1);
    await bench.drain();
    expect((await books.using(bench.db).require(result.bookId)).status).toBe('ready');
  });
});

describe('creation rules', () => {
  it('creates one manuscript per (story, form, length, density)', async () => {
    const first = await createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture' });
    const again = await createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture', length: 12, density: 'balanced' });
    const longer = await createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture', length: 24 });
    expect(again).toEqual({ ...first, created: false });
    expect(longer.manuscriptId).not.toBe(first.manuscriptId);
    await bench.drain();
    expect(await jobsOfKind('manuscript.paginate')).toHaveLength(2);
  });

  it('validates length and density against the Form', async () => {
    await expect(createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture', length: 13 })).rejects.toMatchObject({ status: 400, code: 'INVALID_LENGTH' });
    await expect(createManuscript(bench.services, p1, { storyId: 's1', formId: 'poem', length: 12 })).rejects.toMatchObject({ code: 'INVALID_LENGTH' });
    await expect(createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture', density: 'dense' })).rejects.toMatchObject({ code: 'INVALID_DENSITY' });
    await expect(createManuscript(bench.services, p1, { storyId: 's1', formId: 'draft' })).rejects.toMatchObject({ status: 404, code: 'FORM_NOT_FOUND' });
    await expect(createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'nope' })).rejects.toMatchObject({ code: 'STYLE_NOT_FOUND' });
  });

  it('checks a print layout supports the length', async () => {
    await expect(createBook(bench.services, p1, { storyId: 's1', formId: 'picture', length: 24, styleId: 'water', layoutId: 'tiny' })).rejects.toMatchObject({
      code: 'LAYOUT_INCOMPATIBLE',
    });
    const ok = await createBook(bench.services, p1, { storyId: 's1', formId: 'picture', length: 24, styleId: 'water', layoutId: 'square' });
    expect((await books.using(bench.db).require(ok.bookId)).layoutId).toBe('square');
  });

  it('consumes the book allowance exactly once per book, and refuses when none is left', async () => {
    const first = await createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'water', idempotencyKey: 'tap-0001' });
    const repeat = await createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'water', idempotencyKey: 'tap-0001' });
    expect(repeat).toEqual({ ...first, created: false });
    expect(await ledgerUsed()).toBe(1);

    await createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'water' });
    expect(await ledgerUsed()).toBe(2);
    // The free plan: two books.
    await expect(createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'water' })).rejects.toMatchObject({
      status: 402,
      code: 'ENTITLEMENT_LIMIT',
    });
    expect(await ledgerUsed()).toBe(2);
    expect(await books.using(bench.db).listByOwner('p1')).toHaveLength(2);
    await bench.drain();
  });
});

describe('words per page by the child\'s age', () => {
  it('makes an older child\'s book text-led with fewer pages; a caller\'s choice still wins', async () => {
    await bench.db.collection('children').doc('c1').update({ dateOfBirth: '2016-03-01' }); // 10 at the bench's clock
    await bench.db.collection('storyOutputTypes').doc('picture').update({ allowedLengths: [12, 16, 24], defaultLength: 16, densities: ['balanced', 'text-led'], defaultDensity: 'balanced' });
    const sentence = '[[cast:c1]] and [[cast:ch1]] walked down to the river to look for the lost boat again. ';
    await bench.db.collection('stories').doc('s1').update({ text: sentence.repeat(50) }); // about 800 words
    const result = await createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture' });
    expect(await manuscripts.using(bench.db).require(result.manuscriptId)).toMatchObject({ length: 12, density: 'text-led' });
    await bench.drain();
    const prompt = String((bench.ai.generateText.mock.calls.map(([c]) => c as Record<string, unknown>).find((c) => /EXACTLY 12 pages/.test(String(c.prompt))) ?? {}).prompt);
    expect(prompt).toContain('**TEXT DENSITY:** Text-led: fuller pages, a short paragraph each (about 40-80 words). This overrides any words-per-page figure in the instructions above.');
    expect(prompt).not.toContain('for young children (2-4 short sentences');
    const chosen = await createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture', density: 'balanced' });
    expect(await manuscripts.using(bench.db).require(chosen.manuscriptId)).toMatchObject({ length: 12, density: 'balanced' });
  });

  it('leaves a young child\'s book at the Form\'s default', async () => {
    await bench.db.collection('children').doc('c1').update({ dateOfBirth: '2021-03-01' }); // 5
    const result = await createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture' });
    expect(await manuscripts.using(bench.db).require(result.manuscriptId)).toMatchObject({ length: 12, density: 'balanced' });
  });
});

describe('ownership and persona', () => {
  it('denies another family on every operation', async () => {
    const mine = await makeBook();
    await expect(createManuscript(bench.services, p2, { storyId: 's1', formId: 'picture' })).rejects.toMatchObject({ status: 403 });
    await expect(createBook(bench.services, p2, { storyId: 's1', formId: 'picture', styleId: 'water' })).rejects.toMatchObject({ status: 403 });
    await expect(createBook(bench.services, p2, { manuscriptId: mine.manuscriptId, styleId: 'water' })).rejects.toMatchObject({ status: 403 });
    await expect(retryPage(bench.services, p2, mine.bookId, 2)).rejects.toMatchObject({ status: 403 });
    expect(await ledgerUsed('p2')).toBe(0);
  });

  it('applies the child-persona scope with the story or book child', async () => {
    const mine = await makeBook();
    enforcePersonaScope.mockResolvedValue({ ok: false, status: 403, code: 'PERSONA_SCOPE_MISMATCH', message: 'mismatch' });
    const persona = { status: 403, code: 'PERSONA_SCOPE_MISMATCH' };
    await expect(createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture' })).rejects.toMatchObject(persona);
    await expect(createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'water' })).rejects.toMatchObject(persona);
    await expect(retryPage(bench.services, p1, mine.bookId, 2)).rejects.toMatchObject(persona);
    expect(enforcePersonaScope).toHaveBeenCalledWith(expect.objectContaining({ expectedUid: 'p1', effectiveChildId: 'c1' }));
  });

  it('lets an admin act on any family, charging the owner', async () => {
    const result = await createBook(bench.services, user('a1', { isAdmin: true }), { storyId: 's1', formId: 'picture', styleId: 'water' });
    await bench.drain();
    expect((await books.using(bench.db).require(result.bookId)).ownerUid).toBe('p1');
    expect(await ledgerUsed('p1')).toBe(1);
  });
});

describe('partial outcome and page retry', () => {
  it('ends partial when a page keeps failing, simplifying the prompt each attempt; a retry completes it', async () => {
    const failing = vi.fn(async (options: { flowName: string; prompt: Array<{ text?: string }> }) => {
      if (options.flowName === 'book.pageArt' && options.prompt.at(-1)?.text?.includes('page 3)')) {
        throw new NoImageReturnedError('I cannot draw that');
      }
      return { mediaUrl: 'data:image/png;base64,iVBORw0KGgo=', text: '', model: {}, attempts: 1 };
    });
    bench.ai.generateImage.mockImplementation(failing);
    const result = await makeBook();

    let book = await books.using(bench.db).require(result.bookId);
    expect(book).toMatchObject({ status: 'partial', art: { total: 14, done: 13, failed: 1 } });
    const page = await bookPages.using(bench.db).of(result.bookId).require('5'); // story page 3 (after the cover and the title page)
    expect(page).toMatchObject({ artUrl: null, artJob: { status: 'failed' } });

    // Attempts 1-3 for that page: style images, then none, then no images at all.
    const attempts = failing.mock.calls
      .map(([options]) => options)
      .filter((o) => o.flowName === 'book.pageArt' && o.prompt.at(-1)?.text?.includes('page 3)'));
    expect(attempts).toHaveLength(3);
    expect(attempts.map((o) => o.prompt.filter((p) => 'media' in p).length)).toEqual([3, 2, 0]);

    await expect(retryPage(bench.services, p1, result.bookId, 6)).rejects.toMatchObject({ status: 409, code: 'PAGE_NOT_FAILED' });

    bench.ai.generateImage.mockImplementation(async () => ({ mediaUrl: 'data:image/png;base64,iVBORw0KGgo=', text: '', model: {}, attempts: 1 }));
    const retry = await retryPage(bench.services, p1, result.bookId, 5);
    expect(retry.status).toBe('illustrating');
    await bench.drain();
    book = await books.using(bench.db).require(result.bookId);
    expect(book).toMatchObject({ status: 'ready', art: { total: 14, done: 14, failed: 0 } });

    // A second retry is a new job (new idempotency key); the first page job is untouched.
    const pageJobs = (await jobsOfKind('book.pageArt')).filter((j) => j.target.subpath === 'pages/5');
    expect(pageJobs.map((j) => j.status).sort()).toEqual(['failed', 'succeeded']);
    // Each attempt writes its own file: retries never overwrite a referenced file.
    const files = [...bench.saved.keys()].filter((path) => path.startsWith(`books/${result.bookId}/pages/5/`));
    expect(files).toHaveLength(1);
  });

  it('fails the book when every page fails', async () => {
    bench.ai.generateImage.mockImplementation(async (options: { flowName: string }) => {
      if (options.flowName === 'book.pageArt') throw new NoImageReturnedError('no');
      return { mediaUrl: 'data:image/png;base64,iVBORw0KGgo=', text: '', model: {}, attempts: 1 };
    });
    const result = await makeBook();
    expect(await books.using(bench.db).require(result.bookId)).toMatchObject({ status: 'failed', art: { done: 0, failed: 14 } });
  });

  it('still draws the pages when a cast sheet fails, using the portrait instead', async () => {
    bench.ai.generateImage.mockImplementation(async (options: { flowName: string }) => {
      if (options.flowName === 'book.castSheet') throw new Error('400 Bad Request: permanent');
      return { mediaUrl: 'data:image/png;base64,iVBORw0KGgo=', text: '', model: {}, attempts: 1 };
    });
    const result = await makeBook();
    expect((await books.using(bench.db).require(result.bookId)).status).toBe('ready');
    const sheets = await castSheets.using(bench.db).of(result.bookId).where({});
    expect(sheets.every((s) => s.job?.status === 'failed' && s.imageUrl === null)).toBe(true);
    expect(bench.fetched).toContain('https://img.test/portrait-c1.png');
  });
});

describe('manuscript failure', () => {
  it('fails the manuscript and the books waiting on it', async () => {
    bench.ai.generateText.mockRejectedValue(Object.assign(new Error('403 Forbidden: permission denied'), { status: 403 }));
    const used = await ledgerUsed();
    const result = await makeBook();
    expect((await manuscripts.using(bench.db).require(result.manuscriptId)).status).toBe('failed');
    expect(await books.using(bench.db).require(result.bookId)).toMatchObject({ status: 'failed', allowance: { refunded: true } });
    // The child got nothing for it: the book allowance is given back.
    expect(await ledgerUsed()).toBe(used);
    await expect(createBook(bench.services, p1, { manuscriptId: result.manuscriptId, styleId: 'water' })).rejects.toMatchObject({ code: 'MANUSCRIPT_FAILED' });

    // Asking again through the story paginates it again.
    bench.ai.generateText.mockReset();
    bench.ai.generateText.mockImplementation(createBench().ai.generateText);
    const again = await createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture' });
    expect(again).toMatchObject({ manuscriptId: result.manuscriptId, status: 'paginating', created: false });
    await bench.drain();
    expect((await manuscripts.using(bench.db).require(result.manuscriptId)).status).toBe('ready');
  });

  it('keeps the pagination scenes when the continuity pass fails', async () => {
    const good = createBench().ai.generateText;
    bench.ai.generateText.mockImplementation(async (options: { prompt: string }) => {
      if (String(options.prompt).startsWith('SCENE CONTINUITY PLAN')) throw new Error('model overloaded');
      return (good as unknown as (o: unknown) => Promise<unknown>)(options);
    });
    const ms = await createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture' });
    await bench.drain();
    const manuscript = await manuscripts.using(bench.db).require(ms.manuscriptId);
    expect(manuscript.status).toBe('ready');
    expect(manuscript.setting).toBeNull();
    const pages = (await manuscriptPages.using(bench.db).of(ms.manuscriptId).where({})).sort((a, b) => a.pageNumber - b.pageNumber);
    expect(pages[2].scene.location).toBe('a sunny garden with tall sunflowers');
    expect(pages[2].scene.continuity).toBeUndefined();
  });

  it('retries a degenerate pagination at a higher temperature', async () => {
    const good = createBench().ai.generateText;
    bench.ai.generateText.mockImplementationOnce(async () => ({ text: '', output: { pages: [] }, model: {}, usage: null, attempts: 1 }));
    bench.ai.generateText.mockImplementation(good);
    const ms = await createManuscript(bench.services, p1, { storyId: 's1', formId: 'picture' });
    await bench.drain();
    expect((await manuscripts.using(bench.db).require(ms.manuscriptId)).status).toBe('ready');
    expect(bench.ai.generateText.mock.calls.filter(([o]) => o.flowName === 'manuscript.paginate').map(([o]) => o.config.temperature)).toEqual([0.3, 0.7]);
  });
});

describe('reillustrate (system, no user)', () => {
  it('clears the art and cast sheets and redraws the whole book from fresh jobs', async () => {
    const result = await makeBook();
    const before = await books.using(bench.db).require(result.bookId);
    expect(before.status).toBe('ready');
    const firstPageArt = await jobsOfKind('book.pageArt');
    const firstCastSheets = await jobsOfKind('book.castSheet');

    const outcome = await reillustrateBook(bench.services, result.bookId);
    // 14 art pages (cover + 12 story + back), 2 cast members.
    expect(outcome).toEqual({ bookId: result.bookId, status: 'illustrating', pagesCleared: 14, castSheetsCleared: 2 });

    // Immediately after: book is illustrating again, every art page wiped, cast sheets wiped.
    const reset = await books.using(bench.db).require(result.bookId);
    expect(reset).toMatchObject({ status: 'illustrating', art: { total: 14, done: 0, failed: 0 } });
    const clearedPages = await bookPages.using(bench.db).of(result.bookId).where({});
    const art = clearedPages.filter((p) => p.kind === 'cover' || p.kind === 'story' || p.kind === 'back');
    expect(art.every((p) => p.artUrl === null && p.artJob === null)).toBe(true);
    const clearedSheets = await castSheets.using(bench.db).of(result.bookId).where({});
    expect(clearedSheets.every((s) => s.imageUrl === null)).toBe(true);

    // Draining the new run redraws cast sheets and every page; the book ends ready again.
    await bench.drain();
    const redrawn = await books.using(bench.db).require(result.bookId);
    expect(redrawn).toMatchObject({ status: 'ready', art: { total: 14, done: 14, failed: 0 } });
    const finalPages = (await bookPages.using(bench.db).of(result.bookId).where({})).filter((p) => p.kind === 'cover' || p.kind === 'story' || p.kind === 'back');
    expect(finalPages.every((p) => p.artUrl?.startsWith(`https://storage.test/books/${result.bookId}/pages/`) && p.artJob?.status === 'succeeded')).toBe(true);
    const finalSheets = await castSheets.using(bench.db).of(result.bookId).where({});
    expect(finalSheets.every((s) => s.imageUrl?.startsWith(`https://storage.test/books/${result.bookId}/castSheets/`))).toBe(true);
    // Fresh jobs: the second run added a new set of page-art and cast-sheet jobs.
    expect((await jobsOfKind('book.pageArt')).length).toBe(firstPageArt.length * 2);
    expect((await jobsOfKind('book.castSheet')).length).toBe(firstCastSheets.length * 2);
  });

  it('refuses a locked book and reports an unknown one', async () => {
    const result = await makeBook();
    await lock(result.bookId);
    await expect(reillustrateBook(bench.services, result.bookId)).rejects.toMatchObject({ status: 409, code: 'BOOK_LOCKED' });
    await expect(reillustrateBook(bench.services, 'bk_nope')).rejects.toMatchObject({ status: 404, code: 'BOOK_NOT_FOUND' });
  });
});

describe('print copies for a template (setBookLayout → book.preparePrint → book.printArt)', () => {
  // A real 4:5 screen picture, so the copies are measured and cropped for real.
  let screenPng: string;
  let squarePng: string;
  beforeEach(async () => {
    const sharp = (await import('sharp')).default;
    const png = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: '#88aaff' } }).png().toBuffer();
    screenPng = `data:image/png;base64,${(await png(400, 500)).toString('base64')}`;
    squarePng = `data:image/png;base64,${(await png(600, 620)).toString('base64')}`;
    bench.deps.fetchImage = async (url) => (url.includes('missing') ? null : screenPng);
    bench.ai.generateImage.mockImplementation(async (options: { flowName?: string }) => ({
      mediaUrl: options.flowName === 'book.printArt' ? squarePng : 'data:image/png;base64,iVBORw0KGgo=',
      text: '',
      model: {},
      attempts: 1,
    }));
    // A portrait template close to the screen shape (8 × 10 in = 4:5): cropped, no AI.
    await bench.db.collection('printLayouts').doc('portrait').set({ name: 'Portrait', leafWidth: 8, leafHeight: 10, pageConstraints: { maxPages: 40, pageMultiple: 4 } });
  });

  const printCalls = () => bench.ai.generateImage.mock.calls.filter(([o]) => (o as { flowName?: string }).flowName === 'book.printArt');
  const artPages = async (bookId: string) =>
    (await bookPages.using(bench.db).of(bookId).where({})).filter((p) => p.kind === 'cover' || p.kind === 'story' || p.kind === 'back');

  it('crops close shapes without AI and leaves the Book and its pictures as they are', async () => {
    const result = await makeBook();
    const before = await artPages(result.bookId);
    const used = await ledgerUsed();

    const outcome = await setBookLayout(bench.services, p1, result.bookId, 'portrait');
    expect(outcome).toMatchObject({ layoutId: 'portrait', started: true, print: { status: 'preparing', total: 14, done: 0 } });
    expect(await books.using(bench.db).require(result.bookId)).toMatchObject({ status: 'ready', layoutId: 'portrait' });

    await bench.drain();
    const book = await books.using(bench.db).require(result.bookId);
    expect(book).toMatchObject({ status: 'ready', art: { done: 14 }, print: { layoutId: 'portrait', status: 'ready', total: 14, done: 14, failed: 0 } });
    const after = await artPages(result.bookId);
    expect(after.map((p) => p.artUrl)).toEqual(before.map((p) => p.artUrl)); // the screen pictures never change
    for (const page of after) {
      expect(page.printArt).toMatchObject({ layoutId: 'portrait', run: book.print!.run, method: 'crop', aspect: 0.8 });
      expect(page.printArt!.url).toMatch(new RegExp(`books/${result.bookId}/print/portrait/`));
    }
    expect(printCalls()).toHaveLength(0);
    expect(await ledgerUsed()).toBe(used);
    // The same template again changes nothing while its copies are ready.
    expect(await setBookLayout(bench.services, p1, result.bookId, 'portrait')).toMatchObject({ started: false, print: { status: 'ready' } });
  });

  it('extends far-apart shapes with the image model from the picture itself, then crops to the exact shape', async () => {
    const result = await makeBook();
    await setBookLayout(bench.services, p1, result.bookId, 'square');
    await bench.drain();

    const calls = printCalls();
    expect(calls).toHaveLength(14);
    const [options] = calls[0] as [{ prompt: Array<{ media?: { url: string }; text?: string }>; config: { imageConfig: { aspectRatio: string } } }];
    expect(options.prompt[0].media?.url).toBe(screenPng); // the finished picture, not the original prompts
    expect(options.prompt[1].text).toContain('extending the scene outward');
    expect(options.config.imageConfig.aspectRatio).toBe('1:1');
    const cover = (await artPages(result.bookId)).find((p) => p.kind === 'cover')!;
    expect(cover.printArt).toMatchObject({ method: 'extend', aspect: 1 });
    const coverCall = calls.find(([o]) => String((o as { prompt: Array<{ text?: string }> }).prompt[1].text).includes('title lettering'));
    expect(coverCall).toBeDefined(); // the cover keeps its title lettering
    const texts = calls.map(([o]) => String((o as { prompt: Array<{ text?: string }> }).prompt[1].text));
    expect(texts.filter((t) => t.includes('Add no words'))).toHaveLength(13); // story pages and the back cover
    expect(await books.using(bench.db).require(result.bookId)).toMatchObject({ status: 'ready', print: { status: 'ready', done: 14 } });
  });

  it('ignores a run the parent replaced by choosing another template', async () => {
    const result = await makeBook();
    await setBookLayout(bench.services, p1, result.bookId, 'square');
    const second = await setBookLayout(bench.services, p1, result.bookId, 'portrait');
    await bench.drain();
    const book = await books.using(bench.db).require(result.bookId);
    expect(book.print).toMatchObject({ layoutId: 'portrait', run: second.print!.run, status: 'ready', done: 14 });
    expect((await artPages(result.bookId)).every((p) => p.printArt?.layoutId === 'portrait' && p.printArt.run === second.print!.run)).toBe(true);
  });

  it('reports pictures that could not be copied, and starts again when asked', async () => {
    const result = await makeBook();
    const cover = (await artPages(result.bookId)).find((p) => p.kind === 'cover')!;
    await bookPages.using(bench.db).of(result.bookId).update(String(cover.pageNumber), { artUrl: 'https://storage.test/missing.png' });
    await setBookLayout(bench.services, p1, result.bookId, 'portrait');
    await bench.drain();
    expect((await books.using(bench.db).require(result.bookId)).print).toMatchObject({ status: 'partial', done: 13, failed: 1 });

    await bookPages.using(bench.db).of(result.bookId).update(String(cover.pageNumber), { artUrl: 'https://storage.test/cover.png' });
    expect(await setBookLayout(bench.services, p1, result.bookId, 'portrait')).toMatchObject({ started: true });
    await bench.drain();
    expect((await books.using(bench.db).require(result.bookId)).print).toMatchObject({ status: 'ready', done: 14, failed: 0 });
  });

  it('clears the copies for screen only, and when the pictures are redrawn', async () => {
    const result = await makeBook();
    await setBookLayout(bench.services, p1, result.bookId, 'portrait');
    await bench.drain();
    expect(await setBookLayout(bench.services, p1, result.bookId, null)).toMatchObject({ layoutId: null, print: null });
    expect((await artPages(result.bookId)).every((p) => p.printArt === null)).toBe(true);

    await setBookLayout(bench.services, p1, result.bookId, 'portrait');
    await bench.drain();
    await reillustrateBook(bench.services, result.bookId);
    const book = await books.using(bench.db).require(result.bookId);
    expect(book).toMatchObject({ layoutId: 'portrait', print: null });
    expect((await artPages(result.bookId)).every((p) => p.printArt === null)).toBe(true);
  });

  it('prints the copies: the render source uses them for their template only', async () => {
    const result = await makeBook();
    await setBookLayout(bench.services, p1, result.bookId, 'portrait');
    await bench.drain();
    const { loadBookPrintSource } = await import('../../print/jobs');
    const copies = await loadBookPrintSource(bench.db, result.bookId, 'portrait');
    const screen = await loadBookPrintSource(bench.db, result.bookId, 'square');
    const cover = copies.pages.find((p) => p.kind === 'cover')!;
    expect(cover.artUrl).toMatch(/\/print\/portrait\//);
    expect(screen.pages.find((p) => p.kind === 'cover')!.artUrl).toMatch(/\/pages\//);
  });

  it('refuses unknown templates, unfinished or locked books, and other families', async () => {
    const result = await createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'water' });
    await expect(setBookLayout(bench.services, p1, result.bookId, 'nope')).rejects.toMatchObject({ status: 404, code: 'LAYOUT_NOT_FOUND' });
    await expect(setBookLayout(bench.services, p1, result.bookId, 'square')).rejects.toMatchObject({ status: 409, code: 'BOOK_NOT_FINISHED' });
    await bench.drain();
    await expect(setBookLayout(bench.services, p2, result.bookId, 'square')).rejects.toMatchObject({ status: 403 });
    await lock(result.bookId);
    await expect(setBookLayout(bench.services, p1, result.bookId, 'square')).rejects.toMatchObject({ status: 409, code: 'BOOK_LOCKED' });
  });
});

describe('TEST_MODE', () => {
  it('runs the whole pipeline on fixtures without calling AI or TTS', async () => {
    bench.testMode.on = true;
    const result = await makeBook();
    expect(bench.ai.generateText).not.toHaveBeenCalled();
    expect(bench.ai.generateImage).not.toHaveBeenCalled();
    expect(bench.ai.call).not.toHaveBeenCalled();
    expect(bench.tts).not.toHaveBeenCalled();

    const book = await books.using(bench.db).require(result.bookId);
    expect(book).toMatchObject({ status: 'ready', art: { total: 14, done: 14, failed: 0 } });
    const pages = await bookPages.using(bench.db).of(result.bookId).where({});
    expect(pages.filter((p) => p.kind !== 'title' && p.kind !== 'end').every((p) => p.artUrl === TEST_MODE_IMAGE_DATA_URL)).toBe(true);
    const words = await manuscriptPages.using(bench.db).of(result.manuscriptId).where({});
    expect(words).toHaveLength(12);
    expect(words.every((p) => p.narrationUrl === TEST_MODE_AUDIO_DATA_URL && !p.text.includes('$$'))).toBe(true);
    const sheets = await castSheets.using(bench.db).of(result.bookId).where({});
    expect(sheets.every((s) => s.imageUrl === TEST_MODE_IMAGE_DATA_URL)).toBe(true);
  });
});

describe('personal Styles (ps_…)', () => {
  const readyStyle = (ownerUid: string, extra: Record<string, unknown> = {}) => ({
    ownerUid,
    name: 'Our crayons',
    status: 'ready',
    stylePrompt: 'thick wax crayon on rough paper',
    sampleImageUrl: null,
    images: [
      {
        id: 'i1',
        url: 'gs://bucket/users/p1/styles/ps_mine/i1.png',
        storagePath: 'users/p1/styles/ps_mine/i1.png',
        source: { sourceUrl: null, licence: 'own-work', rightsHolder: null, attribution: null, notes: null },
        attestation: { textVersion: 'ps-attest-v1', origin: 'made-it', uid: ownerUid },
      },
    ],
    ...extra,
  });

  it("draws a family's Book from its own ready Style and its references", async () => {
    await bench.db.collection('personalStyles').doc('ps_mine').set(readyStyle('p1'));
    const result = await makeBook({ styleId: 'ps_mine' });
    expect((await books.using(bench.db).require(result.bookId)).status).toBe('ready');
    expect(bench.fetched).toContain('gs://bucket/users/p1/styles/ps_mine/i1.png');
    expect(bench.fetched).not.toContain('https://img.test/style-1.png');
  });

  it("refuses another family's Style as not found, even for an admin acting for this family", async () => {
    await bench.db.collection('personalStyles').doc('ps_theirs').set(readyStyle('p2'));
    await expect(createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'ps_theirs' })).rejects.toMatchObject({ status: 404, code: 'STYLE_NOT_FOUND' });
    await expect(createBook(bench.services, user('a1', { isAdmin: true }), { storyId: 's1', formId: 'picture', styleId: 'ps_theirs' })).rejects.toMatchObject({ code: 'STYLE_NOT_FOUND' });
    expect(await ledgerUsed('p1')).toBe(0);
  });

  it('refuses a Style that is not ready, suspended or deleted, with the reason', async () => {
    const cases: Array<[Record<string, unknown>, string, number]> = [
      [{ status: 'checking' }, 'STYLE_NOT_READY', 409],
      [{ status: 'ready', stylePrompt: null }, 'STYLE_NOT_READY', 409],
      [{ status: 'suspended' }, 'STYLE_SUSPENDED', 409],
      [{ status: 'deleted' }, 'STYLE_DELETED', 409],
      [{ status: 'rejected' }, 'STYLE_NOT_FOUND', 404],
    ];
    for (const [extra, code, status] of cases) {
      await bench.db.collection('personalStyles').doc('ps_mine').set(readyStyle('p1', extra));
      await expect(createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'ps_mine' })).rejects.toMatchObject({ code, status });
    }
    expect(await ledgerUsed('p1')).toBe(0);
  });

  it('stops drawing when the Style is suspended after the Book was made, and refuses a page retry', async () => {
    await bench.db.collection('personalStyles').doc('ps_mine').set(readyStyle('p1'));
    const result = await createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'ps_mine' });
    await bench.db.collection('personalStyles').doc('ps_mine').set(readyStyle('p1', { status: 'suspended' }));
    await bench.drain();
    const failed = (await jobsOfKind('book.castSheet')).filter((job) => job.status === 'failed');
    expect(failed.length).toBeGreaterThan(0);
    expect(failed[0].error).toMatchObject({ code: 'STYLE_SUSPENDED' });
    await expect(retryPage(bench.services, p1, result.bookId, 3)).rejects.toMatchObject({ code: 'STYLE_SUSPENDED' });
  });

  it('never resolves a curated id to a personal Style, or a ps_ id to a curated one', async () => {
    await bench.db.collection('imageStyles').doc('ps_fake').set({ title: 'Planted', stylePrompt: 'x' });
    await expect(createBook(bench.services, p1, { storyId: 's1', formId: 'picture', styleId: 'ps_fake' })).rejects.toMatchObject({ code: 'STYLE_NOT_FOUND' });
  });
});

it('uses the parent reading preference for a new manuscript and preserves narration', async () => {
  const pilot = await import('../../reading-pilot');
  vi.spyOn(pilot, 'readingPilot').mockResolvedValueOnce(true);
  await bench.db.collection('children').doc('c1').update({ readingLevel: 'growing' });
  const book = await makeBook();
  expect(await manuscripts.using(bench.db).require(book.manuscriptId)).toMatchObject({
    readingLevel: 'growing', narration: { voiceId: 'voice-emma' },
  });
});

it('ignores a stored preference outside the pilot', async () => {
  const pilot = await import('../../reading-pilot');
  vi.spyOn(pilot, 'readingPilot').mockResolvedValueOnce(false);
  await bench.db.collection('children').doc('c1').update({ readingLevel: 'fluent' });
  const book = await makeBook();
  const manuscript = await manuscripts.using(bench.db).require(book.manuscriptId);
  expect(manuscript.readingLevel).not.toBe('fluent');
  expect(manuscript.length).toBe(12);
});

it('keeps the coach and dancers in the pilot art brief only on supported pages', async () => {
  bench.deps.readingPilot = async uid => uid === 'p1';
  const split = paginationResponse(12);
  split.pages[0].text = 'Emma danced with Coach Bodhi and the other dancers.';
  split.pages[1].text = 'They bowed together.';
  await bench.db.collection('stories').doc('s1').set(completeStory({
    text: split.pages.map(p => p.text).join(' '), castIds: ['ch1'],
  }));
  const supportingFigures = ['Coach Bodhi', 'the other dancers', 'a pirate'].map(label => ({
    label, appearance: 'in purple',
    appearances: [
      {pageNumber: 1, evidence: 'Emma danced with Coach Bodhi', action: 'dancing'},
      {pageNumber: 2, evidence: 'They bowed together', action: 'bowing'},
      {pageNumber: 3, evidence: 'They bowed together', action: 'bowing'},
    ],
  }));
  bench.ai.generateText.mockResolvedValueOnce({output: split})
    .mockResolvedValueOnce({output: {...continuityResponse(12), supportingFigures}});
  const result = await makeBook();
  const pages = await manuscriptPages.using(bench.db).of(result.manuscriptId).where({});
  expect(pages.filter(p => p.scene.supportingFigures?.length)).toHaveLength(2);
  const prompts = bench.ai.generateImage.mock.calls.filter(([o]) => o.flowName === 'book.pageArt')
    .map(([o]) => JSON.stringify(o.prompt)).filter(text => text.includes('Coach Bodhi'));
  expect(prompts).toHaveLength(2);
  for (const prompt of prompts) {
    expect(prompt).toContain('Emma');
    expect(prompt).toContain('the other dancers');
    expect(prompt).not.toContain('a pirate');
    expect(prompt).not.toContain('EXACTLY 2 characters');
  }
});
