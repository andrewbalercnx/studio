import { expect, it } from 'vitest';
import { fitPageCount } from '../pagination';
import type { Cast } from '../cast';
import { oneStory } from '../story-fidelity';

const cast: Cast = { members: [], byId: new Map(), tokenMap: new Map() };
const page = (text: string) => ({ text, actors: [], scene: null });
const original = Array.from({length: 17}, (_, i) => page(`Step ${i+1} was tricky. The dancers clapped.`));
const source = original.map(p => p.text).join(' ');

it('fits 24 pages without restarting after page 17 or removing the refrain', () => {
  const cleaned = oneStory([...original, ...original.slice(0, 7)], source, cast);
  expect(cleaned).toEqual(original);
  const fitted = fitPageCount(cleaned!, 24);
  expect(fitted).toHaveLength(24);
  expect(fitted!.map(p => p.text).join(' ')).toBe(source);
});

it('rejects missing endings, skips accidental repeats and preserves deliberate ones', () => {
  expect(oneStory(original.slice(0, 16), source, cast)).toBeNull();
  expect(oneStory([original[0], ...original.slice(2)], source, cast)).toBeNull();
  expect(oneStory([original[0], ...original], source, cast)).toEqual(original);
  expect(oneStory([...original, ...original], source + ' ' + source, cast)).toHaveLength(34);
});
