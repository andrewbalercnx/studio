import { describe, expect, it } from 'vitest';
import { storyRuleLines, TODDLER_FOOD_RULE, type CastPerson, type StoryContext } from '../context';
import { reviewPrompt, revisePrompt, storyTypeRules } from '../engines/review';
import type { StoryTypeConfig } from '../story-types';

const poppy = {
  castId: 'poppy',
  ref: { kind: 'child', id: 'poppy' },
  displayName: 'Poppy',
  pronouns: 'she/her',
  dislikes: [],
  likes: [],
  isHero: true,
  age: 2,
} as unknown as CastPerson;

const christmas = {
  storyTypeId: 'christmas-family',
  name: 'Christmas With My Family',
  shortDescription: 'A cosy Christmas Day at home with the child\'s own family.',
  status: 'draft',
  ageFrom: 2,
  ageTo: 4,
  arcSteps: [],
  promptConfig: { behaviorRules: ['The only food the child eats is soft banana slices'] },
} as unknown as StoryTypeConfig;

function ctx(childAge: number | null, storyType: StoryTypeConfig | null = null): StoryContext {
  return { storyId: 's1', hero: poppy, roster: [poppy], cast: [poppy], castMembers: [], childAge, storyType } as unknown as StoryContext;
}

describe('toddler choking rule (2026-12-16: the review put back "sweeties" and "grapes" for a two-year-old)', () => {
  it('rides with every write and rewrite for a child under 4', () => {
    expect(storyRuleLines(ctx(2), 'write')).toContain(TODDLER_FOOD_RULE);
    expect(storyRuleLines(ctx(3), 'rewrite')).toContain(TODDLER_FOOD_RULE);
  });

  it('is left out from 4 up, and when the age is unknown', () => {
    expect(storyRuleLines(ctx(4), 'write')).not.toContain(TODDLER_FOOD_RULE);
    expect(storyRuleLines(ctx(null), 'write')).not.toContain(TODDLER_FOOD_RULE);
  });
});

describe('the review and revision read the story type rules', () => {
  it('the reviewer sees the story type rules and is told a safe swap counts as in the story', () => {
    const prompt = reviewPrompt(ctx(2, christmas), ['sweeties'], 'Mummy gives [[cast:poppy]] banana slices.');
    expect(prompt).toContain('**STORY TYPE RULES (Christmas With My Family:');
    expect(prompt).toContain('- The only food the child eats is soft banana slices');
    expect(prompt).toContain('a safe swap for something the rules forbid');
    expect(prompt).toContain('Never put it back');
  });

  it('the revision keeps to the story type rules', () => {
    const prompt = revisePrompt(ctx(2, christmas), 'Mummy gives [[cast:poppy]] banana slices.', { missing: [], lookalikes: [], leaks: ['stand-in'], family: [] });
    expect(prompt).toContain('- The only food the child eats is soft banana slices');
    expect(prompt).toContain('Nothing these rules forbid goes into the story');
  });

  it('a story without a story type adds no story type block', () => {
    expect(storyTypeRules(ctx(6))).toBe('');
    expect(reviewPrompt(ctx(6), [], 'A story.')).not.toContain('STORY TYPE RULES');
  });
});

it('changes language while preserving the actual age for safety', () => {
  const child = ctx(2);
  child.hero = { ...child.hero, readingLevel: 'confident' };
  for (const pass of ['write', 'rewrite'] as const) {
    const rules = storyRuleLines(child, pass);
    expect(rules).toContain('About 12 words per sentence');
    expect(rules).toContain(TODDLER_FOOD_RULE);
    expect(rules).not.toContain('10-year-old');
  }
});
