/**
 * Reads and writes of `entitlementLedgers/{ownerUid}`, the family's dated lots (pure logic:
 * `./lots.ts`). Every charge runs in the caller's transaction, so a Story or Book exists if and
 * only if its unit was spent (pipeline.md "Book": "Creation charges the book allowance in the same
 * transaction").
 *
 * The free plan is the active product of kind `free` (one at a time; the admin products route
 * refuses a second). For each component the free plan grants, a ledger with no `free` lot of that
 * component is given one on read, in memory, stored by the first write; so a component added to the
 * free plan later reaches every family once, and changing a quantity never tops a family up. Without
 * an active free product a family gets no free lots, and the error is logged.
 */
import { FieldValue, Timestamp, type DocumentReference, type Firestore, type QuerySnapshot, type Transaction } from 'firebase-admin/firestore';
import type { EntitlementComponentKey, EntitlementLot, Product } from '@/lib/types';
import { giveBack, lotsFromGrants, prune, remaining, spend, type LotTake } from './lots';

export const LEDGERS_COLLECTION = 'entitlementLedgers';
export const PRODUCTS_COLLECTION = 'products';

/** A ledger read in a transaction. `lots` follows every charge and give-back made through it. */
export type LedgerHandle = {
  ref: DocumentReference;
  ownerUid: string;
  lots: EntitlementLot[];
  exists: boolean;
};

function toDate(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value;
  if (value instanceof Timestamp) return value.toDate();
  if (typeof (value as { toDate?: unknown }).toDate === 'function') return (value as { toDate: () => Date }).toDate();
  return new Date(value as string);
}

/** A stored lot (dates as Timestamps) as an EntitlementLot. */
export function lotFromStored(raw: Record<string, unknown>): EntitlementLot {
  return {
    id: String(raw.id),
    component: raw.component as EntitlementComponentKey,
    scope: raw.scope === 'child' ? 'child' : 'family',
    childId: (raw.childId as string | null) ?? null,
    quantity: Number(raw.quantity ?? 0),
    spent: Number(raw.spent ?? 0),
    source: raw.source as EntitlementLot['source'],
    sourceRef: (raw.sourceRef as string | null) ?? null,
    validFrom: toDate(raw.validFrom) ?? new Date(0),
    validTo: toDate(raw.validTo),
    endedAt: toDate(raw.endedAt),
  };
}

/** The lots in a stored ledger document. */
export function lotsFromDocument(data: Record<string, unknown> | undefined): EntitlementLot[] {
  return Array.isArray(data?.lots) ? (data.lots as Record<string, unknown>[]).map(lotFromStored) : [];
}

/** The free plan's lots for the components `lots` has no free lot of. */
export function withFreePlan(lots: EntitlementLot[], free: Product | null, now: Date): EntitlementLot[] {
  if (!free) {
    console.error('[entitlements] no active free product: new families get no free allowance. Create one in Admin > Products (kind: free).');
    return lots;
  }
  const missing = free.grants.filter((grant) => !lots.some((lot) => lot.source === 'free' && lot.component === grant.component));
  if (missing.length === 0) return lots;
  return [...lots, ...lotsFromGrants(missing, { idPrefix: `free:${free.id}`, source: 'free', sourceRef: free.id, childId: null, now })];
}

function freeProductQuery(db: Firestore) {
  return db.collection(PRODUCTS_COLLECTION).where('kind', '==', 'free').where('active', '==', true).limit(1);
}

function productOf(snap: QuerySnapshot): Product | null {
  const doc = snap.docs[0];
  return doc ? ({ id: doc.id, ...doc.data() } as Product) : null;
}

/** Read the family's ledger in `tx` (reads only: call it before any write in the transaction). */
export async function readLedgerIn(tx: Transaction, db: Firestore, ownerUid: string, now: Date): Promise<LedgerHandle> {
  const ref = db.collection(LEDGERS_COLLECTION).doc(ownerUid);
  const snap = await tx.get(ref);
  const free = productOf(await tx.get(freeProductQuery(db)));
  return { ref, ownerUid, lots: withFreePlan(lotsFromDocument(snap.data()), free, now), exists: snap.exists };
}

/** Read the family's lots outside a transaction (for checks and views; never writes). */
export async function readLots(db: Firestore, ownerUid: string, now: Date): Promise<EntitlementLot[]> {
  const [snap, free] = await Promise.all([db.collection(LEDGERS_COLLECTION).doc(ownerUid).get(), readFreePlan(db)]);
  return withFreePlan(lotsFromDocument(snap.data()), free, now);
}

/** The active free plan product, or null. */
export async function readFreePlan(db: Firestore): Promise<Product | null> {
  return productOf(await freeProductQuery(db).get());
}

/** Store `ledger.lots` (pruned) in the caller's transaction. */
export function writeLedgerIn(tx: Transaction, ledger: LedgerHandle, now: Date): void {
  ledger.lots = prune(ledger.lots, now);
  tx.set(
    ledger.ref,
    {
      lots: ledger.lots, // Dates are stored as Timestamps
      ...(ledger.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
  ledger.exists = true;
}

export type Charge =
  | { allowed: true; remaining: number; taken: LotTake[]; write: () => void }
  | { allowed: false; remaining: number; reason: string };

/**
 * Decide `amount` of `component` for `childId` (its own lots first, then the family's); `write()`
 * records it in the caller's transaction.
 */
export function chargeIn(tx: Transaction, ledger: LedgerHandle, component: EntitlementComponentKey, childId: string | null, now: Date, amount = 1): Charge {
  const result = spend(ledger.lots, component, childId, now, amount);
  if (!result.allowed) return result;
  return {
    allowed: true,
    remaining: result.remaining,
    taken: result.taken,
    write: () => {
      ledger.lots = result.lots;
      writeLedgerIn(tx, ledger, now);
    },
  };
}

/** Give units back to the lots they were taken from, in the caller's transaction. */
export function giveBackIn(tx: Transaction, ledger: LedgerHandle, taken: LotTake[], now: Date): void {
  if (taken.length === 0) return;
  ledger.lots = giveBack(ledger.lots, taken, now);
  writeLedgerIn(tx, ledger, now);
}

/** Read-only: what `childId` (or the family) has left of `component` now. */
export async function checkAllowance(
  db: Firestore,
  component: EntitlementComponentKey,
  ownerUid: string,
  childId: string | null,
  now: Date,
  amount = 1
): Promise<{ allowed: boolean; remaining: number }> {
  const left = remaining(await readLots(db, ownerUid, now), component, childId, now);
  return { allowed: left >= amount, remaining: left };
}
