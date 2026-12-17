import { describe, expect, it } from 'vitest';
import { needsKeep } from '../../../../scripts/keep-story-characters.mjs';

describe('keep-story-characters needsKeep', () => {
  it('marks existing story-made characters kept, and nothing else', () => {
    expect(needsKeep({ origin: 'story' })).toBe(true);
    expect(needsKeep({ origin: 'parent' })).toBe(false);
    expect(needsKeep({})).toBe(false);
    expect(needsKeep({ origin: 'story', deletedAt: new Date() })).toBe(false);
    expect(needsKeep({ origin: 'story', keep: 'declined' })).toBe(false);
    expect(needsKeep({ origin: 'story', keep: 'kept' })).toBe(false);
  });
});
