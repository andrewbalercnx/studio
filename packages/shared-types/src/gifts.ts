/**
 * Gifts (purchasing phase 4): a code bought once, by anyone, that gives the family who redeems it
 * some months of a plan or a bundle of stories and books (`/gifts`, `/api/gifts/**`).
 */
import type { OfferGrant } from './purchases';

/** One gift for sale. */
export type GiftOffer = {
  productId: string;
  name: string;
  description: string;
  /** Plan months (copies a plan's monthly grants) or a bundle (its own grants). */
  kind: 'plan_months' | 'bundle';
  /** Plan months only: how many and of which plan. */
  months: number | null;
  planName: string | null;
  /** What the gift gives: a bundle's grants, or the plan's monthly grants for a plan-months gift. */
  grants: OfferGrant[];
  priceId: string;
  amountMinor: number;
  currency: string;
};

export type GiftOffers = { enabled: boolean; offers: GiftOffer[] };

export type GiftStatus = 'pending' | 'paid' | 'redeemed' | 'void';

/** What the buyer sees after paying (`GET /api/gifts/{id}?session=…`): the code once paid. */
export type GiftView = {
  id: string;
  status: GiftStatus;
  productName: string;
  kind: 'plan_months' | 'bundle';
  months: number | null;
  planName: string | null;
  grants: OfferGrant[];
  /** Only once paid. */
  code: string | null;
  /** The redeem link for the code. */
  link: string | null;
  /** When an unredeemed code stops working (24 months after payment, G4). */
  expiresAt: string | null;
};

/** A gift in Admin → Gifts. */
export type GiftAdminView = {
  id: string;
  productName: string;
  status: GiftStatus;
  /** Paid, never used, and past `expiresAt`: the code no longer works. */
  expired: boolean;
  code: string | null;
  buyerEmail: string | null;
  buyerUid: string | null;
  amountPaidMinor: number | null;
  currency: string;
  mode: string;
  createdAt: string | null;
  paidAt: string | null;
  expiresAt: string | null;
  redeemedBy: string | null;
  redeemedAt: string | null;
  /** How it was used: lots on the ledger, or a credit on a paying family's Stripe balance (G3). */
  redeemedAs: GiftRedeemedAs | null;
  voidedAt: string | null;
  /** Why it was voided: a full refund, a dispute, or an admin. */
  voidReason: 'refund' | 'dispute' | 'admin' | null;
  /** A voided credit gift: whether the credit was taken back off the family's balance (`failed`: do it in Stripe). */
  creditTakeBack: 'done' | 'failed' | null;
  /** Admin voids and reissues. */
  audit: Array<{ at: string; byEmail: string | null; action: 'void' | 'reissue'; reason: string }>;
  /** What an admin may do now: void (paid or used), reissue the code (paid, not used). */
  canVoid: boolean;
  canReissue: boolean;
};

export type GiftRedeemedAs = 'lots' | 'credit';

/** What redeeming a code gave the family (`POST /api/gifts/redeem`). */
export type GiftRedeemed = {
  productName: string;
  kind: 'plan_months' | 'bundle';
  /** In words, e.g. "6 months of Family". */
  summary: string;
  redeemedAs: GiftRedeemedAs;
  /** Plan months given as lots: from when to when (after any gift plan already running). */
  startsAt: string | null;
  endsAt: string | null;
  /** A family already paying for a plan: the credit put on their Stripe balance (G3). */
  credit: { amountMinor: number; currency: string } | null;
};
