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

// ============================================================================
// Plans (purchasing phase 3): /api/plans/**
// ============================================================================

/** A plan the family can subscribe to (monthly, D20). */
export type PlanOffer = TopUpOffer & { interval: 'month' | 'year' };

/** The family's current plan. */
export type PlanView = {
  subscriptionId: string;
  productId: string;
  /** Our price id of the plan (choosing it again drops a waiting change). */
  priceId: string;
  name: string;
  /** Stripe's status; `past_due` means a payment failed and Stripe is retrying (the plan still works). */
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string;
  grants: OfferGrant[];
  /** Monthly add-ons on the plan, e.g. Extra child × 2. */
  addOns: Array<{ productId: string; priceId: string; name: string; quantity: number }>;
  /** A cheaper plan chosen to start at the renewal (D6): its price, name and start. Null when none. */
  pendingChange: { priceId: string; name: string; at: string } | null;
  /**
   * Chosen during a gift plan: when it starts (the gift's end), with its first payment. Until then
   * it gives nothing and can't be changed. Null once it has started.
   */
  startsAt: string | null;
};

/** GET /api/plans: `enabled` false while buying is not open for the family or Stripe is not set up. */
export type PlansView = {
  enabled: boolean;
  current: PlanView | null;
  offers: PlanOffer[];
  /** Monthly add-ons a family on a plan can add (Top-ups set, kind subscription). */
  addOnOffers: PlanOffer[];
  /** A plan given as a gift and still running (or still to start), to its last day. */
  giftPlan: { name: string; until: string } | null;
};
