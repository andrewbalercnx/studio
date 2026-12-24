import { describe, expect, it } from 'vitest';
import { freeOfferOf } from '../free-offer';

describe('the free offer on the landing page', () => {
  it('says the free plan’s stories and books', () => {
    expect(
      freeOfferOf({
        grants: [
          { component: 'story_allowance', quantity: 3, reset: 'lifetime' },
          { component: 'storybook_allowance', quantity: 1, reset: 'lifetime' },
          { component: 'child_slots', quantity: 1, reset: 'lifetime' },
        ],
      })
    ).toEqual({ stories: 3, books: 1, everyMonth: false, text: '3 stories and 1 picture book free' });
  });

  it('says every month when the grants come back each period', () => {
    expect(freeOfferOf({ grants: [{ component: 'story_allowance', quantity: 2, reset: 'per_period' }] })?.text).toBe('2 stories free every month');
  });

  it('is null without a free plan or without stories and books', () => {
    expect(freeOfferOf(null)).toBeNull();
    expect(freeOfferOf({ grants: [{ component: 'child_slots', quantity: 1, reset: 'lifetime' }] })).toBeNull();
  });
});
