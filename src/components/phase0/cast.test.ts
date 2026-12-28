import { expect, it } from 'vitest';
import type { StoryDoc } from '@/lib/stories/types';
import { visibleCompanions } from './cast';

const cast: StoryDoc['cast'] = [
  { castId: 'hero', role: 'hero', addedBy: 'setup', ref: { kind: 'child', id: 'hero' } },
  { castId: 'sis', role: 'supporting', addedBy: 'setup', ref: { kind: 'child', id: 'sis' } },
  { castId: 'owl', role: 'supporting', addedBy: 'child', ref: { kind: 'character', id: 'owl' } },
  { castId: 'pip', role: 'supporting', addedBy: 'ai', ref: { kind: 'character', id: 'pip' } },
];
const turns = [
  { index: 2, kind: 'prompt', addedCast: ['owl', 'pip'], introducedCast: ['pip'] },
] satisfies Parameters<typeof visibleCompanions>[1];
const companions = (index:number, met:string[] = []) =>
  visibleCompanions(cast, turns, new Set(met), index).map(person => person.id);

it('keeps the hero separate and hides arrivals during the previous choice animation', () => {
  expect(companions(1)).toEqual(['sis']);
});
it('keeps new characters hidden until their introduction is acknowledged', () => {
  expect(companions(2)).toEqual(['sis', 'owl']);
  expect(companions(2, ['pip'])).toEqual(['owl', 'pip']);
});
it('restores the two newest companions on a later turn', () => {
  expect(companions(4)).toEqual(['owl', 'pip']);
});
it('handles missing cast metadata and independently arriving snapshots', () => {
  expect(visibleCompanions(undefined, [], new Set(), 2)).toEqual([]);
  expect(visibleCompanions(cast, [], new Set(), 2)).toEqual([cast[1].ref]);
});
