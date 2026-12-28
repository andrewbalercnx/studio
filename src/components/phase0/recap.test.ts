import { expect, it } from 'vitest';
import { recapPages } from './recap';

const question = { index: 0, role: 'ai', kind: 'prompt', promptDisplay: 'Where?', inputDisplay: null } as const;
const answer = { index: 1, role: 'child', kind: 'input', promptDisplay: null, inputDisplay: 'A castle' } as const;

it('orders decisions, carries the scene forward and leaves missing prompts out', () => {
  const turns = [{ ...answer, index: 3, inputDisplay: 'Fly!' }, answer, question];
  expect(recapPages(turns)).toEqual([
    { index: 1, question: 'Where?', answer: 'A castle', place: 'castle' },
    { index: 3, question: undefined, answer: 'Fly!', place: 'castle' },
  ]);
  expect(turns[0].index).toBe(3);
});
it('handles a single decision and empty histories', () => {
  expect(recapPages([answer])).toHaveLength(1);
  expect(recapPages([question, { ...answer, inputDisplay: '  ' }])).toEqual([]);
  expect(recapPages([])).toEqual([]);
});
