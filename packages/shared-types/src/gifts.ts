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
};
