import { describe, expect, it } from 'vitest';
import { fitWithin, MAX_PHOTO_EDGE } from './photo';

describe('fitWithin', () => {
  it('keeps a photo that already fits', () => {
    expect(fitWithin(1600, 1200)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(MAX_PHOTO_EDGE, 10)).toEqual({ width: MAX_PHOTO_EDGE, height: 10 });
  });

  it('shrinks a landscape phone photo to the long-side limit', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2048, height: 1536 });
  });

  it('shrinks a portrait phone photo by its height', () => {
    expect(fitWithin(3024, 4032)).toEqual({ width: 1536, height: 2048 });
  });

  it('takes another limit', () => {
    expect(fitWithin(1000, 500, 500)).toEqual({ width: 500, height: 250 });
  });
});
