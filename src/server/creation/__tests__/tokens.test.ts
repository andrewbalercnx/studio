import { describe, expect, it } from 'vitest';
import { castToken, extractCastIds, normalizeModelText, renderCastTokens, toCastTokenPrompt, tokenizeNames } from '../tokens';

const known: Record<string, string> = { c1: 'c1', Emma: 'c1', childId: 'c1', abcdefghijklmnop123: 'ch9' };
const resolve = (raw: string) => known[raw] ?? null;

describe('cast tokens', () => {
  it('extracts castIds in order of first appearance', () => {
    expect(extractCastIds('[[cast:b]] and [[cast:a]] then [[cast:b]]')).toEqual(['b', 'a']);
    expect(extractCastIds(null)).toEqual([]);
  });

  it('renders names, unknown ids as "a friend"', () => {
    expect(renderCastTokens('[[cast:c1]] met [[cast:zz]].', (id) => (id === 'c1' ? 'Emma' : null))).toBe('Emma met a friend.');
  });

  it("normalises every token form a model emits; never keeps an unknown id", () => {
    expect(normalizeModelText('$$c1$$ and $$Emma$$ and [[cast:c1]] and $abcdefghijklmnop123$', resolve)).toBe(
      '[[cast:c1]] and [[cast:c1]] and [[cast:c1]] and [[cast:ch9]]'
    );
    expect(normalizeModelText('$$childId$$ met $$Bramble$$ and $$zzzzzzzzzzzzzzzzzz9$$', resolve)).toBe('[[cast:c1]] met Bramble and a friend');
    expect(normalizeModelText('costs $5 and $10', resolve)).toBe('costs $5 and $10');
  });

  it('puts tokens back where names were written, whole words only, never inside a token', () => {
    const people = [
      { castId: 'c1', displayName: 'Emma' },
      { castId: 'c2', displayName: 'Emma Rose' },
    ];
    expect(tokenizeNames('Emma Rose and Emma met Emmaline. [[cast:c1]]', people)).toBe('[[cast:c2]] and [[cast:c1]] met Emmaline. [[cast:c1]]');
  });

  it('rewrites curated $$id$$ instructions to cast tokens', () => {
    expect(toCastTokenPrompt('Use $$id$$ placeholders, e.g. "$$abc123$$". Hero: $$CHILD_ID_PLACEHOLDER$$. Price $5.')).toBe(
      `Use ${castToken('id')} placeholders, e.g. "${castToken('abc123')}". Hero: ${castToken('CHILD_ID_PLACEHOLDER')}. Price $5.`
    );
  });
});

describe('model text hygiene', () => {
  it('turns literal \\n and \\" from a model into a paragraph break and a quote', () => {
    expect(normalizeModelText('One.\\n\\nTwo said \\"hi\\".', resolve)).toBe('One.\n\nTwo said "hi".');
  });

  it('a made-up id with a name in it becomes the name, never a roster id', () => {
    // dance-debut test 2026-12-18: the storyteller wrote its invented bandmates as [[cast:new_char_marta]].
    expect(normalizeModelText('[[cast:new_char_marta]] and [[cast:teacher_yara]] met [[cast:c1]].', resolve)).toBe(
      'Marta and Teacher Yara met [[cast:c1]].'
    );
    expect(normalizeModelText('[[cast:evp_31bc81320eda4d861784]] and [[cast:new_char_2]] waved.', resolve)).toBe('A friend and a friend waved.');
  });

  it('"a friend" starting a sentence is capitalised', () => {
    expect(normalizeModelText('$$zzzzzzzzzzzzzzzzzz$$ waved. Then $$zzzzzzzzzzzzzzzzzz$$ ran.', resolve)).toBe('A friend waved. Then a friend ran.');
    expect(renderCastTokens('Hi.\n[[cast:zz]] came.', () => null)).toBe('Hi.\nA friend came.');
  });

  it('a long id with its prefix dropped resolves to the one roster id it ends', async () => {
    const { tokenResolver } = await import('../context');
    const person = (castId: string, displayName: string) => ({ castId, displayName }) as never;
    const ctx = { roster: [person('evp_bbadc32e843c5e252439', 'Captain Gull'), person('c1', 'Emma')], hero: person('c1', 'Emma') };
    expect(tokenResolver(ctx)('bbadc32e843c5e252439')).toBe('evp_bbadc32e843c5e252439');
    expect(tokenResolver(ctx)('252439')).toBeNull(); // too short to be sure
    expect(tokenResolver(ctx)('evp_evp_bbadc32e843c5e252439')).toBe('evp_bbadc32e843c5e252439'); // prefix doubled
  });
});
