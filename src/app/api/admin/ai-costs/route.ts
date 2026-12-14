import { aiCostReport } from '@/server/ai/costs';
import { aiPricingConfig } from '@/server/ai/pricing';
import { getConfig } from '@/server/config/config-service';
import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';

/**
 * GET /api/admin/ai-costs?days=30 — what the AI calls of the last `days` (1–90, default 30) cost:
 * by purpose, per Book, per story and the top 20 families, priced with `config/aiPricing`.
 * Calls whose model has no price are counted as unpriced, never as free. Admin only.
 */
export const GET = withRoute({ auth: 'admin', name: 'admin.aiCosts.report' }, async ({ request }) => {
  const days = Number(new URL(request.url).searchParams.get('days') ?? 30);
  return aiCostReport(await getDb(), await getConfig(aiPricingConfig), Number.isFinite(days) ? days : 30, new Date());
});

