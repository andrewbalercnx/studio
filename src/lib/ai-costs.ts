/**
 * Shapes shared by the AI cost report and its admin page (docs/sprints/purchasing/PLAN.md, phase 1a):
 * the price table stored in `config/aiPricing` and the report from GET /api/admin/ai-costs.
 * Pricing logic lives in src/server/ai/pricing.ts and src/server/ai/costs.ts.
 */
import { z } from 'zod';

const money = z.number().nonnegative();

export const modelPriceSchema = z.object({
  /** Text and image models: per million input tokens. */
  inputPerMTokUsd: money.optional(),
  /** Text models: per million output tokens (thinking tokens are billed as output). */
  outputPerMTokUsd: money.optional(),
  /** Image models: per picture returned. */
  perImageUsd: money.optional(),
  /** Speech: per 1,000 characters read. */
  perThousandCharsUsd: money.optional(),
  /** Video: per clip made. */
  perClipUsd: money.optional(),
});
export type ModelPrice = z.infer<typeof modelPriceSchema>;

export const aiPricingSchema = z.object({
  models: z.record(modelPriceSchema).default({}),
  /** Pounds per dollar, for showing costs in GBP; null shows dollars only. */
  usdToGbp: z.number().positive().nullable().default(null),
  updatedBy: z.string().nullable().optional(),
});
export type AIPricing = z.infer<typeof aiPricingSchema>;

export type CostLine = { calls: number; usd: number; unpricedCalls: number };

export type AICostReport = {
  from: string;
  to: string;
  days: number;
  usdToGbp: number | null;
  total: CostLine;
  /** Models (and the missing price) whose calls could not be priced, most calls first. */
  unpriced: Array<{ what: string; calls: number }>;
  byPurpose: Array<CostLine & { purpose: string }>;
  /** Calls that worked for a Book (cast sheets, page art, print art). A Book's full cost adds its Manuscript's. */
  perBook: { books: number; averageUsd: number; maxUsd: number };
  /** Calls that worked for a Story (creation turns and the finish). */
  perStory: { stories: number; averageUsd: number; maxUsd: number };
  /** Calls that worked for a Manuscript and not a Book (the Book's words, before its pictures). */
  perManuscript: { manuscripts: number; averageUsd: number; maxUsd: number };
  /** The families that cost the most. */
  topFamilies: Array<CostLine & { ownerUid: string }>;
};

