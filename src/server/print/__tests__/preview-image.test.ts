import { afterEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { fetchPreviewImage, PREVIEW_IMAGE_MAX_PX } from '../index';

afterEach(() => vi.unstubAllGlobals());

describe('preview pictures', () => {
  it('scales a print-size picture down to screen size as JPEG', async () => {
    const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#3366aa' } }).png().toBuffer();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array(big))));
    const image = await fetchPreviewImage('https://art/page-1');
    expect(image?.type).toBe('jpeg');
    const meta = await sharp(image!.bytes).metadata();
    expect([meta.width, meta.height]).toEqual([PREVIEW_IMAGE_MAX_PX, 1350]);
    expect(image!.bytes.length).toBeLessThan(big.length);
  });

  it('gives null when the picture cannot be fetched', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('gone', { status: 404 })));
    expect(await fetchPreviewImage('https://art/missing')).toBeNull();
  });
});
