import { describe, expect, it } from 'vitest';
import { CHARACTER_NAMES, NAMES_PER_STORY, storyNames } from '../names';

describe('names for made-up characters', () => {
  it('gives each story its own stable list, never a family name', () => {
    const first = storyNames('story_a', []);
    expect(first).toHaveLength(NAMES_PER_STORY);
    expect(storyNames('story_a', [])).toEqual(first);
    expect(storyNames('story_b', [])).not.toEqual(first);
    const family = [first[0], first[1].toUpperCase()];
    const without = storyNames('story_a', family);
    expect(without).not.toContain(first[0]);
    expect(without).not.toContain(first[1]);
    expect(without).toHaveLength(NAMES_PER_STORY);
  });

  it('spreads names across stories rather than favouring a few', () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 200; i += 1) for (const name of storyNames(`story_${i}`, [])) counts.set(name, (counts.get(name) ?? 0) + 1);
    // 200 stories x 8 names over the pool: no name is in more than a quarter of stories.
    expect(Math.max(...counts.values())).toBeLessThan(50);
    expect(counts.size).toBeGreaterThan(CHARACTER_NAMES.length * 0.9);
    expect(CHARACTER_NAMES).not.toContain('Barnaby');
  });
});

describe('character name pool', () => {
  it('has no name of a well-known film character', () => {
    for (const name of ['Rumi', 'Mira', 'Zoey', 'Elsa', 'Moana', 'Bluey']) expect(CHARACTER_NAMES).not.toContain(name);
  });

  it('has no duplicates', () => {
    expect(new Set(CHARACTER_NAMES).size).toBe(CHARACTER_NAMES.length);
  });
});
