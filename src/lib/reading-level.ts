// Map language preferences onto the existing reading targets, never the child's age.
export const levels = ['together', 'first', 'growing', 'confident', 'fluent'] as const;
export type Level = typeof levels[number];
const targets = { together: 4, first: 6, growing: 8, confident: 10, fluent: 12 };
export function validLevel(value: unknown): Level | null {
  return levels.find(level => level === value) ?? null;
}
export function readingAge(value: unknown, age: number | null) {
  const level = validLevel(value);
  return level ? targets[level] : age;
}
