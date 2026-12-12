import { describe, expect, it } from 'vitest';
import { formFromDocument, readerShape, resolveManuscriptShape } from '../forms';
import { artAspectRatio, contentPageCount, layoutFromDocuments, layoutSupports, physicalPageCount } from '../layouts';
import { styleFromDocument, styleReferencesFor } from '../styles';

describe('Form from storyOutputTypes', () => {
  it('gives picture books the 12/16/24 menu, defaulting from layoutHints', () => {
    const form = formFromDocument('pb', {
      name: 'Picture book',
      status: 'live',
      category: 'picture_book',
      ageRange: '3-6',
      layoutHints: { pageCount: 14, textDensity: 'very_low' },
      aiHints: { style: 'gentle', allowRhyme: true },
      paginationPrompt: '  Bounce.  ',
    })!;
    expect(form).toMatchObject({
      allowedLengths: [12, 16, 24],
      defaultLength: 12,
      defaultDensity: 'picture-led',
      readingLevel: '3-6',
      paginationPrompt: 'Bounce.',
      styleHint: 'gentle',
      rhymes: true,
    });
  });

  it('gives other categories a single length', () => {
    expect(formFromDocument('poem', { category: 'poem', layoutHints: { pageCount: 6 } })).toMatchObject({ allowedLengths: [6], defaultLength: 6 });
    expect(formFromDocument('colour', { category: 'coloring_pages' })).toMatchObject({ allowedLengths: [12], defaultLength: 12, defaultDensity: 'balanced' });
  });

  it('prefers target-shape fields when present', () => {
    const form = formFromDocument('f', { category: 'picture_book', allowedLengths: [24, 16], defaultLength: 24, densities: ['text-led'], defaultDensity: 'text-led' })!;
    expect(form).toMatchObject({ allowedLengths: [16, 24], defaultLength: 24, densities: ['text-led'], defaultDensity: 'text-led' });
    expect(resolveManuscriptShape(form, {})).toEqual({ ok: true, shape: { length: 24, density: 'text-led' } });
    expect(resolveManuscriptShape(form, { density: 'balanced' })).toMatchObject({ ok: false, field: 'density' });
    expect(resolveManuscriptShape(form, { length: 12 })).toMatchObject({ ok: false, field: 'length' });
  });
});

describe('readerShape: words per page by the reader\'s age', () => {
  const picture = formFromDocument('p', { category: 'picture_book', defaultLength: 16, defaultDensity: 'balanced' })!;

  it('keeps the Form\'s shape for young readers and unknown ages', () => {
    expect(readerShape(picture, 5, 400)).toBeNull();
    expect(readerShape(picture, null, 400)).toBeNull();
  });

  it('gives older readers text-led pages and fewer of them, never more than the default', () => {
    expect(readerShape(picture, 10, 800)).toEqual({ length: 12, density: 'text-led' }); // 800 / 60 ≈ 13
    expect(readerShape(picture, 7, 700)).toEqual({ length: 16, density: 'text-led' }); // 700 / 45 ≈ 16
    expect(readerShape(picture, 12, 3000)).toEqual({ length: 16, density: 'text-led' }); // capped at the default
  });

  it('keeps the Form\'s density when it has no text-led option, and the caller still wins', () => {
    const balancedOnly = formFromDocument('b', { category: 'picture_book', densities: ['balanced'], defaultLength: 16 })!;
    expect(readerShape(balancedOnly, 10, 800)).toEqual({ length: 12, density: 'balanced' });
    const preferred = readerShape(picture, 10, 800);
    expect(resolveManuscriptShape(picture, { length: 24 }, preferred)).toEqual({ ok: true, shape: { length: 24, density: 'text-led' } });
  });
});

describe('Style from imageStyles', () => {
  it('keeps only ready scene references and orders references like today', () => {
    const style = styleFromDocument('w', {
      title: 'Water',
      stylePrompt: 'soft',
      exampleImages: [{ url: 'a' }, { url: 'b' }],
      sampleImageUrl: 's',
      sceneExemplars: { 'indoor-day': { imageUrl: 'i', status: 'ready' }, 'outdoor-day': { imageUrl: 'o', status: 'generating' } },
    })!;
    expect(styleReferencesFor(style, 'indoor-day')).toEqual(['i']);
    expect(styleReferencesFor(style, 'outdoor-day')).toEqual(['a', 'b']);
    expect(styleReferencesFor({ ...style, exampleImages: [] }, null)).toEqual(['s']);
    expect(styleFromDocument('x', { title: 'No prompt' })).toBeNull();
  });
});

describe('Layout from printLayouts', () => {
  it('pads to the page rules (ADR-0011: 12 and 16 → 24, 24 → 28)', () => {
    const rules = { minPages: 24, maxPages: 0, pageMultiple: 4 as const };
    expect([12, 16, 24].map((n) => physicalPageCount(n, rules))).toEqual([24, 24, 28]);
  });

  it('supports a length only when the padded book fits', () => {
    const layout = layoutFromDocuments('l', { name: 'L', leafWidth: 10, leafHeight: 8, pageConstraints: { maxPages: 24, pageMultiple: 4 } });
    expect(layoutSupports(layout, 16, 'balanced')).toEqual({ ok: true });
    expect(layoutSupports(layout, 24, 'balanced')).toMatchObject({ ok: false });
    expect(layoutSupports({ ...layout, supportedDensities: ['picture-led'] }, 16, 'balanced')).toMatchObject({ ok: false });
    expect(artAspectRatio(layout)).toBe('5:4');
    // No layout = a screen Book: the portrait 4:5 default, not square.
    expect(artAspectRatio(null)).toBe('4:5');
  });

  it('draws page art at the template picture-region (imageBox) aspect, per page type', () => {
    // A portrait leaf whose inside picture box is landscape and whose cover is full-bleed.
    const layout = layoutFromDocuments('l', {
      name: 'L',
      leafWidth: 8,
      leafHeight: 10,
      insideLayout: { imageBox: { x: 1, y: 1, width: 6, height: 4 } }, // 1.5 → 3:2
      coverLayout: { imageBox: { x: 0, y: 0, width: 8, height: 10 } }, // 0.8 → 4:5 (full bleed)
      pageConstraints: { maxPages: 48, pageMultiple: 4 },
    });
    expect(layout.imageAspects).toEqual({ cover: 0.8, inside: 1.5, back: null });
    // Story pages use the inside imageBox, NOT the leaf (0.8 → would be 4:5).
    expect(artAspectRatio(layout, 'story')).toBe('3:2');
    expect(artAspectRatio(layout)).toBe('3:2'); // story is the default
    expect(artAspectRatio(layout, 'cover')).toBe('4:5');
    // The back cover has no box here, so it falls back to the leaf shape (0.8 → 4:5).
    expect(artAspectRatio(layout, 'back')).toBe('4:5');
  });

  it('counts two leaves per story page on a spread template', () => {
    const rules = { minPages: 24, maxPages: 48, pageMultiple: 4 as const };
    expect(contentPageCount(12, 2)).toBe(26);
    expect([12, 16, 24].map((n) => physicalPageCount(n, rules, 2))).toEqual([28, 36, 52]);
    const spread = layoutFromDocuments('s', { name: 'S', leafWidth: 8, leafHeight: 10, leavesPerSpread: 2, printProductId: 'p1', pageConstraints: { maxPages: 48, pageMultiple: 4 } });
    expect(spread).toMatchObject({ leavesPerSpread: 2, printProductId: 'p1' });
    expect(layoutSupports(spread, 16, 'balanced')).toEqual({ ok: true });
    expect(layoutSupports(spread, 24, 'balanced')).toMatchObject({ ok: false, reason: expect.stringContaining('52') });
  });

  it('pads to a page multiple of 2 when the product says so', () => {
    expect(physicalPageCount(13, { minPages: 0, maxPages: 0, pageMultiple: 2 })).toBe(16);
    expect(physicalPageCount(13, { minPages: 0, maxPages: 0, pageMultiple: 1 })).toBe(15);
  });
});
