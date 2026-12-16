// ============================================================================
// Top-ups (purchasing phase 2): /api/purchases/**
// ============================================================================

/** What a top-up gives: `quantity` units of an entitlement component. */
export type OfferGrant = { component: string; label: string; unit: string; quantity: number };

/** A top-up the family can buy now (GET /api/purchases/offers). */
export type TopUpOffer = {
  productId: string;
  name: string;
  description: string;
  grants: OfferGrant[];
  priceId: string;
  amountMinor: number;
  currency: string;
};

export type TopUpOffers = { enabled: boolean; offers: TopUpOffer[] };

export type PurchaseStatus = 'pending' | 'paid' | 'refunded';

/** A family's top-up purchase (GET /api/purchases, /api/purchases/{id}). */
export type PurchaseView = {
  id: string;
  productName: string;
  grants: OfferGrant[];
  quantity: number;
  amountMinor: number;
  currency: string;
  status: PurchaseStatus;
  createdAt: string | null;
  paidAt: string | null;
  refundedAt: string | null;
};
