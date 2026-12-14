/**
 * What an AI call costs us, estimated from its log (docs/sprints/purchasing/PLAN.md, phase 1a).
 *
 * The price table lives in `config/aiPricing` (admin-edited on /admin/ai-costs), keyed by the model
 * id the harness logs. Costs are worked out when a report is read, never stored on the log, so a
 * corrected price applies to every call still in the logs (they expire after 90 days).
 *
 * Prices are in US dollars, as Google, ElevenLabs and fal.ai bill; `usdToGbp` converts for display.
 * A model with no price is reported as "unpriced", never as free.
 */
import { aiPricingSchema, type AIPricing } from '@/lib/ai-costs';
import { defineConfig } from '../config/config-service';

export { aiPricingSchema, modelPriceSchema, type AIPricing, type ModelPrice } from '@/lib/ai-costs';

/**
 * Starting prices. Only the Gemini Flash text rate is filled in, from published rate guides read on
 * 2026-12-14 (a promotional rate said to double on 2027-01-01); every other model starts unpriced
 * until an admin enters the price from the provider's bill or price page.
 */
export const DEFAULT_AI_PRICING: AIPricing = {
  models: {
    'googleai/gemini-3.8-flash': { inputPerMTokUsd: 0.75, outputPerMTokUsd: 3.75 },
  },
  usdToGbp: null,
};

export const aiPricingConfig = defineConfig({
  path: 'config/aiPricing',
  schema: aiPricingSchema,
  defaults: DEFAULT_AI_PRICING,
  ttlMs: 60_000,
});

export type AICallKind = 'text' | 'image' | 'tts' | 'video';

/** The parts of an `aiFlowLogs` entry a cost is worked out from. */
export type CostedCall = {
  modelName: string | null;
  kind: AICallKind | null;
  status: string | null;
  usage?: { inputTokens?: number | null; outputTokens?: number | null; thoughtsTokens?: number | null } | null;
  units?: { images?: number; characters?: number; clips?: number } | null;
};

export type CallCost = { usd: number } | { usd: null; unpriced: string };

/** Estimated cost of one call; `unpriced` names what price is missing. Pure. */
export function estimateCallCost(call: CostedCall, pricing: Pick<AIPricing, 'models'>): CallCost {
  const model = call.modelName ?? '';
  const price = pricing.models[model];
  if (!price) return { usd: null, unpriced: model || 'unknown model' };
  const tokensIn = call.usage?.inputTokens ?? 0;
  const tokensOut = (call.usage?.outputTokens ?? 0) + (call.usage?.thoughtsTokens ?? 0);
  switch (call.kind) {
    case 'image': {
      const images = call.units?.images ?? 0;
      if (images > 0 && price.perImageUsd === undefined) return { usd: null, unpriced: `${model} per image` };
      return { usd: images * (price.perImageUsd ?? 0) + (tokensIn / 1e6) * (price.inputPerMTokUsd ?? 0) };
    }
    case 'tts': {
      if (price.perThousandCharsUsd === undefined) return { usd: null, unpriced: `${model} per 1,000 characters` };
      return { usd: ((call.units?.characters ?? 0) / 1000) * price.perThousandCharsUsd };
    }
    case 'video': {
      if (price.perClipUsd === undefined) return { usd: null, unpriced: `${model} per clip` };
      return { usd: (call.units?.clips ?? 0) * price.perClipUsd };
    }
    default: {
      // Text, and calls logged before `kind` was recorded.
      if (price.inputPerMTokUsd === undefined || price.outputPerMTokUsd === undefined) {
        return { usd: null, unpriced: `${model} per token` };
      }
      return { usd: (tokensIn / 1e6) * price.inputPerMTokUsd + (tokensOut / 1e6) * price.outputPerMTokUsd };
    }
  }
}
