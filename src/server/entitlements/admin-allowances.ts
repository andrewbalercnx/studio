/**
 * Admin allowance management: look a family up, see every live lot (the family's and each child's
 * own), and adjust one scope with a reason.
 *
 * Every change is recorded in `entitlementLedgers/{uid}/grants`, the history a purchase will also
 * write to (`source: 'purchase'`). An increase is a new `admin` lot; a decrease takes units from
 * the scope's own lots, latest-expiring first (`adjust` in ./lots.ts).
 */
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { ENTITLEMENT_COMPONENT_LIST, ENTITLEMENT_COMPONENTS } from '@/lib/catalog/entitlement-components';
import type { EntitlementComponentKey, EntitlementLot } from '@/lib/types';
import type { AllowanceAdjustment, AllowanceRow, AllowanceTotals, AllowanceTotalsResponse, FamilyAllowances, GrantRecordView, LotView } from '@/lib/entitlements/admin-types';
import { BadRequestError, NotFoundError } from '../errors';
import { LEDGERS_COLLECTION, lotsFromDocument, readLedgerIn, readLots, startingLots, writeLedgerIn } from './ledger';
import { adjust, isLive, lotRemaining } from './lots';

export type { AllowanceAdjustment, AllowanceRow, AllowanceTotals, AllowanceTotalsResponse, FamilyAllowances, GrantRecordView };

const LEDGERS = LEDGERS_COLLECTION;
const HISTORY_LIMIT = 30;

export type AdminAllowanceDeps = {
  db: Firestore;
  /** uid and email for an email address or a uid; null if no such account. */
  findAccount: (emailOrUid: string) => Promise<{ uid: string; email: string | null } | null>;
  now: () => Date;
};

/** The live lots of one scope (the family when `childId` is null) as the admin sees them. Pure. */
export function row(lots: EntitlementLot[], component: EntitlementComponentKey, childId: string | null, now: Date): AllowanceRow {
  const def = ENTITLEMENT_COMPONENTS[component];
  const own = lots.filter(
    (lot) => lot.component === component && isLive(lot, now) && (childId ? lot.scope === 'child' && lot.childId === childId : lot.scope === 'family')
  );
  const views: LotView[] = own.map((lot) => ({
    id: lot.id,
    source: lot.source,
    quantity: lot.quantity,
    spent: lot.spent,
    remaining: lotRemaining(lot),
    validTo: lot.validTo ? lot.validTo.toISOString() : null,
  }));
  return {
    component,
    label: def.label,
    unit: def.unit,
    total: own.reduce((n, lot) => n + lot.quantity, 0),
    used: own.reduce((n, lot) => n + Math.min(lot.spent, lot.quantity), 0),
    remaining: own.reduce((n, lot) => n + lotRemaining(lot), 0),
    lots: views,
  };
}

async function loadView(deps: AdminAllowanceDeps, uid: string, email: string | null): Promise<FamilyAllowances> {
  const [ledgerSnap, childSnap, historySnap] = await Promise.all([
    deps.db.collection(LEDGERS).doc(uid).get(),
    deps.db.collection('children').where('ownerUid', '==', uid).get(),
    // A family's history is short: sorted here, so no index is needed.
    deps.db.collection(LEDGERS).doc(uid).collection('grants').get(),
  ]);
  // A family that never made anything has no ledger yet: show the free plan it would start with.
  const now = deps.now();
  const lots = ledgerSnap.exists ? await readLots(deps.db, uid, now) : await startingLots(deps.db, now);
  const children = childSnap.docs
    .filter((d) => !d.data().deletedAt)
    .map((d) => ({
      childId: d.id,
      displayName: (d.data().displayName as string) ?? d.id,
      rows: ENTITLEMENT_COMPONENT_LIST.map((c) => row(lots, c.key, d.id, now)),
    }));
  return {
    uid,
    email,
    ledgerExists: ledgerSnap.exists,
    family: ENTITLEMENT_COMPONENT_LIST.map((c) => row(lots, c.key, null, now)),
    children,
    history: [...historySnap.docs]
      .sort((a, b) => (b.data().at?.toMillis?.() ?? 0) - (a.data().at?.toMillis?.() ?? 0))
      .slice(0, HISTORY_LIMIT)
      .map((d) => {
      const g = d.data();
      return {
        id: d.id,
        at: typeof g.at?.toDate === 'function' ? g.at.toDate().toISOString() : null,
        source: g.source,
        by: g.byEmail ?? g.byUid ?? null,
        scope: g.childId ? `child:${g.childName ?? g.childId}` : 'family',
        component: g.component,
        mode: g.mode,
        quantity: g.quantity,
        remainingBefore: g.remainingBefore,
        remainingAfter: g.remainingAfter,
        reason: g.reason ?? '',
      };
    }),
  };
}

export async function getFamilyAllowances(deps: AdminAllowanceDeps, emailOrUid: string): Promise<FamilyAllowances> {
  const account = await deps.findAccount(emailOrUid.trim());
  if (!account) throw new NotFoundError(`No account for ${emailOrUid}`, { code: 'ACCOUNT_NOT_FOUND' });
  return loadView(deps, account.uid, account.email);
}

export async function adjustAllowance(
  deps: AdminAllowanceDeps,
  admin: { uid: string; email: string | null },
  adjustment: AllowanceAdjustment
): Promise<FamilyAllowances> {
  const { uid, childId, component, mode, quantity, reason } = adjustment;
  if (!Number.isInteger(quantity)) throw new BadRequestError('quantity must be a whole number', { code: 'INVALID_QUANTITY' });
  if (mode === 'setRemaining' && quantity < 0) throw new BadRequestError('remaining cannot be negative', { code: 'INVALID_QUANTITY' });

  let childName: string | null = null;
  if (childId) {
    const child = await deps.db.collection('children').doc(childId).get();
    if (!child.exists || child.data()?.ownerUid !== uid) throw new NotFoundError('That child is not in this family', { code: 'CHILD_NOT_FOUND' });
    childName = (child.data()?.displayName as string) ?? null;
  }

  const grantRef = deps.db.collection(LEDGERS).doc(uid).collection('grants').doc();
  await deps.db.runTransaction(async (tx) => {
    const now = deps.now();
    const ledger = await readLedgerIn(tx, deps.db, uid, now);
    const change = adjust(ledger.lots, { component, childId: childId ?? null, mode, quantity, lotId: `admin:${grantRef.id}`, sourceRef: grantRef.id }, now);
    ledger.lots = change.lots;
    writeLedgerIn(tx, ledger, now);
    tx.set(grantRef, {
      source: 'admin',
      byUid: admin.uid,
      byEmail: admin.email,
      childId: childId ?? null,
      childName,
      component,
      mode,
      quantity,
      remainingBefore: change.before,
      remainingAfter: change.after,
      reason,
      at: FieldValue.serverTimestamp(),
    });
  });
  const account = await deps.findAccount(uid);
  return loadView(deps, uid, account?.email ?? null);
}

/** What is left, the family's lots plus every child's own. Pure. */
export function leftIn(lots: EntitlementLot[], now: Date): AllowanceTotals {
  const sum = (component: EntitlementComponentKey) =>
    lots.filter((lot) => lot.component === component && isLive(lot, now)).reduce((n, lot) => n + lotRemaining(lot), 0);
  return { stories: sum('story_allowance'), books: sum('storybook_allowance') };
}

/**
 * Stories and books left for every family with a ledger, for the admin Users list; a family
 * without one has the free plan (`freeTier`). A stored ledger without a free lot is counted as it
 * would be read, with the free plan added.
 */
export async function allowanceTotals(db: Firestore, now: Date): Promise<AllowanceTotalsResponse> {
  const [snap, free] = await Promise.all([db.collection(LEDGERS).get(), startingLots(db, now)]);
  const byUid: Record<string, AllowanceTotals> = {};
  for (const doc of snap.docs) {
    const { lots } = lotsFromDocument(doc.data(), now);
    byUid[doc.id] = leftIn(lots.some((lot) => lot.source === 'free') ? lots : [...lots, ...free], now);
  }
  return { byUid, freeTier: leftIn(free, now) };
}
