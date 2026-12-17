/**
 * The entitlement ledger as dated lots (docs/sprints/purchasing/PLAN.md, phase 1b). Pure: no
 * Firestore here; `./ledger.ts` reads and writes.
 *
 * Every grant is a lot: a quantity of one component, from one source, for the family or one child,
 * valid from one time until another (or for good). What a family has left is the sum of its live
 * lots; spending draws from the child's own lots before the family's, and within them from the lot
 * that runs out soonest. A plan renewal therefore adds a lot beside a bought top-up instead of
 * overwriting it.
 */
import { ENTITLEMENT_COMPONENTS } from '@/lib/catalog/entitlement-components';
import type { EntitlementComponentKey, EntitlementLot, LotSource, ProductGrant } from '@/lib/types';

export type { EntitlementLot, LotSource };

/** A lot's units still to spend. */
export function lotRemaining(lot: EntitlementLot): number {
  return Math.max(0, lot.quantity - lot.spent);
}

/** Live at `now`: started, not ended, not expired. */
export function isLive(lot: EntitlementLot, now: Date): boolean {
  if (lot.endedAt) return false;
  if (lot.validFrom.getTime() > now.getTime()) return false;
  return lot.validTo === null || lot.validTo.getTime() > now.getTime();
}

/** Lots that `childId` (or the family, when null) may spend, in the order they are spent. */
export function spendableLots(lots: EntitlementLot[], component: EntitlementComponentKey, childId: string | null, now: Date): EntitlementLot[] {
  const expiry = (lot: EntitlementLot) => lot.validTo?.getTime() ?? Number.POSITIVE_INFINITY;
  const live = lots.filter((lot) => lot.component === component && isLive(lot, now) && lotRemaining(lot) > 0);
  const rank = (lot: EntitlementLot) => (lot.scope === 'child' ? 0 : 1);
  return live
    .filter((lot) => lot.scope === 'family' || (childId !== null && lot.childId === childId))
    .sort((a, b) => rank(a) - rank(b) || expiry(a) - expiry(b) || a.validFrom.getTime() - b.validFrom.getTime() || a.id.localeCompare(b.id));
}

/** What `childId` (or the family) can still spend of `component`: its own lots plus the family's. */
export function remaining(lots: EntitlementLot[], component: EntitlementComponentKey, childId: string | null, now: Date): number {
  return spendableLots(lots, component, childId, now).reduce((n, lot) => n + lotRemaining(lot), 0);
}

/**
 * A capacity component (e.g. `personal_style_slots`): how many may exist at once, the quantities of
 * every live lot of it summed (family and children alike). Capacity is never spent; what is in use
 * is counted from the things themselves.
 */
export function capacity(lots: EntitlementLot[], component: EntitlementComponentKey, now: Date): number {
  return lots.filter((lot) => lot.component === component && isLive(lot, now)).reduce((n, lot) => n + lot.quantity, 0);
}

/** A premium feature (meter `feature`): on while any live lot of it exists. */
export function hasFeature(lots: EntitlementLot[], component: EntitlementComponentKey, now: Date): boolean {
  return capacity(lots, component, now) > 0;
}

/** Units taken from each lot by one spend, so they can be given back to the same lots. */
export type LotTake = { lotId: string; units: number };

export type SpendResult =
  | { allowed: true; lots: EntitlementLot[]; taken: LotTake[]; remaining: number }
  | { allowed: false; remaining: number; reason: string };

/** Spend `amount` of `component` (child lots first, soonest expiry first). Pure. */
export function spend(lots: EntitlementLot[], component: EntitlementComponentKey, childId: string | null, now: Date, amount = 1): SpendResult {
  if (!Number.isInteger(amount) || amount <= 0) return { allowed: false, remaining: 0, reason: 'amount must be a positive whole number' };
  const meter = ENTITLEMENT_COMPONENTS[component].meter;
  if (meter === 'capacity' || meter === 'feature') return { allowed: false, remaining: 0, reason: `${component} is a ${meter}: it is never spent` };
  const order = spendableLots(lots, component, childId, now);
  const available = order.reduce((n, lot) => n + lotRemaining(lot), 0);
  if (available < amount) {
    return { allowed: false, remaining: available, reason: `insufficient ${component}: need ${amount}, have ${available}` };
  }
  let left = amount;
  const taken: LotTake[] = [];
  for (const lot of order) {
    if (left === 0) break;
    const units = Math.min(left, lotRemaining(lot));
    taken.push({ lotId: lot.id, units });
    left -= units;
  }
  const byId = new Map(taken.map((t) => [t.lotId, t.units]));
  const next = lots.map((lot) => (byId.has(lot.id) ? { ...lot, spent: lot.spent + byId.get(lot.id)! } : lot));
  return { allowed: true, lots: next, taken, remaining: available - amount };
}

/**
 * Give back units to the lots they were taken from. A lot that has ended or expired keeps them
 * spent (a new period has started); a lot no longer in the ledger is skipped. Pure.
 */
export function giveBack(lots: EntitlementLot[], taken: LotTake[], now: Date): EntitlementLot[] {
  const byId = new Map<string, number>();
  for (const t of taken) byId.set(t.lotId, (byId.get(t.lotId) ?? 0) + t.units);
  return lots.map((lot) => {
    const units = byId.get(lot.id);
    if (!units || !isLive(lot, now)) return lot;
    return { ...lot, spent: Math.max(0, lot.spent - units) };
  });
}

/** Lots for a product's grants. `validTo` is the period end for plan lots, else null (for good). Pure. */
export function lotsFromGrants(
  grants: ProductGrant[],
  options: { idPrefix: string; source: LotSource; sourceRef: string | null; childId: string | null; now: Date; validTo?: Date | null }
): EntitlementLot[] {
  return grants.map((grant) => ({
    id: `${options.idPrefix}:${grant.component}`,
    component: grant.component,
    scope: options.childId ? 'child' : 'family',
    childId: options.childId,
    quantity: grant.quantity,
    spent: 0,
    source: options.source,
    sourceRef: options.sourceRef,
    validFrom: options.now,
    validTo: options.validTo ?? null,
    endedAt: null,
  }));
}

/**
 * An admin change to what a scope has left of a component. `add` with a positive quantity is a new
 * admin lot; a negative one takes units away from the scope's live lots, latest-expiring (then newest) first;
 * `setRemaining` is the `add` that lands on exactly that number. Only the scope's own lots change
 * (a child's adjustment never touches the family's). Pure.
 */
export function adjust(
  lots: EntitlementLot[],
  change: { component: EntitlementComponentKey; childId: string | null; mode: 'add' | 'setRemaining'; quantity: number; lotId: string; sourceRef: string | null },
  now: Date
): { lots: EntitlementLot[]; before: number; after: number } {
  const own = (lot: EntitlementLot) =>
    lot.component === change.component && isLive(lot, now) && (change.childId ? lot.scope === 'child' && lot.childId === change.childId : lot.scope === 'family');
  const before = lots.filter(own).reduce((n, lot) => n + lotRemaining(lot), 0);
  const delta = change.mode === 'add' ? change.quantity : change.quantity - before;
  if (delta > 0) {
    const [lot] = lotsFromGrants([{ component: change.component, quantity: delta, reset: 'one_time' }], {
      idPrefix: change.lotId,
      source: 'admin',
      sourceRef: change.sourceRef,
      childId: change.childId,
      now,
    });
    return { lots: [...lots, lot], before, after: before + delta };
  }
  let take = Math.min(-delta, before);
  const expiry = (lot: EntitlementLot) => lot.validTo?.getTime() ?? Number.POSITIVE_INFINITY;
  const order = lots.filter(own).sort((a, b) => expiry(b) - expiry(a) || b.validFrom.getTime() - a.validFrom.getTime());
  const cut = new Map<string, number>();
  for (const lot of order) {
    if (take === 0) break;
    const units = Math.min(take, lotRemaining(lot));
    cut.set(lot.id, units);
    take -= units;
  }
  const next = lots.map((lot) => (cut.has(lot.id) ? { ...lot, quantity: lot.quantity - cut.get(lot.id)! } : lot));
  return { lots: next, before, after: before - [...cut.values()].reduce((a, b) => a + b, 0) };
}

/** How long an ended or expired lot is kept in the ledger (so late give-backs find it); history keeps the rest. */
export const KEEP_FINISHED_LOTS_DAYS = 60;

/** Drop lots that ended or expired more than KEEP_FINISHED_LOTS_DAYS ago, and empty spent-out lots past that age too. Pure. */
export function prune(lots: EntitlementLot[], now: Date): EntitlementLot[] {
  const cutoff = now.getTime() - KEEP_FINISHED_LOTS_DAYS * 24 * 60 * 60 * 1000;
  return lots.filter((lot) => {
    const finishedAt = lot.endedAt?.getTime() ?? (lot.validTo && lot.validTo.getTime() <= now.getTime() ? lot.validTo.getTime() : null);
    return finishedAt === null || finishedAt > cutoff;
  });
}
