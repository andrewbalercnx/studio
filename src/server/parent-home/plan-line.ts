/**
 * The plan line a parent sees on the home and on the Account page: the family's stories and books
 * left, and when more come. Decided here so both pages, and every client, say the same thing.
 *
 * "More come" on the soonest of: the end of the live plan's current lots (a renewing plan adds the
 * next month's lots then; a plan set to cancel does not), and the start of a lot not yet begun (a gift
 * plan's later months are written at once, each starting on its month). Free and bought lots are
 * for good, so with only those there is no refill date.
 */
import type { Firestore } from 'firebase-admin/firestore';
import type { ParentHomePlan } from '@storypic/shared-types';
import type { EntitlementComponentKey, EntitlementLot } from '@/lib/types';
import { readLots } from '../entitlements/ledger';
import { isLive, remaining } from '../entitlements/lots';
import { livePlan } from '../plans/service';

const ALLOWANCES: readonly EntitlementComponentKey[] = ['story_allowance', 'storybook_allowance'];

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "14 January", in UTC: the day the server counts lots by. */
export function dayMonth(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** When more stories or books come, or null. Pure. */
export function nextRefill(lots: EntitlementLot[], planRenews: boolean, now: Date): Date | null {
  const times: number[] = [];
  for (const lot of lots) {
    if (!ALLOWANCES.includes(lot.component) || lot.endedAt) continue;
    if (lot.validFrom.getTime() > now.getTime() && lot.quantity > 0) times.push(lot.validFrom.getTime());
    if (planRenews && lot.source === 'plan' && lot.validTo && isLive(lot, now)) times.push(lot.validTo.getTime());
  }
  return times.length ? new Date(Math.min(...times)) : null;
}

/** The plan line from the family's lots and live plan. Pure. */
export function planLine(
  lots: EntitlementLot[],
  plan: { name: string; cancelAtPeriodEnd: boolean } | null,
  options: { now: Date; purchasing: boolean }
): ParentHomePlan {
  const storiesLeft = remaining(lots, 'story_allowance', null, options.now);
  const booksLeft = remaining(lots, 'storybook_allowance', null, options.now);
  const refill = nextRefill(lots, plan !== null && !plan.cancelAtPeriodEnd, options.now);
  const left = `${plural(booksLeft, 'book', 'books')} and ${plural(storiesLeft, 'story', 'stories')} left`;
  return {
    storiesLeft,
    booksLeft,
    refillsOn: refill ? refill.toISOString() : null,
    planName: plan?.name ?? null,
    text: refill ? `${left}, more on ${dayMonth(refill)}` : left,
    canGetMore: options.purchasing,
  };
}

/** Read the family's lots and live plan, then the plan line. */
export async function readPlanLine(db: Firestore, ownerUid: string, options: { now: Date; purchasing: boolean }, lots?: EntitlementLot[]): Promise<ParentHomePlan> {
  const [familyLots, live] = await Promise.all([lots ?? readLots(db, ownerUid, options.now), livePlan(db, ownerUid)]);
  return planLine(familyLots, live ? { name: live.productName, cancelAtPeriodEnd: live.cancelAtPeriodEnd } : null, options);
}
