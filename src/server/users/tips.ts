/**
 * In-context tips (a help wizard started the first time a family reaches story creation or art
 * generation). Each shows once per account, across devices: `claimTip` marks it seen in
 * `users/{uid}.tipsSeen` and says whether this was the first time, in one transaction, so two tabs
 * can never both show it.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { BadRequestError } from '../errors';

export const TIP_IDS = ['storyCreation', 'artGeneration'] as const;
export type TipId = (typeof TIP_IDS)[number];

export function isTipId(value: unknown): value is TipId {
  return typeof value === 'string' && (TIP_IDS as readonly string[]).includes(value);
}

/** Mark the tip seen; `show` is true only the first time. */
export async function claimTip(db: Firestore, uid: string, tipId: string): Promise<{ show: boolean }> {
  if (!isTipId(tipId)) throw new BadRequestError('Unknown tip', { code: 'UNKNOWN_TIP', details: { tips: TIP_IDS } });
  const ref = db.collection('users').doc(uid);
  return db.runTransaction(async (tx) => {
    const seen = ((await tx.get(ref)).data()?.tipsSeen ?? {}) as Record<string, unknown>;
    if (seen[tipId] === true) return { show: false };
    tx.set(ref, { tipsSeen: { [tipId]: true } }, { merge: true });
    return { show: true };
  });
}
