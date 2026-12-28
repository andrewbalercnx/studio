import { expect, it } from 'vitest';
import { destination, storySetting } from './story-setting';

const turns = [
  { index: 3, role: 'child', kind: 'input', inputDisplay: 'Explore the woods!' },
  { index: 1, role: 'child', kind: 'input', inputDisplay: 'A castle' },
  { index: 4, role: 'ai', kind: 'prompt', inputDisplay: 'castle' },
  { index: 5, role: 'child', kind: 'input', inputDisplay: 'Sing along' },
] as const;

it('restores the last confirmed setting even with unordered snapshots', () => {
  expect(storySetting(turns)).toBe('forest');
  expect(storySetting(turns, 2)).toBe('castle');
  expect(storySetting(turns, 0)).toBeUndefined();
});

it('leaves ambiguous or unrelated text alone', () => {
  for (const text of ['castle or forest', 'Sandcastle', 'Do not enter the woods', '']) {
    expect(destination(text)).toBeUndefined();
  }
  expect(destination('Fly to the castle!')).toBe('castle');
});

it('restores committed destinations without guessing from alternatives or names', () => {
  const choices = ['Enter the cave', 'Cave or moon', 'Fly to the moon!', 'Moon Rabbit']
    .map((inputDisplay, index) => ({ ...turns[0], index, inputDisplay }));
  expect(storySetting(choices, 1)).toBe('cave');
  expect(storySetting(choices.reverse())).toBe('moon');
});
