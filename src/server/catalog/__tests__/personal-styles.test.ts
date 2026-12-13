import { describe, expect, it } from 'vitest';
import {
  CURRENT_ATTESTATION_VERSION,
  isPersonalStyleId,
  newPersonalStyleId,
  personalImageRightsInputSchema,
  personalStyleFromDocument,
  personalStyleImagePath,
  personalStyleRefusal,
  rightsRecordFor,
  usableImages,
} from '../personal-styles';

const rights = (extra: Record<string, unknown> = {}) => ({ origin: 'made-it', attestationVersion: CURRENT_ATTESTATION_VERSION, attested: true, ...extra });

describe('personal Style ids and paths', () => {
  it('prefixes ids with ps_ and keeps files under the family folder', () => {
    const id = newPersonalStyleId();
    expect(isPersonalStyleId(id)).toBe(true);
    expect(isPersonalStyleId('pd-retro-space-age')).toBe(false);
    expect(personalStyleImagePath('p1', id, 'i1', 'png')).toBe(`users/p1/styles/${id}/i1.png`);
  });
});

describe('the rights record each picture needs', () => {
  it('accepts the four answers and records each as a licence', () => {
    const at = new Date('2026-12-13T12:00:00Z');
    const expected = { 'made-it': 'own-work', permission: 'licensed', 'bought-licence': 'licensed', 'out-of-copyright': 'public-domain' } as const;
    for (const [origin, licence] of Object.entries(expected)) {
      const input = personalImageRightsInputSchema.parse(rights({ origin, source: { sourceUrl: 'https://example.com/a' } }));
      const record = rightsRecordFor(input, 'p1', at);
      expect(record.source).toMatchObject({ licence, sourceUrl: 'https://example.com/a', recordedBy: 'p1' });
      expect(record.attestation).toEqual({ textVersion: CURRENT_ATTESTATION_VERSION, origin, uid: 'p1', acceptedAt: at });
    }
  });

  it('refuses "found it online", an unticked statement and an old statement version', () => {
    expect(personalImageRightsInputSchema.safeParse(rights({ origin: 'found-online' })).success).toBe(false);
    expect(personalImageRightsInputSchema.safeParse(rights({ attested: false })).success).toBe(false);
    expect(personalImageRightsInputSchema.safeParse(rights({ attestationVersion: 'ps-attest-old' })).success).toBe(false);
    expect(personalImageRightsInputSchema.safeParse(rights({ source: { sourceUrl: 'javascript:alert(1)' } })).success).toBe(false);
  });
});

describe('reading a personal Style', () => {
  const image = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    url: `gs://b/users/p1/styles/ps_a/${id}.png`,
    storagePath: `users/p1/styles/ps_a/${id}.png`,
    source: { licence: 'own-work' },
    attestation: { textVersion: CURRENT_ATTESTATION_VERSION, origin: 'made-it', uid: 'p1' },
    ...extra,
  });

  it('drops pictures without a rights record, and held or rejected ones are never sent', () => {
    const style = personalStyleFromDocument('ps_a', {
      ownerUid: 'p1',
      status: 'ready',
      stylePrompt: 'crayon',
      images: [image('i1'), image('i2', { attestation: undefined }), image('i3', { source: null }), image('i4', { check: { verdict: 'hold' } }), image('i5', { check: { verdict: 'pass' } })],
    })!;
    expect(style.images.map((i) => i.id)).toEqual(['i1', 'i4', 'i5']);
    expect(usableImages(style)).toEqual(['gs://b/users/p1/styles/ps_a/i1.png', 'gs://b/users/p1/styles/ps_a/i5.png']);
  });

  it('answers not found for another family and gives the reason to the owner', () => {
    const style = personalStyleFromDocument('ps_a', { ownerUid: 'p1', status: 'ready', stylePrompt: 'crayon', images: [image('i1')] });
    expect(personalStyleRefusal(style, 'p1')).toBeNull();
    expect(personalStyleRefusal(style, 'p2')).toBe('STYLE_NOT_FOUND');
    expect(personalStyleRefusal(style, null)).toBe('STYLE_NOT_FOUND');
    expect(personalStyleRefusal(null, 'p1')).toBe('STYLE_NOT_FOUND');
    expect(personalStyleRefusal({ ...style!, status: 'held' }, 'p1')).toBe('STYLE_NOT_READY');
    expect(personalStyleRefusal({ ...style!, images: [] }, 'p1')).toBe('STYLE_NOT_READY');
    expect(personalStyleFromDocument('ps_b', { status: 'ready' })).toBeNull();
  });
});
