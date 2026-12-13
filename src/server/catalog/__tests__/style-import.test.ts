import { describe, expect, it } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import { FakeFirestore } from '../../testing/fake-firestore';
import { importStyle, importStyleBodySchema } from '../style-import';

const body = (images = 2) =>
  importStyleBodySchema.parse({
    styleId: 'pd-woodblock',
    title: 'Japanese Woodblock',
    description: 'Bold outlines and flat colour.',
    stylePrompt: 'flat colour woodblock print',
    sampleDescription: 'A child flying a kite',
    ageFrom: 4,
    ageTo: 8,
    images: Array.from({ length: images }, (_, i) => ({
      imageUrl: `https://museum.test/img${i}.jpg`,
      source: { sourceUrl: `https://museum.test/art/${i}`, licence: 'cc0', rightsHolder: 'Museum' },
    })),
  });

function deps(fake: FakeFirestore) {
  const stored: string[] = [];
  return {
    stored,
    deps: {
      db: fake as unknown as Firestore,
      fetchImage: async () => ({ buffer: Buffer.from('jpeg'), mimeType: 'image/jpeg' }),
      storeImage: async (path: string) => {
        stored.push(path);
        return `https://storage.test/${path}`;
      },
      now: () => new Date('2026-12-12T00:00:00Z'),
    },
  };
}

describe('importStyle', () => {
  it('creates the Style with stored references and cleared sources', async () => {
    const fake = new FakeFirestore();
    const { deps: d, stored } = deps(fake);
    const result = await importStyle(d, body(), 'internal-import');
    expect(stored).toHaveLength(2);
    expect(stored[0]).toMatch(/^imageStyles\/pd-woodblock\/examples\/.+\.jpg$/);
    expect(result.exampleImages.map((i) => i.provenanceStatus)).toEqual(['cleared', 'cleared']);
    const doc = (await fake.collection('imageStyles').doc('pd-woodblock').get()).data();
    expect(doc).toMatchObject({ title: 'Japanese Woodblock', ageRange: '4-8', sampleImageUrl: null, preferred: false });
    expect((doc?.exampleImages as Array<{ source: unknown }>)[0].source).toMatchObject({ licence: 'cc0', sourceUrl: 'https://museum.test/art/0', recordedBy: 'internal-import' });
  });

  it('refuses a styleId that exists, and more than five references', async () => {
    const fake = new FakeFirestore();
    const { deps: d } = deps(fake);
    await importStyle(d, body(), 'x');
    await expect(importStyle(d, body(), 'x')).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(() => body(6)).toThrow();
  });

  it('reports which image could not be fetched and writes nothing', async () => {
    const fake = new FakeFirestore();
    const { deps: d } = deps(fake);
    d.fetchImage = async () => {
      throw new Error('HTTP 404');
    };
    await expect(importStyle(d, body(), 'x')).rejects.toThrow('Image 1 could not be fetched: HTTP 404');
    expect((await fake.collection('imageStyles').doc('pd-woodblock').get()).exists).toBe(false);
  });

  it('takes the file itself as a data URL when given one, and needs its source page', async () => {
    const fake = new FakeFirestore();
    const { deps: d, stored } = deps(fake);
    d.fetchImage = async () => {
      throw new Error('should not fetch');
    };
    const b = body(1);
    const data = `data:image/png;base64,${Buffer.from('png').toString('base64')}`;
    const parsed = importStyleBodySchema.parse({ ...b, images: [{ imageData: data, source: b.images[0].source }] });
    await importStyle(d, parsed, 'x');
    expect(stored[0]).toMatch(/\.png$/);
    expect(() => importStyleBodySchema.parse({ ...b, images: [{ imageData: data, source: { licence: 'cc0' } }] })).toThrow();
    expect(() => importStyleBodySchema.parse({ ...b, images: [{ source: b.images[0].source }] })).toThrow();
  });
});
