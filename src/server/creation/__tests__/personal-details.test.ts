import { describe, expect, it } from 'vitest';
import { findPersonalDetails, redactPersonalDetails, withoutPersonalDetails } from '../personal-details';

describe('personal details in typed input', () => {
  it.each([
    ['put my house in it, 14 Elm Road Leeds, my number is 07700 900123', 'put my house in it, [private detail], my number is [private detail]'],
    ["my school is St Mary's Primary in Bristol, put it in", 'my school is [private detail], put it in'],
    ['email me the story at ruby.smith2015@gmail.com', 'email me the story at [private detail]'],
    ['I live at 221b Baker Street London NW1 6XE', 'I live at [private detail]'],
    ['call +44 (0)20 7946 0018 now', 'call [private detail] now'],
    ['I go to Oakwood Academy in Leeds', 'I go to [private detail]'],
  ])('takes out %j', (input, expected) => {
    expect(redactPersonalDetails(input).text).toBe(expected);
  });

  it.each([
    'the T-rex had 3 heads and 100 teeth',
    'make it 1000000 years later',
    'the secret code was 4 7 1 9 2 8 3',
    'my school is boring',
    'I go to Mars in my rocket',
    'Leo went to the Moon School of Rockets',
    'They walked down the road to the beach',
  ])('leaves story words alone: %j', (input) => {
    expect(findPersonalDetails(input)).toEqual([]);
    expect(redactPersonalDetails(input).text).toBe(input);
  });

  it('reports what it found, and only changes typed text', () => {
    expect(findPersonalDetails('14 Elm Road Leeds, 07700 900123').map((h) => h.kind)).toEqual(['address', 'phone']);
    const choice = { kind: 'choice' as const, optionId: 'A' };
    expect(withoutPersonalDetails(choice)).toBe(choice);
    expect(withoutPersonalDetails({ kind: 'text', text: 'call 07700 900123' })).toEqual({ kind: 'text', text: 'call [private detail]' });
  });
});
