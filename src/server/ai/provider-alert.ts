/**
 * Alerts the maintenance users when an AI provider stops answering.
 *
 * On 2026-12-10 the Gemini project ran out of prepaid credits: every call
 * failed with 402 Payment Required, children saw "The story helper could not
 * answer just now. Please try again", and nobody was told. The ops health
 * checks (error-rate spike) only run when someone presses "Run checks now", so
 * the alert is raised here, from the failed call itself.
 *
 *   billing  402, or the provider says credits or billing   → alert at once
 *   key      401, or an invalid / unauthorised API key        → alert at once
 *   outage   429, 5xx, timeouts, connection errors            → alert after
 *            OUTAGE_FAILURES failures in OUTAGE_WINDOW_MS in this server process
 *
 * Other failures (a bad request, a safety block, a schema mismatch) are about
 * one call, not the provider, and raise nothing. An alert of each kind is sent
 * at most once per ALERT_COOLDOWN_MS across all server instances: the claim is
 * a Firestore transaction on `systemConfig/opsHealth.lastAlertedAt.ai_provider_<kind>`,
 * the dedup field the ops health checks already use.
 */
export type ProviderFailureKind = 'billing' | 'key' | 'outage';

export type ProviderFailure = { kind: ProviderFailureKind; status: number | null; message: string };

export type ProviderFailureInfo = { provider: string; model: string; purpose: string; flowName: string };

export const OUTAGE_FAILURES = 5;
export const OUTAGE_WINDOW_MS = 10 * 60 * 1000;
export const ALERT_COOLDOWN_MS = 60 * 60 * 1000;
/** Within one process, a kind is not re-claimed in Firestore more often than this. */
const LOCAL_RECHECK_MS = 5 * 60 * 1000;
/** The alert never holds a child's failed turn for longer than this. */
const ALERT_TIMEOUT_MS = 5000;

function messageOf(error: unknown): string {
  if (error == null) return '';
  if (typeof error === 'string') return error;
  const m = (error as { message?: unknown }).message;
  return typeof m === 'string' ? m : String(error);
}

function statusOf(error: unknown, message: string): number | null {
  const e = error as { code?: unknown; status?: unknown } | null;
  for (const v of [e?.code, e?.status]) if (typeof v === 'number' && v >= 400 && v < 600) return v;
  const m = /\[(\d{3})[ \]]/.exec(message) ?? /\b(?:status|code)[ :=]+(\d{3})\b/i.exec(message);
  return m ? Number(m[1]) : null;
}

/** What a failed call says about the provider, or null when it is about the call alone. */
export function classifyProviderFailure(error: unknown): ProviderFailure | null {
  const message = messageOf(error);
  const status = statusOf(error, message);
  const short = message.slice(0, 500);
  if (status === 402 || /credits are depleted|prepayment|billing (?:account|is not enabled|disabled)|payment required/i.test(message)) {
    return { kind: 'billing', status, message: short };
  }
  if (status === 401 || /api key (?:not valid|expired|invalid)|API_KEY_INVALID|UNAUTHENTICATED/i.test(message) || (status === 403 && /api key|permission|PERMISSION_DENIED/i.test(message))) {
    return { kind: 'key', status, message: short };
  }
  if ((status !== null && (status === 429 || status >= 500)) || /RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE_EXCEEDED|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|fetch failed|socket hang up/.test(message)) {
    return { kind: 'outage', status, message: short };
  }
  return null;
}

const ACTION: Record<ProviderFailureKind, (provider: string) => string> = {
  billing: () => 'Top up the prepaid credits or switch the project to post-pay billing in AI Studio (https://ai.studio/projects). Calls work again within minutes; nothing needs redeploying.',
  key: () => "Check the API key in Secret Manager and that it belongs to the project with billing (AI Studio: https://ai.studio/projects).",
  outage: (provider) => `Check the provider's status page and /admin/ai-logs. Calls are retried; if ${provider} stays down, children keep seeing "could not answer just now".`,
};

const HEADLINE: Record<ProviderFailureKind, string> = {
  billing: 'refuses every call: billing or credits',
  key: 'refuses every call: the API key',
  outage: `failed ${OUTAGE_FAILURES} or more calls in ${OUTAGE_WINDOW_MS / 60000} minutes`,
};

export type ProviderAlertDeps = {
  /** Claim the alert for `key` if none was sent within the cooldown; true when this caller should send it. */
  claim: (key: string, nowMs: number, cooldownMs: number) => Promise<boolean>;
  send: (alert: { key: string; subject: string; message: string; diagnostics: Record<string, unknown> }) => Promise<void>;
  now?: () => number;
};

export class ProviderAlertMonitor {
  private readonly outageTimes: number[] = [];
  private readonly lastLocalClaim = new Map<string, number>();
  private readonly now: () => number;

  constructor(private readonly deps: ProviderAlertDeps) {
    this.now = deps.now ?? Date.now;
  }

  /** Record a failed call; sends an alert when the failure warrants one. Never throws. */
  async onFailure(error: unknown, info: ProviderFailureInfo): Promise<ProviderFailureKind | null> {
    const failure = classifyProviderFailure(error);
    if (!failure) return null;
    const now = this.now();
    if (failure.kind === 'outage') {
      this.outageTimes.push(now);
      while (this.outageTimes.length && now - this.outageTimes[0] > OUTAGE_WINDOW_MS) this.outageTimes.shift();
      if (this.outageTimes.length < OUTAGE_FAILURES) return null;
    }
    const key = `ai_provider_${failure.kind}`;
    const last = this.lastLocalClaim.get(key);
    if (last !== undefined && now - last < LOCAL_RECHECK_MS) return null;
    this.lastLocalClaim.set(key, now);
    try {
      const sent = await withTimeout(this.send(key, failure, info, now), ALERT_TIMEOUT_MS);
      return sent ? failure.kind : null;
    } catch (alertError) {
      console.warn('[ai] provider alert failed', (alertError as Error)?.message ?? alertError);
      return null;
    }
  }

  private async send(key: string, failure: ProviderFailure, info: ProviderFailureInfo, now: number): Promise<boolean> {
    if (!(await this.deps.claim(key, now, ALERT_COOLDOWN_MS))) return false;
    const provider = info.provider;
    await this.deps.send({
      key,
      subject: `${provider} ${HEADLINE[failure.kind]}`,
      message: [
        `${provider} (${info.model}) ${HEADLINE[failure.kind]}. Children cannot make stories or pictures that need it until this is fixed; they see "could not answer just now".`,
        `Last error (${info.flowName}, ${info.purpose}${failure.status ? `, HTTP ${failure.status}` : ''}): ${failure.message}`,
        `What to do: ${ACTION[failure.kind](provider)}`,
        `This alert is sent at most once an hour per kind.`,
      ].join('\n\n'),
      diagnostics: { kind: failure.kind, status: failure.status, ...info, ...(failure.kind === 'outage' ? { failuresInWindow: this.outageTimes.length } : {}) },
    });
    return true;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

let defaultMonitor: ProviderAlertMonitor | null = null;

/** The process-wide monitor: Firestore for the claim, the maintenance email for the alert. */
export function defaultProviderAlertMonitor(): ProviderAlertMonitor {
  defaultMonitor ??= new ProviderAlertMonitor({
    claim: async (key, nowMs, cooldownMs) => {
      const { getDb } = await import('../data/db');
      const db = await getDb();
      const ref = db.doc('systemConfig/opsHealth');
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const last = (snap.data()?.lastAlertedAt as Record<string, unknown> | undefined)?.[key];
        const lastMs = typeof last === 'number' ? last : (last as { toMillis?: () => number } | undefined)?.toMillis?.() ?? null;
        if (lastMs !== null && nowMs - lastMs < cooldownMs) return false;
        tx.set(ref, { lastAlertedAt: { [key]: nowMs } }, { merge: true });
        return true;
      });
    },
    send: async ({ key, subject, message, diagnostics }) => {
      const [{ getDb }, { notifyMaintenanceError }] = await Promise.all([import('../data/db'), import('@/lib/email/notify-admins')]);
      await notifyMaintenanceError(await getDb(), {
        flowName: 'aiProviderAlert',
        errorType: key,
        errorMessage: `${subject}\n\n${message}`,
        pagePath: '/admin/ai-logs',
        diagnostics,
        timestamp: new Date(),
      });
    },
  });
  return defaultMonitor;
}
