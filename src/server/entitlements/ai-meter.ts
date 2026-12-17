/**
 * The AI meter (docs/sprints/purchasing/PLAN.md, phase 1c-3; D13–D15): before a family starts a costly
 * AI action, check its per-family safety cap and, for a priced action, spend its AI credits.
 *
 * - Safety cap: every metered action (priced or not, story turns included) counts in `aiUsage/{uid}`
 *   per UTC hour and per UTC day. Past the cap the action is refused (429 `AI_SAFETY_CAP`) for the
 *   rest of the window, and the maintenance users get one email per family per window.
 * - Credits: the action's price from `config/aiCredits` is spent from the family's `ai_credit` lots in
 *   the same transaction; too few → 402 `ENTITLEMENT_LIMIT` (`details.component: 'ai_credit'`).
 *   Read-aloud is priced per 1,000 characters: characters carry over in `aiUsage.readAloudChars`, and
 *   a credit is spent each time the running total passes another 1,000.
 * - Hard stop (D14): nothing runs past a limit. The offer to buy more comes with top-ups (phase 2).
 * - Premium features (phase 3d): a voice clone needs `feature_voice_clone` and a dance needs
 *   `feature_dancing_avatar` on the family's ledger (given by paid plans); without it → 402
 *   `PLAN_FEATURE` (`details.feature`), before anything is counted or spent.
 *
 * Everything here applies only while the `purchasing` flag is on for the family; callers pass
 * `purchasingOn`, and with it off the meter is a no-op.
 */
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { aiCreditsSchema, CREDIT_ACTIONS, DEFAULT_AI_CREDITS, type AICredits, type CreditAction, type MeteredAction } from '@/lib/ai-credits';
import { defineConfig, getConfig } from '../config/config-service';
import { PaymentRequiredError, TooManyRequestsError } from '../errors';
import type { EntitlementComponentKey } from '@/lib/types';
import { chargeIn, giveBackIn, readLedgerIn } from './ledger';
import { hasFeature, type LotTake } from './lots';

/** Actions that are premium features: the component a family needs on its ledger to start them. */
export const FEATURE_FOR_ACTION: Partial<Record<MeteredAction, EntitlementComponentKey>> = {
  voice_clone: 'feature_voice_clone',
  dance: 'feature_dancing_avatar',
};

const FEATURE_MESSAGE: Partial<Record<EntitlementComponentKey, string>> = {
  feature_voice_clone: 'Narrator voice clones come with a paid plan.',
  feature_dancing_avatar: 'The dancing avatar comes with a paid plan.',
};

/** The error for a premium feature the family's plan does not include. */
export function planFeatureError(feature: EntitlementComponentKey): PaymentRequiredError {
  return new PaymentRequiredError(FEATURE_MESSAGE[feature] ?? 'This comes with a paid plan.', { code: 'PLAN_FEATURE', details: { feature } });
}

export const aiCreditsConfig = defineConfig({
  path: 'config/aiCredits',
  schema: aiCreditsSchema,
  defaults: DEFAULT_AI_CREDITS,
  ttlMs: 60_000,
});

export const AI_USAGE_COLLECTION = 'aiUsage';
const READ_ALOUD_UNIT = 1000;

export type AIMeterDeps = {
  db: Firestore;
  now?: () => Date;
  /** Whether purchasing (and so the meter) is on for this family. */
  purchasingOn?: (ownerUid: string) => Promise<boolean>;
  /** The price table and cap (defaults to `config/aiCredits`). */
  prices?: () => Promise<AICredits>;
  /** Told once per family per window when the cap is reached (defaults to the maintenance email). */
  onCapReached?: (alert: CapAlert) => Promise<void>;
};

export type CapAlert = { ownerUid: string; window: 'hour' | 'day'; limit: number; action: MeteredAction };

/** What a metered action spent; `refund()` gives the credits back when the action could not start. */
export type MeterReceipt = { credits: number; refund: () => Promise<void> };

const NOTHING: MeterReceipt = { credits: 0, refund: async () => undefined };

function isCreditAction(action: MeteredAction): action is CreditAction {
  return (CREDIT_ACTIONS as readonly string[]).includes(action);
}

function hourKey(now: Date): string {
  return now.toISOString().slice(0, 13); // 2026-12-15T14
}

function dayKey(now: Date): string {
  return now.toISOString().slice(0, 10); // 2026-12-15
}

type Usage = { hour: string; hourCount: number; day: string; dayCount: number; readAloudChars: number; capAlertedFor: string | null };

function readUsage(data: Record<string, unknown> | undefined, now: Date): Usage {
  const hour = hourKey(now);
  const day = dayKey(now);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    hour,
    hourCount: data?.hour === hour ? num(data.hourCount) : 0,
    day,
    dayCount: data?.day === day ? num(data.dayCount) : 0,
    readAloudChars: num(data?.readAloudChars),
    capAlertedFor: typeof data?.capAlertedFor === 'string' ? data.capAlertedFor : null,
  };
}

/** Credits `action` costs now, and the read-aloud carry after it. Pure. */
export function priceOf(action: CreditAction, prices: AICredits['prices'], carry: number, characters = 0): { credits: number; carry: number } {
  if (action !== 'read_aloud') return { credits: prices[action], carry };
  const total = carry + Math.max(0, characters);
  return { credits: Math.floor(total / READ_ALOUD_UNIT) * prices.read_aloud, carry: total % READ_ALOUD_UNIT };
}

/**
 * Meter one action for the family: refuse it past the safety cap (429) or without enough credits
 * (402), else count it and spend its credits. Call after the request is validated and before the AI
 * work is started; call `refund()` if starting it then fails.
 */
export async function meterAction(
  deps: AIMeterDeps,
  ownerUid: string,
  action: MeteredAction,
  options: { characters?: number } = {}
): Promise<MeterReceipt> {
  if (!(await deps.purchasingOn?.(ownerUid))) return NOTHING;
  const { db } = deps;
  const now = deps.now?.() ?? new Date();
  const table = await (deps.prices ?? (() => getConfig(aiCreditsConfig)))();
  const usageRef = db.collection(AI_USAGE_COLLECTION).doc(ownerUid);

  const outcome = await db.runTransaction(async (tx) => {
    const usage = readUsage((await tx.get(usageRef)).data(), now);
    const feature = FEATURE_FOR_ACTION[action] ?? null;
    const ledger = isCreditAction(action) || feature ? await readLedgerIn(tx, db, ownerUid, now) : null;
    if (feature && ledger && !hasFeature(ledger.lots, feature, now)) return { refused: 'feature' as const, feature };

    const window: 'hour' | 'day' | null = usage.hourCount >= table.safetyCap.perHour ? 'hour' : usage.dayCount >= table.safetyCap.perDay ? 'day' : null;
    if (window) {
      const windowId = window === 'hour' ? usage.hour : usage.day;
      const alert = usage.capAlertedFor !== windowId;
      if (alert) tx.set(usageRef, { capAlertedFor: windowId, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      return { refused: 'cap' as const, window, limit: window === 'hour' ? table.safetyCap.perHour : table.safetyCap.perDay, alert };
    }

    let credits = 0;
    let carry = usage.readAloudChars;
    let taken: LotTake[] = [];
    if (ledger && isCreditAction(action)) {
      const price = priceOf(action, table.prices, usage.readAloudChars, options.characters);
      credits = price.credits;
      carry = price.carry;
      if (credits > 0) {
        const charge = chargeIn(tx, ledger, 'ai_credit', null, now, credits);
        if (!charge.allowed) return { refused: 'credits' as const, remaining: charge.remaining, needed: credits };
        charge.write();
        taken = charge.taken;
      }
    }
    tx.set(
      usageRef,
      {
        ownerUid,
        hour: usage.hour,
        hourCount: usage.hourCount + 1,
        day: usage.day,
        dayCount: usage.dayCount + 1,
        readAloudChars: carry,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    return { refused: null, credits, taken };
  });

  if (outcome.refused === 'feature') throw planFeatureError(outcome.feature);
  if (outcome.refused === 'cap') {
    if (outcome.alert) await alertCap(deps, { ownerUid, window: outcome.window, limit: outcome.limit, action });
    throw new TooManyRequestsError(
      `You've done a lot with AI ${outcome.window === 'hour' ? 'this hour' : 'today'}. Please try again later.`,
      { code: 'AI_SAFETY_CAP', details: { window: outcome.window, limit: outcome.limit } }
    );
  }
  if (outcome.refused === 'credits') {
    throw new PaymentRequiredError("You've used all your AI credits. Ask a grown-up to add more.", {
      code: 'ENTITLEMENT_LIMIT',
      details: { component: 'ai_credit', remaining: outcome.remaining, needed: outcome.needed },
    });
  }
  const { credits, taken } = outcome;
  return {
    credits,
    refund: async () => {
      if (taken.length === 0) return;
      await db.runTransaction(async (tx) => {
        const ledger = await readLedgerIn(tx, db, ownerUid, deps.now?.() ?? new Date());
        giveBackIn(tx, ledger, taken, deps.now?.() ?? new Date());
      });
    },
  };
}

/**
 * Whether the family has a premium feature now. Always true while `purchasing` is off for the
 * family (nothing is gated then). For work that is not a metered request, e.g. the dance a new
 * avatar starts on its own.
 */
export async function familyHasFeature(deps: Pick<AIMeterDeps, 'db' | 'now' | 'purchasingOn'>, ownerUid: string, feature: EntitlementComponentKey): Promise<boolean> {
  if (!(await deps.purchasingOn?.(ownerUid))) return true;
  const now = deps.now?.() ?? new Date();
  return deps.db.runTransaction(async (tx) => hasFeature((await readLedgerIn(tx, deps.db, ownerUid, now)).lots, feature, now));
}

/** Meter `action`, run `start`, and give the credits back if `start` throws. */
export async function withMeter<T>(
  deps: AIMeterDeps,
  ownerUid: string,
  action: MeteredAction,
  start: () => Promise<T>,
  options: { characters?: number } = {}
): Promise<T> {
  const receipt = await meterAction(deps, ownerUid, action, options);
  try {
    return await start();
  } catch (error) {
    await receipt.refund().catch((refundError) => console.error('[ai-meter] refund failed', ownerUid, action, refundError));
    throw error;
  }
}

async function alertCap(deps: AIMeterDeps, alert: CapAlert): Promise<void> {
  try {
    if (deps.onCapReached) return await deps.onCapReached(alert);
    const { notifyMaintenanceError } = await import('@/lib/email/notify-admins');
    await notifyMaintenanceError(deps.db, {
      flowName: 'aiSafetyCap',
      errorType: 'ai_safety_cap',
      errorMessage: `Family ${alert.ownerUid} reached the AI safety cap (${alert.limit} actions per ${alert.window}) on ${alert.action}. Further AI actions are refused until the ${alert.window} is over. Check Admin → Allowances and the AI logs for this family; raise the cap on Admin → AI costs if it is too low.`,
      pagePath: '/admin/ai-costs',
      diagnostics: { ...alert },
      timestamp: deps.now?.() ?? new Date(),
    });
  } catch (error) {
    console.warn('[ai-meter] cap alert failed', (error as Error)?.message ?? error);
  }
}
