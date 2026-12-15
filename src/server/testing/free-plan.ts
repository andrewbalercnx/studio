/**
 * Test helpers for the entitlement ledger: the free plan as a catalogue product (as production has
 * it; docs/sprints/purchasing/PLAN.md, phase 1b) and what a family has spent.
 */
import type { Firestore } from 'firebase-admin/firestore';
import type { EntitlementComponentKey, ProductGrant } from '@/lib/types';

export const TEST_FREE_PLAN_ID = 'free-plan';

export const TEST_FREE_GRANTS: ProductGrant[] = [
  { component: 'story_allowance', quantity: 1, reset: 'lifetime' },
  { component: 'storybook_allowance', quantity: 2, reset: 'lifetime' },
  { component: 'personal_style_slots', quantity: 3, reset: 'lifetime' },
];

/** The active free product: 1 story and 2 books, once, and 3 picture Style slots. */
export async function seedFreePlan(db: Firestore, grants: ProductGrant[] = TEST_FREE_GRANTS): Promise<void> {
  await db.collection('products').doc(TEST_FREE_PLAN_ID).set({ name: 'Free', kind: 'free', set: 'plans', scope: 'family', active: true, sortOrder: 0, grants });
}

/** Units of `component` spent across a family's stored lots (0 without a ledger). */
export async function ledgerSpent(db: Firestore, uid: string, component: EntitlementComponentKey): Promise<number> {
  const snapshot = await db.collection('entitlementLedgers').doc(uid).get();
  const lots = (snapshot.data()?.lots ?? []) as Array<{ component: string; spent: number }>;
  return lots.filter((lot) => lot.component === component).reduce((n, lot) => n + lot.spent, 0);
}

/** A ledger whose only lots are `quantity` units of `component` for the family, `spent` of them spent. */
export function ledgerWith(component: EntitlementComponentKey, quantity: number, spent = 0, source: 'free' | 'admin' = 'free') {
  return {
    lots: [
      { id: `${source}:test:${component}`, component, scope: 'family', childId: null, quantity, spent, source, sourceRef: null, validFrom: new Date(0), validTo: null, endedAt: null },
    ],
  };
}
