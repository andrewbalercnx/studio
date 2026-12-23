import { describe, expect, it } from 'vitest';
import { FieldValue } from 'firebase-admin/firestore';
import { hidePatch } from '../../../../scripts/hide-abandoned-stories.mjs';

describe('hide-abandoned-stories hidePatch', () => {
  const now = new Date('2026-12-23T00:00:00Z');

  it('turns an abandoned Story into a hidden one the child can carry on', () => {
    const at = new Date('2026-12-01T00:00:00Z');
    expect(hidePatch({ status: 'abandoned', abandonedAt: at, pendingTurn: { idempotencyKey: 'k' } }, now)).toEqual({
      abandonedAt: FieldValue.delete(),
      status: 'creating',
      pendingTurn: null,
      hiddenAt: at,
    });
    expect(hidePatch({ status: 'abandoned' }, now)).toMatchObject({ hiddenAt: now });
  });

  it('only drops the old field from other Stories, and leaves clean ones alone', () => {
    expect(hidePatch({ status: 'complete', abandonedAt: null }, now)).toEqual({ abandonedAt: FieldValue.delete() });
    expect(hidePatch({ status: 'complete' }, now)).toBeNull();
    expect(hidePatch({ status: 'creating', hiddenAt: now }, now)).toBeNull();
  });
});
