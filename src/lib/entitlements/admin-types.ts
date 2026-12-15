/** Shapes of /api/admin/allowances (src/server/entitlements/admin-allowances.ts), shared with the admin page. */
import type { EntitlementComponentKey } from '@/lib/types';

/** One live lot as the admin sees it. */
export type LotView = {
  id: string;
  source: string;
  quantity: number;
  spent: number;
  remaining: number;
  /** ISO time the lot expires; null: for good. */
  validTo: string | null;
};

/** What one scope (the family, or one child's own) has of one component, from its live lots. */
export type AllowanceRow = {
  component: EntitlementComponentKey;
  label: string;
  unit: string;
  /** Units in the scope's live lots. */
  total: number;
  used: number;
  remaining: number;
  lots: LotView[];
};

export type GrantRecordView = {
  id: string;
  at: string | null;
  source: string;
  by: string | null;
  scope: string;
  component: EntitlementComponentKey;
  mode: string;
  quantity: number;
  remainingBefore: number;
  remainingAfter: number;
  reason: string;
};

export type FamilyAllowances = {
  uid: string;
  email: string | null;
  /** False: the family has made nothing yet; the lots shown are the free plan it starts with. */
  ledgerExists: boolean;
  family: AllowanceRow[];
  children: Array<{ childId: string; displayName: string; rows: AllowanceRow[] }>;
  history: GrantRecordView[];
};

export type AllowanceAdjustment = {
  uid: string;
  /** Omit for the family's lots. A child's own lots are spent before the family's. */
  childId?: string;
  component: EntitlementComponentKey;
  /** `add`: a positive `quantity` is a new admin lot; a negative one takes units away. `setRemaining`: make exactly `quantity` left. */
  mode: 'add' | 'setRemaining';
  quantity: number;
  reason: string;
};

/** Stories and books a family can still make (family lots plus children's own). */
export type AllowanceTotals = { stories: number; books: number };

/** GET /api/admin/allowances/summary. A uid missing from `byUid` has made nothing yet: use `freeTier` (the free plan). */
export type AllowanceTotalsResponse = { byUid: Record<string, AllowanceTotals>; freeTier: AllowanceTotals };
