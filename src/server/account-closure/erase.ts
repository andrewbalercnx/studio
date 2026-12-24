/**
 * Deleting a closed family (decision 6): everything goes except the order and payment records,
 * which are kept with the child data taken out. Every step can run again: the daily run repeats a
 * family whose deletion stopped part way, because `users/{uid}` (and its `closure`) is deleted last.
 *
 * Deleted: children, characters, stories (and turns), manuscripts, books, jobs, asks, the
 * entitlement ledger, the AI meter, AI traces, feedback and support tickets, MCP connections, the
 * family's cloned voices (at ElevenLabs too), their files in Storage, the Firebase Auth account and
 * `users/{uid}` with its subcollections (addresses, voices). Personal Styles go through the
 * moderation purge, which keeps each one's rights record without its pictures.
 *
 * Kept: `printOrders` (without `childId`, `bookId`, `renderId`, `storyId` and the Mixam logs),
 * `purchases`, `subscriptions`, `gifts`, `billingAccounts`: amounts, dates and the address an order
 * went to, for tax and Stripe disputes. A live plan is cancelled first.
 */
import type { Firestore, DocumentReference } from 'firebase-admin/firestore';
import { FieldValue } from 'firebase-admin/firestore';

export type ErasureDeps = {
  db: Firestore;
  /** Delete every Storage file under the prefix. */
  deletePrefix: (prefix: string) => Promise<void>;
  /** Delete the Firebase Auth account; an account already gone is no error. */
  deleteAuthUser: (uid: string) => Promise<void>;
  /** Delete a cloned voice at ElevenLabs; a voice already gone is no error. */
  deleteVoice: (voiceId: string) => Promise<void>;
  /** End the family's plans now (no refund). */
  cancelPlans: (uid: string) => Promise<void>;
  /** The personal Styles purge (files gone, rights records kept). */
  purgeStyles: (uid: string) => Promise<void>;
  now: () => Date;
};

/** Collections whose documents are the family's, by the field naming the family. Storage under `{collection}/{id}/` goes with them. */
export const OWNED: Array<{ collection: string; field: string; files: boolean }> = [
  { collection: 'children', field: 'ownerUid', files: true },
  { collection: 'characters', field: 'ownerUid', files: true },
  { collection: 'stories', field: 'ownerUid', files: true },
  { collection: 'manuscripts', field: 'ownerUid', files: true },
  { collection: 'books', field: 'ownerUid', files: true },
  { collection: 'jobs', field: 'ownerUid', files: false },
  { collection: 'asks', field: 'ownerUid', files: false },
  { collection: 'aiRunTraces', field: 'parentUid', files: false },
  { collection: 'feedback', field: 'parentUid', files: false },
  { collection: 'tickets', field: 'parentUid', files: false },
  { collection: 'mcpGrants', field: 'uid', files: false },
  { collection: 'mcpTokens', field: 'uid', files: false },
];

/** Documents with the family's uid as their id. */
export const KEYED_BY_UID = ['entitlementLedgers', 'aiUsage'];

/** Order fields that name a child or a Book; the rest of the order is the payment record. */
export const ORDER_CHILD_FIELDS = [
  'childId',
  'bookId',
  'renderId',
  'storyId',
  'outputId',
  'artStatusSnapshot',
  'processLog',
  'mixamInteractions',
  'lastWebhookPayload',
];

async function deleteAll(db: Firestore, refs: DocumentReference[]): Promise<void> {
  for (const ref of refs) await db.recursiveDelete(ref);
}

/** Take the child data out of the family's orders (new orders by `ownerUid`, old ones by `parentUid`). */
async function stripOrders(db: Firestore, uid: string, now: Date): Promise<number> {
  const [byOwner, byParent] = await Promise.all([
    db.collection('printOrders').where('ownerUid', '==', uid).get(),
    db.collection('printOrders').where('parentUid', '==', uid).get(),
  ]);
  const docs = new Map([...byOwner.docs, ...byParent.docs].map((d) => [d.id, d]));
  const strip = Object.fromEntries(ORDER_CHILD_FIELDS.map((f) => [f, FieldValue.delete()]));
  for (const doc of docs.values()) {
    await doc.ref.update({ ...strip, erasedAt: now.toISOString() });
  }
  return docs.size;
}

export type ErasureResult = { uid: string; deleted: Record<string, number>; ordersKept: number };

export async function eraseFamily(deps: ErasureDeps, uid: string): Promise<ErasureResult> {
  const { db } = deps;
  const deleted: Record<string, number> = {};

  // No more charges: the plan ends before anything else goes.
  await deps.cancelPlans(uid);
  const ordersKept = await stripOrders(db, uid, deps.now());

  for (const owned of OWNED) {
    const snap = await db.collection(owned.collection).where(owned.field, '==', uid).get();
    if (owned.files) for (const doc of snap.docs) await deps.deletePrefix(`${owned.collection}/${doc.id}/`);
    await deleteAll(db, snap.docs.map((d) => d.ref));
    deleted[owned.collection] = snap.size;
  }
  for (const collection of KEYED_BY_UID) {
    await db.collection(collection).doc(uid).delete();
  }
  await deps.purgeStyles(uid);

  const voices = await db.collection('users').doc(uid).collection('voices').get();
  for (const voice of voices.docs) await deps.deleteVoice(voice.id);
  deleted.voices = voices.size;

  await deps.deletePrefix(`users/${uid}/`);
  await deps.deleteAuthUser(uid);
  // Last, so a run that stopped part way finds the family again.
  await db.recursiveDelete(db.collection('users').doc(uid));
  return { uid, deleted, ordersKept };
}
