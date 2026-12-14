import { FieldValue } from 'firebase-admin/firestore';
import { DEFAULT_AI_MODELS } from '@/server/ai/model-registry';
import { aiPricingConfig, aiPricingSchema } from '@/server/ai/pricing';
import { getConfig, invalidateConfig } from '@/server/config/config-service';
import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';

async function view() {
  const pricing = await getConfig(aiPricingConfig);
  const models = [...new Set([...Object.values(DEFAULT_AI_MODELS), ...Object.keys(pricing.models)])].sort();
  return { pricing, models };
}

/** GET /api/admin/ai-costs/pricing — the AI price table (`config/aiPricing`) and the models it can price. Admin only. */
export const GET = withRoute({ auth: 'admin', name: 'admin.aiCosts.pricing.get' }, async () => view());

const Body = aiPricingSchema.pick({ models: true, usdToGbp: true });

/** PUT /api/admin/ai-costs/pricing — replace the price table (US dollars) and the GBP rate. Admin only. */
export const PUT = withRoute({ auth: 'admin', body: Body, name: 'admin.aiCosts.pricing.put' }, async ({ user, body }) => {
  const db = await getDb();
  await db.doc(aiPricingConfig.path).set({
    models: body.models,
    usdToGbp: body.usdToGbp ?? null,
    updatedBy: user.email ?? user.uid,
    updatedAt: FieldValue.serverTimestamp(),
  });
  invalidateConfig(aiPricingConfig);
  return view();
});
