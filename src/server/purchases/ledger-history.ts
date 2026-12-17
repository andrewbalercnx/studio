/**
 * Shared by top-ups and plans: how a product's grants are shown, and the ledger history records
 * the Stripe webhook writes beside each lot change.
 */
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import type { OfferGrant } from '@storypic/shared-types';
import { ENTITLEMENT_COMPONENTS } from '@/lib/catalog/entitlement-components';
import type { EntitlementComponentKey, EntitlementLot, ProductGrant } from '@/lib/types';
import { LEDGERS_COLLECTION } from '../entitlements/ledger';
import { isLive, lotRemaining } from '../entitlements/lots';

/** A product's grants as the parent sees them, each × `times`. */
export function grantView(grants: Pick<ProductGrant, 'component' | 'quantity'>[], times = 1): OfferGrant[] {
  return grants
    .filter((g) => g.component in ENTITLEMENT_COMPONENTS)
    .map((g) => {
      const def = ENTITLEMENT_COMPONENTS[g.component as EntitlementComponentKey];
      return { component: def.key, label: def.label, unit: def.unit, quantity: g.quantity * times };
    });
}

/** A record in `entitlementLedgers/{uid}/grants`, written in the caller's transaction. */
export function historyIn(tx: Transaction, db: Firestore, ownerUid: string, record: Record<string, unknown>): void {
  tx.set(db.collection(LEDGERS_COLLECTION).doc(ownerUid).collection('grants').doc(), { ...record, at: FieldValue.serverTimestamp() });
}

/** What the family's own (not a child's) live lots of a component have left. */
export function familyRemaining(lots: EntitlementLot[], component: string, now: Date): number {
  return lots.filter((l) => l.component === component && l.scope === 'family' && isLive(l, now)).reduce((n, l) => n + lotRemaining(l), 0);
}
