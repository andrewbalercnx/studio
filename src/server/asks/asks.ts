/**
 * A child asks a grown-up for more (the parent journey's "Approve spending" job). The child never
 * sees a price or a "Get more" link: while the plan has stories and books left the child makes them
 * as before; at the limit the child's screen offers "Ask a grown-up", which stores one ask per child
 * and kind. The parent sees open asks under "Waiting for you" on the parent home and either gets
 * more (the Plan page, while `purchasing` is on) or says "Not now".
 *
 * An ask is answered by the plan itself: once the family has some of that kind left again, the ask
 * is no longer shown, and the child carries on. "Not now" (`declined`) tells the child "Maybe another
 * day" for a day; asking again after that opens it again.
 *
 *   POST /api/asks                     askGrownUp      (child or parent; the child must be theirs)
 *   POST /api/asks/{askId}/decline     declineAsk      (parent only)
 *
 * `asks/{ownerUid}_{childId}_{kind}`: server only (the rules refuse every client access).
 */
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { AskKind, AskView, ParentHomeWaiting } from '@storypic/shared-types';
import { listOwnedPeople, type Person } from '../characters/entities';
import { readLots } from '../entitlements/ledger';
import { remaining, type EntitlementLot } from '../entitlements/lots';
import { ForbiddenError, NotFoundError } from '../errors';
import type { VerifiedUser } from '../http';
import { emailParent, type ParentMailer } from '../parent-email/mailer';
import { askEmail } from '../parent-email/templates';

export const ASKS = 'asks';
export const ASK_KINDS: readonly AskKind[] = ['stories', 'books'];
/** How long "Not now" holds before the child may ask again. */
export const DECLINE_HOLD_MS = 24 * 60 * 60 * 1000;

const COMPONENT: Record<AskKind, 'story_allowance' | 'storybook_allowance'> = {
  stories: 'story_allowance',
  books: 'storybook_allowance',
};

type AskDoc = {
  ownerUid: string;
  childId: string;
  kind: AskKind;
  status: 'open' | 'declined';
  askedAt: Timestamp;
  answeredAt: Timestamp | null;
  answeredBy: string | null;
};

export type AskDeps = {
  db: Firestore;
  now: () => Date;
  /** The child persona active on this request for this account, if any (child mode). */
  activeChildPersona: (user: VerifiedUser) => Promise<string | null>;
  /** Emails the parent when an ask opens (the `asks` switch). Omitted in tests that don't email. */
  mailer?: ParentMailer;
};

export function askId(ownerUid: string, childId: string, kind: AskKind): string {
  return `${ownerUid}_${childId}_${kind}`;
}

/** How many of `kind` the child can still make: their own lots and the family's. */
export function leftFor(lots: EntitlementLot[], kind: AskKind, childId: string, now: Date): number {
  return remaining(lots, COMPONENT[kind], childId, now);
}

function toDate(value: unknown): Date | null {
  return value instanceof Timestamp ? value.toDate() : null;
}

/**
 * The child (or the parent for them) asks for more. While some are left there is nothing to ask
 * (`left > 0`, nothing stored). A "Not now" less than a day old stands; otherwise the ask is open.
 */
export async function askGrownUp(deps: AskDeps, user: VerifiedUser, childId: string, kind: AskKind): Promise<AskView> {
  const persona = await deps.activeChildPersona(user);
  if (persona && persona !== childId) throw new ForbiddenError('This is not your story', { code: 'PERSONA_SCOPE_MISMATCH' });
  const children = await listOwnedPeople(deps.db, 'child', user.uid);
  const child = children.find((c) => c.id === childId);
  if (!child) throw new NotFoundError('Child not found', { code: 'CHILD_NOT_FOUND' });

  const now = deps.now();
  const left = leftFor(await readLots(deps.db, user.uid, now), kind, childId, now);
  if (left > 0) return { kind, status: 'not_needed', left };

  const ref = deps.db.collection(ASKS).doc(askId(user.uid, childId, kind));
  const { view, opened } = await deps.db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as AskDoc | undefined;
    const answeredAt = toDate(current?.answeredAt);
    if (current?.status === 'declined' && answeredAt && now.getTime() - answeredAt.getTime() < DECLINE_HOLD_MS) {
      return { view: { kind, status: 'declined' as const, left }, opened: false };
    }
    const opening = current?.status !== 'open';
    if (opening) {
      const doc: AskDoc = { ownerUid: user.uid, childId, kind, status: 'open', askedAt: Timestamp.fromDate(now), answeredAt: null, answeredBy: null };
      tx.set(ref, doc);
    }
    return { view: { kind, status: 'open' as const, left }, opened: opening };
  });
  // One email per ask: asking again while it is open sends nothing.
  if (opened && deps.mailer) await emailParent(deps.db, deps.mailer, user.uid, askEmail(child.displayName, kind), 'asks');
  return view;
}

/** "Not now": the parent turns an open ask down; the child is told "Maybe another day". Parent only. */
export async function declineAsk(deps: AskDeps, user: VerifiedUser, id: string): Promise<{ askId: string; status: 'declined' }> {
  if (await deps.activeChildPersona(user)) throw new ForbiddenError('Ask a grown-up to do this', { code: 'PARENT_ONLY' });
  const ref = deps.db.collection(ASKS).doc(id);
  await deps.db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as AskDoc | undefined;
    if (!current || current.ownerUid !== user.uid) throw new NotFoundError('Ask not found', { code: 'ASK_NOT_FOUND' });
    if (current.status === 'declined') return;
    tx.update(ref, { status: 'declined', answeredAt: Timestamp.fromDate(deps.now()), answeredBy: user.uid });
  });
  return { askId: id, status: 'declined' };
}

/**
 * The open asks the parent home shows under "Waiting for you": only while the child is still out of
 * that kind (topping up answers the ask), and only for a child who is still the family's and active.
 * Oldest first.
 */
export async function openAskItems(
  db: Firestore,
  ownerUid: string,
  children: Array<Extract<Person, { kind: 'child' }>>,
  lots: EntitlementLot[],
  now: Date,
  canGetMore: boolean
): Promise<ParentHomeWaiting[]> {
  const snap = await db.collection(ASKS).where('ownerUid', '==', ownerUid).get();
  const byId = new Map(children.map((c) => [c.id, c]));
  return snap.docs
    .map((doc) => ({ id: doc.id, ...(doc.data() as AskDoc) }))
    .filter((ask) => ask.status === 'open' && ASK_KINDS.includes(ask.kind))
    .filter((ask) => {
      const child = byId.get(ask.childId);
      return !!child && !child.paused && leftFor(lots, ask.kind, ask.childId, now) === 0;
    })
    .sort((a, b) => (toDate(a.askedAt)?.getTime() ?? 0) - (toDate(b.askedAt)?.getTime() ?? 0))
    .map((ask) => {
      const name = byId.get(ask.childId)!.displayName;
      return {
        kind: 'child_ask' as const,
        askId: ask.id,
        childId: ask.childId,
        want: ask.kind,
        canGetMore,
        text: `${name} has used all the ${ask.kind} on your plan and asked for more.`,
      };
    });
}
