import { describe, expect, it } from 'vitest';
import { agesWrittenFor, storyTypeWarnings } from '../story-type-warnings';

const doc = (over: Record<string, unknown> = {}, promptConfig: Record<string, unknown> = {}) =>
  ({
    ageFrom: 3,
    ageTo: 5,
    arcTemplate: { steps: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] },
    promptConfig: { roleDefinition: 'You tell a gentle story.', behaviorRules: [], storyBeatInstructions: 'One paragraph.', ...promptConfig },
    ...over,
  }) as unknown as Parameters<typeof storyTypeWarnings>[0];

describe('story type warnings', () => {
  it("a type that has the storyteller name its own characters is told to declare them", () => {
    const dance = doc(
      {},
      { behaviorRules: ['The bandmates and the tiger coach take their names from the story\'s list of names'] }
    );
    expect(storyTypeWarnings(dance)).toEqual([
      expect.stringMatching(/^Asks the storyteller to name or bring in characters of its own \("names from the story's list"\)\. Declare them in characters/),
    ]);
    const coach = doc({ arcTemplate: { steps: [{ id: 'a', label: 'A', guidance: 'Then introduce their dance coach: a tiger.' }] } });
    expect(storyTypeWarnings(coach)).toHaveLength(1);
    expect(storyTypeWarnings(doc({}, { roleDefinition: 'A new character takes a name the child gives.' }))).toEqual([]);
  });

  it('a clean, bounded, short type has none', () => {
    expect(storyTypeWarnings(doc())).toEqual([]);
  });

  it('finds the leftovers of the old engine and ages outside the band', () => {
    const legacy = doc(
      { ageFrom: null, ageTo: 8, arcTemplate: { steps: Array.from({ length: 7 }, (_, i) => ({ id: `s${i}`, label: `S${i}` })) } },
      { storyBeatInstructions: 'Use $$id$$ for each character. Read warmupData. Keep it easy to understand for a three- to five-year-old. Return JSON with storyContinuation.' }
    );
    const warnings = storyTypeWarnings(legacy);
    expect(warnings).toHaveLength(5);
    expect(warnings.join('\n')).toMatch(/placeholders[^]*output format[^]*warmupData[^]*lower age bound[^]*7 arc steps/);
    expect(storyTypeWarnings(doc({ ageFrom: 5, ageTo: 8 }, { roleDefinition: 'Write for a three- to five-year-old.' }))[0]).toBe(
      "Writes for age 3, outside its age band (5–8). The engine already sets the reading level from each child's own age."
    );
  });

  it('reads the ages a text writes for', () => {
    expect(agesWrittenFor('easy for a three- to five-year-old, or a 7 year old, not 12-year-olds')).toEqual([3, 5, 7, 12]);
    expect(agesWrittenFor('a story about years of old trees')).toEqual([]);
  });
});
