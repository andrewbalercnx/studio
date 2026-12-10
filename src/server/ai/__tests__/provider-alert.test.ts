import { beforeEach, describe, expect, it, vi } from 'vitest';
import { withRetry } from '@/lib/ai-retry';
import { AIHarness } from '../harness';
import { AI_PURPOSE_KIND, type AIPurpose } from '../model-registry';
import { ALERT_COOLDOWN_MS, OUTAGE_FAILURES, ProviderAlertMonitor, classifyProviderFailure } from '../provider-alert';

const DEPLETED = new Error(
  'Error fetching from https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent: [402 Payment Required] Your prepayment credits are depleted. Please go to AI Studio at https://ai.studio/projects to manage your project and billing.'
);
const info = { provider: 'Gemini', model: 'googleai/gemini-3.8-flash', purpose: 'creation.text', flowName: 'adventure.beat' };

let now: number;
let claimed: Map<string, number>;
let sent: Array<{ key: string; subject: string; message: string }>;

function monitor() {
  return new ProviderAlertMonitor({
    now: () => now,
    claim: async (key, nowMs, cooldownMs) => {
      const last = claimed.get(key);
      if (last !== undefined && nowMs - last < cooldownMs) return false;
      claimed.set(key, nowMs);
      return true;
    },
    send: async (alert) => {
      sent.push(alert);
    },
  });
}

beforeEach(() => {
  now = 1_000_000;
  claimed = new Map();
  sent = [];
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('provider alert', () => {
  it('classifies provider failures and leaves one-call failures alone', () => {
    expect(classifyProviderFailure(DEPLETED)).toMatchObject({ kind: 'billing', status: 402 });
    expect(classifyProviderFailure(new Error('[400 Bad Request] API key not valid. Please pass a valid API key.'))).toMatchObject({ kind: 'key', status: 400 });
    expect(classifyProviderFailure(Object.assign(new Error('unauthorised'), { code: 401 }))).toMatchObject({ kind: 'key', status: 401 });
    expect(classifyProviderFailure(new Error('[503 Service Unavailable] overloaded'))).toMatchObject({ kind: 'outage', status: 503 });
    expect(classifyProviderFailure(new Error('fetch failed'))).toMatchObject({ kind: 'outage' });
    expect(classifyProviderFailure(new Error('[400 Bad Request] INVALID_ARGUMENT: schema'))).toBeNull();
    expect(classifyProviderFailure(new Error('blocked by safety settings'))).toBeNull();
  });

  it('alerts at once on billing, says what to do, and once per cooldown', async () => {
    const m = monitor();
    expect(await m.onFailure(DEPLETED, info)).toBe('billing');
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toBe('Gemini refuses every call: billing or credits');
    expect(sent[0].message).toContain('Your prepayment credits are depleted');
    expect(sent[0].message).toContain('https://ai.studio/projects');
    now += 10 * 60 * 1000; // a later failure in another instance's window: claimed already
    expect(await monitor().onFailure(DEPLETED, info)).toBeNull();
    now += ALERT_COOLDOWN_MS;
    expect(await monitor().onFailure(DEPLETED, info)).toBe('billing');
    expect(sent).toHaveLength(2);
  });

  it('alerts on an outage only after repeated failures in the window', async () => {
    const m = monitor();
    const down = new Error('[503 Service Unavailable]');
    for (let i = 1; i < OUTAGE_FAILURES; i += 1) expect(await m.onFailure(down, info)).toBeNull();
    expect(await m.onFailure(down, info)).toBe('outage');
    expect(sent[0].subject).toContain('failed 5 or more calls in 10 minutes');
  });

  it('never throws when the alert itself fails', async () => {
    const m = new ProviderAlertMonitor({ claim: async () => { throw new Error('no Firestore'); }, send: async () => undefined });
    await expect(m.onFailure(DEPLETED, info)).resolves.toBeNull();
  });

  it('the harness reports a failed call to the monitor and still throws the error', async () => {
    const onFailure = vi.fn(async () => null);
    const harness = new AIHarness({
      registry: { resolve: async (purpose: AIPurpose) => ({ purpose, model: 'googleai/gemini-3.8-flash', kind: AI_PURPOSE_KIND[purpose], source: 'default' as const }) },
      generate: async () => { throw DEPLETED; },
      reliability: async (_p, fn, options) => withRetry(fn, { ...options, sleep: async () => undefined }),
      log: async () => undefined,
      alerts: { onFailure },
    });
    await expect(harness.generateText({ purpose: 'creation.text', flowName: 'adventure.beat', prompt: 'x' })).rejects.toBe(DEPLETED);
    expect(onFailure).toHaveBeenCalledWith(DEPLETED, { provider: 'Gemini', model: 'googleai/gemini-3.8-flash', purpose: 'creation.text', flowName: 'adventure.beat' });
  });
});
