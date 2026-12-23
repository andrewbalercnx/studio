import { describe, expect, it } from 'vitest';
import type { EntitlementLot } from '@/lib/types';
import { dayMonth, nextRefill, planLine } from '../plan-line';

const NOW = new Date('2026-12-23T10:00:00Z');

function lot(over: Partial<EntitlementLot>): EntitlementLot {
  return {
    id: over.id ?? 'lot',
    component: 'story_allowance',
    scope: 'family',
    childId: null,
    quantity: 5,
    spent: 0,
    source: 'free',
    sourceRef: null,
    validFrom: new Date('2026-12-01T00:00:00Z'),
    validTo: null,
    endedAt: null,
    ...over,
  };
}

describe('plan line', () => {
  it('has no refill date on free lots alone', () => {
    const line = planLine([lot({ quantity: 3, spent: 1 }), lot({ id: 'b', component: 'storybook_allowance', quantity: 1 })], null, { now: NOW, purchasing: false });
    expect(line).toMatchObject({ storiesLeft: 2, booksLeft: 1, refillsOn: null, planName: null, text: '1 book and 2 stories left' });
  });

  it("dates the refill at the end of a renewing plan's lots", () => {
    const end = new Date('2027-01-14T09:00:00Z');
    const lots = [lot({ source: 'plan', validTo: end }), lot({ id: 'b', component: 'storybook_allowance', source: 'plan', validTo: end, quantity: 2 })];
    const line = planLine(lots, { name: 'Family', cancelAtPeriodEnd: false }, { now: NOW, purchasing: true });
    expect(line.refillsOn).toBe(end.toISOString());
    expect(line.planName).toBe('Family');
    expect(line.text).toBe('2 books and 5 stories left, more on 14 January');
  });

  it('gives no refill date for a plan set to cancel', () => {
    const lots = [lot({ source: 'plan', validTo: new Date('2027-01-14T00:00:00Z') })];
    expect(nextRefill(lots, false, NOW)).toBeNull();
  });

  it("counts a gift month that has not started, and ignores other components and ended lots", () => {
    const next = new Date('2027-01-05T00:00:00Z');
    const lots = [
      lot({ source: 'gift', validFrom: next }),
      lot({ id: 'x', component: 'personal_style_slots', validFrom: new Date('2026-12-24T00:00:00Z') }),
      lot({ id: 'y', source: 'gift', validFrom: new Date('2026-12-25T00:00:00Z'), endedAt: new Date('2026-12-20T00:00:00Z') }),
    ];
    expect(nextRefill(lots, false, NOW)?.toISOString()).toBe(next.toISOString());
  });

  it('formats the day in UTC', () => {
    expect(dayMonth(new Date('2027-03-01T23:30:00Z'))).toBe('1 March');
  });
});
