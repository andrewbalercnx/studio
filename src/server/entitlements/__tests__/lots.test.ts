import { describe, expect, it } from 'vitest';
import type { EntitlementLot } from '@/lib/types';
import { adjust, giveBack, lotsFromGrants, prune, remaining, spend } from '../lots';
import { lotsFromLegacy } from '../legacy';

const NOW = new Date('2026-12-14T10:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function lot(partial: Partial<EntitlementLot> & Pick<EntitlementLot, 'id'>): EntitlementLot {
  return {
    component: 'storybook_allowance',
    scope: 'family',
    childId: null,
    quantity: 1,
    spent: 0,
    source: 'admin',
    sourceRef: null,
    validFrom: new Date(NOW.getTime() - DAY),
    validTo: null,
    endedAt: null,
    ...partial,
  };
}

describe('spend', () => {
  it("takes the child's own lots first, then the lot that runs out soonest", () => {
    const lots = [
      lot({ id: 'family-forever', quantity: 5 }),
      lot({ id: 'family-month', quantity: 2, validTo: new Date(NOW.getTime() + 10 * DAY) }),
      lot({ id: 'emma', scope: 'child', childId: 'emma', quantity: 1 }),
      lot({ id: 'sam', scope: 'child', childId: 'sam', quantity: 4 }),
    ];
    const result = spend(lots, 'storybook_allowance', 'emma', NOW, 3);
    expect(result).toMatchObject({ allowed: true, remaining: 5, taken: [{ lotId: 'emma', units: 1 }, { lotId: 'family-month', units: 2 }] });
    expect(remaining(lots, 'storybook_allowance', null, NOW)).toBe(7);
  });

  it('refuses without spending when there is not enough, and ignores expired, ended and future lots', () => {
    const lots = [
      lot({ id: 'expired', quantity: 9, validTo: new Date(NOW.getTime() - 1) }),
      lot({ id: 'ended', quantity: 9, endedAt: NOW }),
      lot({ id: 'future', quantity: 9, validFrom: new Date(NOW.getTime() + DAY) }),
      lot({ id: 'live', quantity: 1 }),
    ];
    expect(spend(lots, 'storybook_allowance', null, NOW, 2)).toMatchObject({ allowed: false, remaining: 1 });
  });

  it('gives units back to the lots they came from, summed, but not to a lot that has since expired', () => {
    const lots = [lot({ id: 'a', quantity: 3, spent: 3 }), lot({ id: 'b', quantity: 1, spent: 1, validTo: new Date(NOW.getTime() - 1) })];
    const back = giveBack(lots, [{ lotId: 'a', units: 1 }, { lotId: 'a', units: 1 }, { lotId: 'b', units: 1 }, { lotId: 'gone', units: 1 }], NOW);
    expect(back.map((l) => l.spent)).toEqual([1, 1]);
  });
});

describe('adjust', () => {
  it('adds a new admin lot, or takes from the newest lots of that scope only', () => {
    const lots = [lot({ id: 'free', source: 'free', quantity: 2, validFrom: new Date(0) }), lot({ id: 'emma', scope: 'child', childId: 'emma', quantity: 4 })];
    const added = adjust(lots, { component: 'storybook_allowance', childId: null, mode: 'add', quantity: 3, lotId: 'admin:g1', sourceRef: 'g1' }, NOW);
    expect(added).toMatchObject({ before: 2, after: 5 });
    expect(added.lots.at(-1)).toMatchObject({ id: 'admin:g1:storybook_allowance', source: 'admin', quantity: 3, scope: 'family' });

    const cut = adjust(added.lots, { component: 'storybook_allowance', childId: null, mode: 'setRemaining', quantity: 1, lotId: 'admin:g2', sourceRef: 'g2' }, NOW);
    expect(cut).toMatchObject({ before: 5, after: 1 });
    expect(cut.lots.map((l) => [l.id, l.quantity])).toEqual([
      ['free', 1],
      ['emma', 4],
      ['admin:g1:storybook_allowance', 0],
    ]);
  });
});

describe('lotsFromGrants and prune', () => {
  it('makes one lot per grant, and drops lots finished more than 60 days ago', () => {
    const made = lotsFromGrants([{ component: 'story_allowance', quantity: 4, reset: 'per_period' }], { idPrefix: 'plan:sub1:2026-12', source: 'plan', sourceRef: 'sub1', childId: null, now: NOW, validTo: new Date(NOW.getTime() + 30 * DAY) });
    expect(made).toEqual([expect.objectContaining({ id: 'plan:sub1:2026-12:story_allowance', quantity: 4, spent: 0, source: 'plan' })]);
    const old = lot({ id: 'old', validTo: new Date(NOW.getTime() - 61 * DAY) });
    const recent = lot({ id: 'recent', validTo: new Date(NOW.getTime() - 59 * DAY) });
    expect(prune([old, recent, ...made], NOW).map((l) => l.id)).toEqual(['recent', 'plan:sub1:2026-12:story_allowance']);
  });
});

describe('lotsFromLegacy', () => {
  it('splits the old free tier from the rest, keeps children apart, and converts print credits', () => {
    const lots = lotsFromLegacy(
      {
        freeTierGranted: true,
        family: { storybook_allowance: { allowance: 7, used: 3 }, print_credit: { granted: 5, consumed: 2, balance: 3 } },
        children: { emma: { story_allowance: { allowance: 2, used: 0 } } },
      },
      NOW
    );
    expect(lots.map((l) => [l.id, l.source, l.quantity, l.spent])).toEqual([
      ['legacy:family:storybook_allowance:free', 'free', 2, 2],
      ['legacy:family:storybook_allowance', 'admin', 5, 1],
      ['legacy:family:print_credit', 'admin', 5, 2],
      ['legacy:child:emma:story_allowance', 'admin', 2, 0],
      // The old free tier was given: an empty free lot keeps the free plan from being given again.
      ['legacy:family:story_allowance:free', 'free', 0, 0],
    ]);
  });

  it('gives no free lot to a ledger that never had the free tier', () => {
    expect(lotsFromLegacy({ family: { story_allowance: { allowance: 3, used: 1 } } }, NOW).map((l) => l.source)).toEqual(['admin']);
  });
});
