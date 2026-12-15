/**
 * Converts a ledger written before phase 1b (balances per pool: `family`, `children`,
 * `freeTierGranted`) into dated lots. Pure. Used on read by `./ledger.ts` and by
 * `scripts/migrate-ledger-lots.ts`, which converts every stored ledger once; phase 1c removes this
 * file with the read-side conversion once the script has run (docs/sprints/purchasing/PLAN.md).
 */
import type { EntitlementComponentKey, EntitlementLot } from '@/lib/types';

/** The legacy fields a converted ledger no longer carries. */
export const LEGACY_LEDGER_FIELDS = ['family', 'children', 'freeTierGranted'] as const;

/**
 * What the old code granted as the free tier (`FREE_TIER_GRANTS`, removed in 1b). A historical
 * fact, used only to tell how much of an old allowance was free; today's free plan is the active
 * product of kind `free`.
 */
const LEGACY_FREE_TIER: Partial<Record<EntitlementComponentKey, number>> = { story_allowance: 1, storybook_allowance: 2 };

type LegacyBalance = { allowance?: number; used?: number; granted?: number; consumed?: number; balance?: number };
type LegacyPool = Partial<Record<EntitlementComponentKey, LegacyBalance>>;
export type LegacyLedgerData = { family?: LegacyPool; children?: Record<string, LegacyPool>; freeTierGranted?: boolean };

export function isLegacyLedger(data: Record<string, unknown> | undefined): boolean {
  return !!data && LEGACY_LEDGER_FIELDS.some((field) => data[field] !== undefined);
}

/** Total and spent of one old balance (a quota's allowance and used, or a consumable's balance plus consumed). */
function totals(balance: LegacyBalance): { quantity: number; spent: number } {
  if (balance.allowance !== undefined) {
    const quantity = Math.max(0, balance.allowance);
    return { quantity, spent: Math.min(quantity, Math.max(0, balance.used ?? 0)) };
  }
  const spent = Math.max(0, balance.consumed ?? 0);
  return { quantity: Math.max(0, balance.balance ?? 0) + spent, spent };
}

function lot(id: string, component: EntitlementComponentKey, childId: string | null, quantity: number, spent: number, source: 'free' | 'admin', now: Date): EntitlementLot {
  return { id, component, scope: childId ? 'child' : 'family', childId, quantity, spent, source, sourceRef: 'legacy-ledger', validFrom: now, validTo: null, endedAt: null };
}

/**
 * Lots for an old ledger. In the family pool, the first units of a quota up to the old free tier
 * become a `free` lot (spent first, as the oldest units were) when the free tier had been granted;
 * the rest of every balance becomes an `admin` lot. Other empty balances make no lot.
 */
export function lotsFromLegacy(data: LegacyLedgerData, now: Date): EntitlementLot[] {
  const lots: EntitlementLot[] = [];
  const pools: Array<[string | null, LegacyPool | undefined]> = [[null, data.family], ...Object.entries(data.children ?? {})];
  for (const [childId, pool] of pools) {
    for (const [component, balance] of Object.entries(pool ?? {}) as Array<[EntitlementComponentKey, LegacyBalance | undefined]>) {
      if (!balance) continue;
      const { quantity, spent } = totals(balance);
      const scopeKey = childId ? `child:${childId}` : 'family';
      const freeQuantity = !childId && data.freeTierGranted ? Math.min(quantity, LEGACY_FREE_TIER[component] ?? 0) : 0;
      const freeSpent = Math.min(spent, freeQuantity);
      if (!childId && data.freeTierGranted && LEGACY_FREE_TIER[component] !== undefined) lots.push(lot(`legacy:${scopeKey}:${component}:free`, component, childId, freeQuantity, freeSpent, 'free', now));
      if (quantity - freeQuantity > 0) lots.push(lot(`legacy:${scopeKey}:${component}`, component, childId, quantity - freeQuantity, spent - freeSpent, 'admin', now));
    }
  }
  // A family given the old free tier keeps a free lot for each of its components, even an empty
  // one: a ledger with a `free` lot is never given the free plan again (see ./ledger.ts).
  if (data.freeTierGranted) {
    for (const component of Object.keys(LEGACY_FREE_TIER) as EntitlementComponentKey[]) {
      if (!lots.some((l) => l.source === 'free' && l.component === component)) lots.push(lot(`legacy:family:${component}:free`, component, null, 0, 0, 'free', now));
    }
  }
  return lots;
}
