import { describe, expect, it } from 'vitest';
import { imageSourceInputSchema, provenanceStatus, readImageSource } from '@/lib/image-provenance';
import { auditStyles } from '@/server/catalog/style-provenance';

const src = (fields: Record<string, unknown>) => readImageSource({ licence: 'unknown', ...fields });

describe('provenanceStatus', () => {
  it('is missing when nothing was recorded', () => {
    expect(provenanceStatus(null)).toBe('missing');
    expect(provenanceStatus(readImageSource(undefined))).toBe('missing');
    expect(provenanceStatus(src({}))).toBe('missing');
  });

  it('is unverified when the source is known but the licence is not', () => {
    expect(provenanceStatus(src({ sourceUrl: 'https://example.com/a.jpg' }))).toBe('unverified');
  });

  it('is restricted for non-commercial and all-rights-reserved licences', () => {
    expect(provenanceStatus(src({ sourceUrl: 'https://x.test', licence: 'cc-by-nc', attribution: 'X' }))).toBe('restricted');
    expect(provenanceStatus(src({ licence: 'all-rights-reserved' }))).toBe('restricted');
  });

  it('needs a credit line for CC BY and a source page unless own work', () => {
    expect(provenanceStatus(src({ sourceUrl: 'https://x.test', licence: 'cc-by' }))).toBe('unverified');
    expect(provenanceStatus(src({ sourceUrl: 'https://x.test', licence: 'cc-by', attribution: 'Photo by X, CC BY 4.0' }))).toBe('cleared');
    expect(provenanceStatus(src({ licence: 'public-domain', rightsHolder: 'Museum' }))).toBe('unverified');
    expect(provenanceStatus(src({ licence: 'own-work' }))).toBe('cleared');
    expect(provenanceStatus(src({ sourceUrl: 'https://x.test', licence: 'public-domain' }))).toBe('cleared');
  });

  it('treats an unrecognised stored licence as unknown', () => {
    expect(readImageSource({ licence: 'mit', sourceUrl: 'https://x.test' })?.licence).toBe('unknown');
  });
});

describe('imageSourceInputSchema', () => {
  it('rejects non-http source URLs and blanks empty text', () => {
    expect(imageSourceInputSchema.safeParse({ sourceUrl: 'javascript:alert(1)' }).success).toBe(false);
    const parsed = imageSourceInputSchema.parse({ sourceUrl: '  ', notes: '' });
    expect(parsed).toEqual({ sourceUrl: null, licence: 'unknown', rightsHolder: null, attribution: null, notes: null });
  });
});

describe('auditStyles', () => {
  it('counts per style and overall, worst styles and images first', () => {
    const audit = auditStyles([
      {
        id: 'clean',
        data: {
          title: 'Clean',
          exampleImages: [{ id: 'c1', url: 'u', source: { sourceUrl: 'https://x.test', licence: 'cc0' } }],
        },
      },
      {
        id: 'messy',
        data: {
          title: 'Messy',
          exampleImages: [
            { id: 'm1', url: 'u', source: { sourceUrl: 'https://x.test', licence: 'cc0' } },
            { id: 'm2', url: 'u' },
            { id: 'bad' },
          ],
        },
      },
      { id: 'none', data: { title: 'None' } },
    ]);
    expect(audit.summary).toEqual({ total: 3, missing: 1, unverified: 0, restricted: 0, cleared: 2 });
    expect(audit.styles.map((s) => s.styleId)).toEqual(['messy', 'clean', 'none']);
    expect(audit.styles[0].images.map((i) => i.id)).toEqual(['m2', 'm1']);
  });
});
