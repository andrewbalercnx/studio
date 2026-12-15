/**
 * Child slots (D16–D18, docs/sprints/purchasing/PLAN.md): how many children a family can have
 * active at once, the `child_slots` capacity of its live lots. Free grants 1, the first paid plan
 * 2, and each Extra child add-on 1 more. A child is active unless deleted or paused by the parent;
 * a paused child keeps everything made but cannot start a new story (D18: the parent picks which
 * children stay active).
 *
 * Enforced only while the `purchasing` flag is on for the family (callers check it).
 */
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { ConflictError } from '../errors';
import { readLedgerIn, readLots } from './ledger';
import { capacity } from './lots';

export type ChildSlots = {
  /** Children the family's plan allows to be active. */
  limit: number;
  /** Ids of the children that are active now (not deleted, not paused). */
  activeIds: string[];
};

type Raw = Record<string, unknown>;

const isActive = (data: Raw) => (data.deletedAt === undefined || data.deletedAt === null) && data.paused !== true;

function childrenQuery(db: Firestore, ownerUid: string) {
  return db.collection('children').where('ownerUid', '==', ownerUid);
}

/** The family's child slots, read in `tx` (reads only: call before any write). */
export async function childSlotsIn(tx: Transaction, db: Firestore, ownerUid: string, now: Date): Promise<ChildSlots> {
  const children = await tx.get(childrenQuery(db, ownerUid));
  const ledger = await readLedgerIn(tx, db, ownerUid, now);
  return { limit: capacity(ledger.lots, 'child_slots', now), activeIds: children.docs.filter((d) => isActive(d.data())).map((d) => d.id) };
}

/** The family's child slots, outside a transaction (views and checks). */
export async function readChildSlots(db: Firestore, ownerUid: string, now: Date): Promise<ChildSlots> {
  const [children, lots] = await Promise.all([childrenQuery(db, ownerUid).get(), readLots(db, ownerUid, now)]);
  return { limit: capacity(lots, 'child_slots', now), activeIds: children.docs.filter((d) => isActive(d.data())).map((d) => d.id) };
}

/** Refuse making one more child active (a new child, a restored one, or one unpaused) when every slot is taken. */
export function assertFreeChildSlot(slots: ChildSlots, childId: string | null): void {
  const others = slots.activeIds.filter((id) => id !== childId).length;
  if (others >= slots.limit) {
    throw new ConflictError(
      slots.limit === 0
        ? 'Your plan has no child slots.'
        : `Your plan allows ${slots.limit} active ${slots.limit === 1 ? 'child' : 'children'}. Pause one, or add a child to your plan.`,
      { code: 'CHILD_LIMIT', details: { limit: slots.limit, active: others } }
    );
  }
}

/**
 * May `childId` start a story? Not while paused, and not while the family has more active children
 * than slots (after a downgrade or a lapse): the parent first picks which stay active.
 */
export function assertChildMayStart(slots: ChildSlots, childId: string): void {
  if (!slots.activeIds.includes(childId)) {
    throw new ConflictError('This profile is paused. Ask a grown-up.', { code: 'CHILD_PAUSED' });
  }
  if (slots.activeIds.length > slots.limit) {
    throw new ConflictError('Too many children are active for this plan. Ask a grown-up to choose who keeps playing.', {
      code: 'CHILD_LIMIT',
      details: { limit: slots.limit, active: slots.activeIds.length },
    });
  }
}
