/**
 * Reads and writes of `entitlementLedgers/{ownerUid}`, the family's dated lots (pure logic:
 * `./lots.ts`). Every charge runs in the caller's transaction, so a Story or Book exists if and
 * only if its unit was spent (pipeline.md "Book": "Creation charges the book allowance in the same
 * transaction").
 *
 * The free plan is the active product of kind `free` (one at a time; the admin products route
 * refuses a second). A ledger with no `free` lot is given that product's grants as `free` lots on
 * its first read, in memory, and they are stored by the first write. Without an active free product
 * a family gets no free lots, and the error is logged.
 */
import { FieldValue, Timestamp, type DocumentReference, type Firestore, type QuerySnapshot, type Transaction } from 'firebase-admin/firestore';
import type { EntitlementComponentKey, EntitlementLot, Product } from '@/lib/types';
import { giveBack, lotsFromGrants, prune, remaining, spend, type LotTake } from './lots';
import { isLegacyLedger, lotsFromLegacy, LEGACY_LEDGER_FIELDS, type LegacyLedgerData } from './legacy';

export const LEDGERS_COLLECTION = 'entitlementLedgers';
export const PRODUCTS_COLLECTION = 'products';

/** A ledger read in a transaction. `lots` follows every charge and give-back made through it. */
export type LedgerHandle = {
  ref: DocumentReference;
  ownerUid: string;
  lots: EntitlementLot[];
  exists: boolean;
  /** The stored document still has the old balance fields: the next write removes them. */
  legacy: boolean;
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

/** The lots in a stored ledger document, converting an old one. */
export function lotsFromDocument(data: Record<string, unknown> | undefined, now: Date): { lots: EntitlementLot[]; legacy: boolean } {
  if (!data) return { lots: [], legacy: false };
  const stored = Array.isArray(data.lots) ? (data.lots as Record<string, unknown>[]).map(lotFromStored) : [];
  if (!isLegacyLedger(data)) return { lots: stored, legacy: false };
  return { lots: [...stored, ...lotsFromLegacy(data as LegacyLedgerData, now)], legacy: true };
}

/** The free plan's lots for a ledger that has none. */
function freeLots(free: Product | null, now: Date): EntitlementLot[] {
  if (!free) {
    console.error('[entitlements] no active free product: new families get no free allowance. Create one in Admin > Products (kind: free).');
    return [];
  }
  return lotsFromGrants(free.grants, { idPrefix: `free:${free.id}`, source: 'free', sourceRef: free.id, childId: null, now });
}

const needsFree = (lots: EntitlementLot[]) => !lots.some((lot) => lot.source === 'free');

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
  const { lots, legacy } = lotsFromDocument(snap.data(), now);
  const withFree = needsFree(lots) ? [...lots, ...freeLots(productOf(await tx.get(freeProductQuery(db))), now)] : lots;
  return { ref, ownerUid, lots: withFree, exists: snap.exists, legacy };
}

/** Read the family's lots outside a transaction (for checks and views; never writes). */
export async function readLots(db: Firestore, ownerUid: string, now: Date): Promise<EntitlementLot[]> {
  const snap = await db.collection(LEDGERS_COLLECTION).doc(ownerUid).get();
  const { lots } = lotsFromDocument(snap.data(), now);
  return needsFree(lots) ? [...lots, ...freeLots(productOf(await freeProductQuery(db).get()), now)] : lots;
}

/** The lots of a family without a ledger: the free plan. */
export async function startingLots(db: Firestore, now: Date): Promise<EntitlementLot[]> {
  return freeLots(productOf(await freeProductQuery(db).get()), now);
}

/** Store `ledger.lots` (pruned) in the caller's transaction, dropping the old balance fields. */
export function writeLedgerIn(tx: Transaction, ledger: LedgerHandle, now: Date): void {
  ledger.lots = prune(ledger.lots, now);
  tx.set(
    ledger.ref,
    {
      lots: ledger.lots, // Dates are stored as Timestamps
      ...(ledger.legacy ? Object.fromEntries(LEGACY_LEDGER_FIELDS.map((field) => [field, FieldValue.delete()])) : {}),
      ...(ledger.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
  ledger.exists = true;
  ledger.legacy = false;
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
