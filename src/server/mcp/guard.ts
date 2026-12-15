/**
 * What every MCP tool call passes through before and after it runs:
 *
 * - Rate limit: 60 calls a minute per account (`mcpUsage/{uid}`).
 * - AI-billed calls: at most 2 running at once per account, and a daily cap on
 *   their estimated cost (writers $6, admins $25, about £5 and £20), so a looping
 *   agent cannot crowd families off the app's instances or run up a bill.
 * - Confirmation enforced by the server, not the client's hint: a gated tool's
 *   first call returns a preview and a confirmToken bound to the account, the
 *   tool and the exact arguments, valid five minutes and once
 *   (`mcpConfirms/{hash}`).
 * - Audit: every call that writes or spends gets an `adminActions` record
 *   (kept 400 days by TTL on `expireAt`).
 */
import { createHash, randomBytes } from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { BadRequestError, TooManyRequestsError } from '../errors';
import { sha256, type McpPrincipal } from './oauth';
import type { AnyMcpTool } from './tools';

export const CALLS_PER_MINUTE = 60;
export const AI_CONCURRENCY = 2;
export const DAILY_AI_CAP_USD = { writer: 6, admin: 25 } as const;
export const CONFIRM_TTL_MS = 5 * 60 * 1000;
export const AUDIT_TTL_MS = 400 * 24 * 60 * 60 * 1000;
/** An AI call still marked running after this is treated as dead (instance lost mid-call). */
const AI_SLOT_STALE_MS = 6 * 60 * 1000;

export const USAGE = 'mcpUsage';
export const CONFIRMS = 'mcpConfirms';
export const AUDIT = 'adminActions';

type UsageDoc = {
  minuteStart?: number;
  minuteCalls?: number;
  day?: string;
  daySpendUsd?: number;
  aiRunning?: Array<{ id: string; startedAt: number }>;
};

function dayOf(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function dailyCapUsd(principal: McpPrincipal): number {
  return principal.isAdmin ? DAILY_AI_CAP_USD.admin : DAILY_AI_CAP_USD.writer;
}

/** Counts one call against the minute's limit; throws 429 past it. */
export async function countCall(db: Firestore, uid: string, now: number): Promise<void> {
  const ref = db.collection(USAGE).doc(uid);
  await db.runTransaction(async (tx) => {
    const usage = ((await tx.get(ref)).data() ?? {}) as UsageDoc;
    const minuteStart = Math.floor(now / 60_000) * 60_000;
    const calls = usage.minuteStart === minuteStart ? (usage.minuteCalls ?? 0) : 0;
    if (calls >= CALLS_PER_MINUTE) {
      throw new TooManyRequestsError(`More than ${CALLS_PER_MINUTE} calls a minute; wait a moment`, {
        code: 'RATE_LIMITED',
        details: { retryAfterSeconds: Math.ceil((minuteStart + 60_000 - now) / 1000) },
      });
    }
    tx.set(ref, { minuteStart, minuteCalls: calls + 1 }, { merge: true });
  });
}

/**
 * Takes an AI slot for an estimated cost: refuses a third concurrent AI call or
 * one that would pass the daily cap. Returns the slot id to release.
 */
export async function takeAiSlot(db: Firestore, principal: McpPrincipal, estimateUsd: number, now: number): Promise<string> {
  const ref = db.collection(USAGE).doc(principal.uid);
  const id = randomBytes(8).toString('hex');
  const cap = dailyCapUsd(principal);
  await db.runTransaction(async (tx) => {
    const usage = ((await tx.get(ref)).data() ?? {}) as UsageDoc;
    const today = dayOf(now);
    const spent = usage.day === today ? (usage.daySpendUsd ?? 0) : 0;
    const running = (usage.aiRunning ?? []).filter((slot) => now - slot.startedAt < AI_SLOT_STALE_MS);
    if (running.length >= AI_CONCURRENCY) {
      throw new TooManyRequestsError(`At most ${AI_CONCURRENCY} AI calls at once; wait for one to finish`, {
        code: 'AI_BUSY',
      });
    }
    if (spent + estimateUsd > cap) {
      throw new TooManyRequestsError(
        `Today's AI allowance for this account is $${cap.toFixed(2)}; $${spent.toFixed(2)} is used and this call is estimated at $${estimateUsd.toFixed(2)}`,
        { code: 'AI_SPEND_CAP', details: { capUsd: cap, spentUsd: spent, estimateUsd } }
      );
    }
    tx.set(
      ref,
      { day: today, daySpendUsd: spent + estimateUsd, aiRunning: [...running, { id, startedAt: now }] },
      { merge: true }
    );
  });
  return id;
}

export async function releaseAiSlot(db: Firestore, uid: string, id: string): Promise<void> {
  const ref = db.collection(USAGE).doc(uid);
  await db.runTransaction(async (tx) => {
    const usage = ((await tx.get(ref)).data() ?? {}) as UsageDoc;
    tx.set(ref, { aiRunning: (usage.aiRunning ?? []).filter((slot) => slot.id !== id) }, { merge: true });
  });
}

/** Arguments in a stable order, without the confirm token, for binding a confirmation to them. */
export function argumentsHash(args: Record<string, unknown>): string {
  const stable = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.keys(value as Record<string, unknown>)
          .sort()
          .map((key) => [key, stable((value as Record<string, unknown>)[key])])
      );
    }
    return value;
  };
  const { confirmToken: _ignored, ...rest } = args;
  return createHash('sha256').update(JSON.stringify(stable(rest))).digest('hex');
}

export async function issueConfirmToken(
  db: Firestore,
  principal: McpPrincipal,
  tool: string,
  args: Record<string, unknown>,
  now: number
): Promise<string> {
  const token = randomBytes(24).toString('base64url');
  await db.collection(CONFIRMS).doc(sha256(token)).create({
    uid: principal.uid,
    tool,
    argsHash: argumentsHash(args),
    createdAt: Timestamp.fromMillis(now),
    expireAt: Timestamp.fromMillis(now + CONFIRM_TTL_MS),
  });
  return token;
}

/** Uses up a confirm token; throws unless it was issued for this account, tool and these arguments. */
export async function consumeConfirmToken(
  db: Firestore,
  principal: McpPrincipal,
  tool: string,
  args: Record<string, unknown>,
  token: string,
  now: number
): Promise<void> {
  const ref = db.collection(CONFIRMS).doc(sha256(token));
  const stored = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    tx.delete(ref);
    return snap.data() as { uid: string; tool: string; argsHash: string; expireAt: Timestamp };
  });
  const valid =
    stored !== null &&
    stored.uid === principal.uid &&
    stored.tool === tool &&
    stored.argsHash === argumentsHash(args) &&
    stored.expireAt.toMillis() > now;
  if (!valid) {
    throw new BadRequestError(
      'The confirmToken is missing, used, expired, or was issued for different arguments. Call again without it for a fresh preview.',
      { code: 'CONFIRM_INVALID' }
    );
  }
}

const AUDIT_ARGS_MAX = 2000;

export async function recordAudit(
  db: Firestore,
  entry: {
    principal: McpPrincipal;
    tool: AnyMcpTool;
    args: Record<string, unknown>;
    outcome: 'ok' | 'error';
    errorCode?: string;
    estimateUsd?: number;
    now: number;
  }
): Promise<void> {
  const { confirmToken: _ignored, ...args } = entry.args;
  let summary = JSON.stringify(args);
  if (summary.length > AUDIT_ARGS_MAX) summary = `${summary.slice(0, AUDIT_ARGS_MAX)}…`;
  try {
    await db.collection(AUDIT).add({
      via: 'mcp',
      uid: entry.principal.uid,
      email: entry.principal.email,
      tool: entry.tool.name,
      gate: entry.tool.gate,
      args: summary,
      outcome: entry.outcome,
      ...(entry.errorCode ? { errorCode: entry.errorCode } : {}),
      ...(entry.estimateUsd !== undefined ? { estimateUsd: entry.estimateUsd } : {}),
      clientId: entry.principal.clientId,
      grantId: entry.principal.grantId,
      at: Timestamp.fromMillis(entry.now),
      expireAt: Timestamp.fromMillis(entry.now + AUDIT_TTL_MS),
    });
  } catch (error) {
    // The audit must not turn a done write into a reported failure; log loudly instead.
    console.error('[mcp/guard] audit write failed', entry.tool.name, error);
  }
}

