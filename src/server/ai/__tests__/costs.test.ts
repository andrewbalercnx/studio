import { describe, expect, it } from 'vitest';
import { callUnits } from '../harness';
import { buildCostReport, loggedCallFrom, type LoggedCall } from '../costs';
import { estimateCallCost, type AIPricing } from '../pricing';

const pricing: AIPricing = {
  models: {
    'googleai/flash': { inputPerMTokUsd: 1, outputPerMTokUsd: 4 },
    'googleai/image': { perImageUsd: 0.04, inputPerMTokUsd: 1 },
    'elevenlabs/v3': { perThousandCharsUsd: 0.2 },
  },
  usdToGbp: 0.8,
};

const call = (over: Partial<LoggedCall>): LoggedCall => ({
  modelName: 'googleai/flash',
  kind: 'text',
  status: 'success',
  usage: null,
  units: null,
  purpose: 'creation.text',
  bookId: null,
  manuscriptId: null,
  storyId: null,
  ownerUid: null,
  ...over,
});

describe('estimateCallCost', () => {
  it('prices text by tokens, thinking billed as output', () => {
    const cost = estimateCallCost(call({ usage: { inputTokens: 1_000_000, outputTokens: 500_000, thoughtsTokens: 500_000 } }), pricing);
    expect(cost.usd).toBeCloseTo(1 + 4);
  });

  it('prices pictures per image plus input tokens', () => {
    const cost = estimateCallCost(call({ modelName: 'googleai/image', kind: 'image', units: { images: 1 }, usage: { inputTokens: 1000 } }), pricing);
    expect(cost.usd).toBeCloseTo(0.04 + 0.001);
  });

  it('prices speech per 1,000 characters', () => {
    expect(estimateCallCost(call({ modelName: 'elevenlabs/v3', kind: 'tts', units: { characters: 2500 } }), pricing).usd).toBeCloseTo(0.5);
  });

  it('never treats a missing price as free', () => {
    expect(estimateCallCost(call({ modelName: 'fal-ai/kling', kind: 'video', units: { clips: 1 } }), pricing)).toEqual({ usd: null, unpriced: 'fal-ai/kling' });
    expect(estimateCallCost(call({ modelName: 'elevenlabs/v3', kind: 'image', units: { images: 1 } }), pricing)).toEqual({
      usd: null,
      unpriced: 'elevenlabs/v3 per image',
    });
  });
});

describe('callUnits', () => {
  it('counts a picture or clip only when the call succeeded, and the characters read', () => {
    expect(callUnits('image', true, 'p')).toEqual({ images: 1 });
    expect(callUnits('image', false, 'p')).toEqual({ images: 0 });
    expect(callUnits('video', true, 'p')).toEqual({ clips: 1 });
    expect(callUnits('tts', true, 'Hello')).toEqual({ characters: 5 });
    expect(callUnits('text', true, 'Hello')).toBeUndefined();
  });
});

describe('buildCostReport', () => {
  const window = { from: new Date('2026-12-01'), to: new Date('2026-12-14'), days: 13 };

  it('totals by purpose, per Book, per story and by family, and lists unpriced calls', () => {
    const report = buildCostReport(
      [
        call({ purpose: 'book.pageArt', modelName: 'googleai/image', kind: 'image', units: { images: 1 }, bookId: 'b1', ownerUid: 'u1' }),
        call({ purpose: 'book.pageArt', modelName: 'googleai/image', kind: 'image', units: { images: 1 }, bookId: 'b1', ownerUid: 'u1' }),
        call({ purpose: 'book.pageArt', modelName: 'googleai/image', kind: 'image', units: { images: 1 }, bookId: 'b2', ownerUid: 'u2' }),
        call({ purpose: 'manuscript.text', usage: { inputTokens: 100_000 }, manuscriptId: 'm1' }),
        call({ purpose: 'creation.text', usage: { inputTokens: 1_000_000 }, storyId: 's1', ownerUid: 'u1' }),
        call({ purpose: 'likeness.animate', modelName: 'fal-ai/kling', kind: 'video', units: { clips: 1 }, ownerUid: 'u2' }),
      ],
      pricing,
      window
    );
    expect(report.total.calls).toBe(6);
    expect(report.total.unpricedCalls).toBe(1);
    expect(report.total.usd).toBeCloseTo(0.12 + 1 + 0.1);
    expect(report.perManuscript).toEqual({ manuscripts: 1, averageUsd: expect.closeTo(0.1), maxUsd: expect.closeTo(0.1) });
    expect(report.unpriced).toEqual([{ what: 'fal-ai/kling', calls: 1 }]);
    expect(report.byPurpose[0].purpose).toBe('creation.text');
    expect(report.perBook).toEqual({ books: 2, averageUsd: expect.closeTo(0.06), maxUsd: expect.closeTo(0.08) });
    expect(report.perStory.stories).toBe(1);
    expect(report.topFamilies.map((f) => f.ownerUid)).toEqual(['u1', 'u2']);
    expect(report.usdToGbp).toBe(0.8);
  });
});

describe('loggedCallFrom', () => {
  it('reads a log written before kind was recorded that carries an image as one picture', () => {
    const logged = loggedCallFrom({ modelName: 'googleai/image', status: 'success', imageUrl: 'https://x', parentId: 'u1' });
    expect(logged.kind).toBe('image');
    expect(logged.units).toEqual({ images: 1 });
    expect(logged.ownerUid).toBe('u1');
  });
});
