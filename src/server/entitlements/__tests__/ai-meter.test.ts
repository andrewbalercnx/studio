import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AI_CREDITS, type AICredits } from '@/lib/ai-credits';
import { FakeFirestore } from '../../testing/fake-firestore';
import { ledgerSpent, seedFreePlan, TEST_FREE_GRANTS } from '../../testing/free-plan';
import { familyHasFeature, meterAction, priceOf, withMeter, type AIMeterDeps, type CapAlert } from '../ai-meter';
import { speak } from '../../speech';

const NOW = new Date('2026-12-15T10:20:00Z');

const FEATURES = [
  { component: 'feature_voice_clone' as const, quantity: 1, reset: 'lifetime' as const },
  { component: 'feature_dancing_avatar' as const, quantity: 1, reset: 'lifetime' as const },
];

async function family(credits: number, table: AICredits = DEFAULT_AI_CREDITS, options: { features?: boolean } = {}) {
  const db = new FakeFirestore(() => NOW.getTime()).asFirestore();
  await seedFreePlan(db, [...TEST_FREE_GRANTS, { component: 'ai_credit', quantity: credits, reset: 'lifetime' }, ...(options.features === false ? [] : FEATURES)]);
  const alerts: CapAlert[] = [];
  let clock = NOW;
  const deps: AIMeterDeps & { setNow: (d: Date) => void } = {
    db,
    now: () => clock,
    purchasingOn: async () => true,
    prices: async () => table,
    onCapReached: async (alert) => void alerts.push(alert),
    setNow: (d) => (clock = d),
  };
  return { db, deps, alerts };
}

describe('AI credit prices', () => {
  it('prices an action from the table, and read-aloud per 1,000 characters with the rest carried over', () => {
    const prices = DEFAULT_AI_CREDITS.prices;
    expect(priceOf('dance', prices, 0)).toEqual({ credits: 10, carry: 0 });
    expect(priceOf('read_aloud', prices, 0, 400)).toEqual({ credits: 0, carry: 400 });
    expect(priceOf('read_aloud', prices, 800, 400)).toEqual({ credits: 1, carry: 200 });
    expect(priceOf('read_aloud', prices, 0, 2500)).toEqual({ credits: 2, carry: 500 });
  });
});

describe('the AI meter', () => {
  it('does nothing while purchasing is off', async () => {
    const { db, deps } = await family(0);
    await expect(meterAction({ ...deps, purchasingOn: async () => false }, 'p1', 'dance')).resolves.toMatchObject({ credits: 0 });
    expect((await db.collection('aiUsage').doc('p1').get()).exists).toBe(false);
  });

  it('spends the action’s credits, and refuses with 402 when too few are left', async () => {
    const { db, deps } = await family(12);
    expect(await meterAction(deps, 'p1', 'dance')).toMatchObject({ credits: 10 });
    expect(await ledgerSpent(db, 'p1', 'ai_credit')).toBe(10);
    await expect(meterAction(deps, 'p1', 'likeness_refresh')).rejects.toMatchObject({
      status: 402,
      code: 'ENTITLEMENT_LIMIT',
      details: { component: 'ai_credit', remaining: 2, needed: 3 },
    });
    // Actions that cost nothing still run with no credits left.
    await expect(meterAction(deps, 'p1', 'story_turn')).resolves.toMatchObject({ credits: 0 });
  });

  it('refuses a premium feature the plan lacks with 402 PLAN_FEATURE, before counting or spending', async () => {
    const { db, deps } = await family(50, DEFAULT_AI_CREDITS, { features: false });
    await expect(meterAction(deps, 'p1', 'dance')).rejects.toMatchObject({ status: 402, code: 'PLAN_FEATURE', details: { feature: 'feature_dancing_avatar' } });
    await expect(meterAction(deps, 'p1', 'voice_clone')).rejects.toMatchObject({ status: 402, code: 'PLAN_FEATURE', details: { feature: 'feature_voice_clone' } });
    expect(await ledgerSpent(db, 'p1', 'ai_credit')).toBe(0);
    expect((await db.collection('aiUsage').doc('p1').get()).exists).toBe(false);
    // Other actions are not features.
    await expect(meterAction(deps, 'p1', 'likeness_refresh')).resolves.toMatchObject({ credits: 3 });
    expect(await familyHasFeature(deps, 'p1', 'feature_dancing_avatar')).toBe(false);
    expect(await familyHasFeature({ ...deps, purchasingOn: async () => false }, 'p1', 'feature_dancing_avatar')).toBe(true);
  });

  it('charges read-aloud once each 1,000 characters', async () => {
    const { db, deps } = await family(5);
    await meterAction(deps, 'p1', 'read_aloud', { characters: 600 });
    expect(await ledgerSpent(db, 'p1', 'ai_credit')).toBe(0);
    await meterAction(deps, 'p1', 'read_aloud', { characters: 600 });
    expect(await ledgerSpent(db, 'p1', 'ai_credit')).toBe(1);
    expect((await db.collection('aiUsage').doc('p1').get()).data()).toMatchObject({ readAloudChars: 200 });
  });

  it('gives the credits back when the action cannot start', async () => {
    const { db, deps } = await family(10);
    await expect(withMeter(deps, 'p1', 'dance', async () => Promise.reject(new Error('queue down')))).rejects.toThrow('queue down');
    expect(await ledgerSpent(db, 'p1', 'ai_credit')).toBe(0);
  });

  it('stops a family at the hourly safety cap, alerts once, and lets it go on next hour', async () => {
    const { deps, alerts } = await family(0, { ...DEFAULT_AI_CREDITS, safetyCap: { perHour: 2, perDay: 3 } });
    await meterAction(deps, 'p1', 'story_turn');
    await meterAction(deps, 'p1', 'story_turn');
    await expect(meterAction(deps, 'p1', 'story_turn')).rejects.toMatchObject({ status: 429, code: 'AI_SAFETY_CAP', details: { window: 'hour', limit: 2 } });
    await expect(meterAction(deps, 'p1', 'story_turn')).rejects.toMatchObject({ code: 'AI_SAFETY_CAP' });
    expect(alerts).toEqual([{ ownerUid: 'p1', window: 'hour', limit: 2, action: 'story_turn' }]);
    // Another family is not affected.
    await expect(meterAction(deps, 'p2', 'story_turn')).resolves.toBeTruthy();

    deps.setNow(new Date('2026-12-15T11:05:00Z'));
    await meterAction(deps, 'p1', 'story_turn');
    await expect(meterAction(deps, 'p1', 'story_turn')).rejects.toMatchObject({ details: { window: 'day', limit: 3 } });
    expect(alerts.map((a) => a.window)).toEqual(['hour', 'day']);
  });
});

describe('speech through the harness', () => {
  it('reads aloud with the narration model, metered by length; a voice not the family’s falls back to the default', async () => {
    const { db, deps } = await family(1);
    const tts = vi.fn(async (_input: { text: string; voiceId: string; modelId: string }) => Buffer.from('mp3'));
    const call = vi.fn(async (options: { purpose: string; run: (m: { model: string }) => Promise<Buffer> }) => ({
      result: await options.run({ model: 'elevenlabs/eleven_v3' }),
    }));
    const speech = { ...deps, ai: { call } as never, tts };
    const result = await speak(speech, 'p1', { text: 'x'.repeat(1000), voiceId: 'someone-elses-voice' });
    expect(result).toMatchObject({ audioData: Buffer.from('mp3').toString('base64'), mimeType: 'audio/mpeg', voiceId: 'Xb7hH8MSUJpSbSDYk0k2' });
    expect(call.mock.calls[0][0]).toMatchObject({ purpose: 'narration', flowName: 'speech.speak' });
    expect(tts.mock.calls[0][0]).toMatchObject({ modelId: 'eleven_v3', text: expect.stringMatching(/^\[British accent\] x+$/) });
    expect(await ledgerSpent(db, 'p1', 'ai_credit')).toBe(1);
    // No credits left: refused before any call; a failed call gives its credits back.
    await expect(speak(speech, 'p1', { text: 'y'.repeat(1000) })).rejects.toMatchObject({ status: 402 });
    expect(call).toHaveBeenCalledTimes(1);
    await expect(speak(speech, 'p1', { text: '' })).rejects.toMatchObject({ status: 400 });
  });
});
