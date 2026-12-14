/**
 * One-off migration for phase 1b (docs/sprints/purchasing/PLAN.md), run by
 * `scripts/migrate-ledger-lots.ts`: makes sure there is an active free plan product, and rewrites
 * every ledger still in the old balance shape as lots. Until it has run, `./ledger.ts` converts old
 * ledgers when it reads them; phase 1c removes this file, `./legacy.ts` and that conversion.
 */
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { ProductGrant } from '@/lib/types';
import { LEDGERS_COLLECTION, PRODUCTS_COLLECTION, lotsFromDocument } from './ledger';
import { LEGACY_LEDGER_FIELDS, isLegacyLedger } from './legacy';

/** The free plan created when none is active: what the old code granted (Andrew's D5: 1 story and 2 books, once). */
export const INITIAL_FREE_GRANTS: ProductGrant[] = [
  { component: 'story_allowance', quantity: 1, reset: 'lifetime' },
  { component: 'storybook_allowance', quantity: 2, reset: 'lifetime' },
];

export type MigrationReport = { freePlan: 'exists' | 'created' | 'to create'; ledgers: number; converted: number };

export async function migrateLedgerLots(db: Firestore, options: { confirm: boolean; now: Date }): Promise<MigrationReport> {
  const free = await db.collection(PRODUCTS_COLLECTION).where('kind', '==', 'free').where('active', '==', true).limit(1).get();
  let freePlan: MigrationReport['freePlan'] = 'exists';
  if (free.empty) {
    freePlan = options.confirm ? 'created' : 'to create';
    if (options.confirm) {
      await db.collection(PRODUCTS_COLLECTION).add({
        name: 'Free',
        description: 'What every new family starts with.',
        kind: 'free',
        scope: 'family',
        interval: null,
        grants: INITIAL_FREE_GRANTS,
        printProductId: null,
        active: true,
        sortOrder: 0,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: 'migrate-ledger-lots',
      });
    }
  }

  const snapshot = await db.collection(LEDGERS_COLLECTION).get();
  let converted = 0;
  for (const doc of snapshot.docs) {
    if (!isLegacyLedger(doc.data())) continue;
    converted += 1;
    if (!options.confirm) continue;
    // One transaction per ledger, so a family spending meanwhile is never lost.
    await db.runTransaction(async (tx) => {
      const fresh = await tx.get(doc.ref);
      if (!isLegacyLedger(fresh.data())) return;
      const { lots } = lotsFromDocument(fresh.data(), options.now);
      tx.set(
        doc.ref,
        { lots, ...Object.fromEntries(LEGACY_LEDGER_FIELDS.map((field) => [field, FieldValue.delete()])), updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    });
  }
  return { freePlan, ledgers: snapshot.size, converted };
}
