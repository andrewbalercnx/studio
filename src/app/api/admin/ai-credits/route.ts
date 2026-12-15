import { FieldValue } from 'firebase-admin/firestore';
import { aiCreditsSchema } from '@/lib/ai-credits';
import { aiCreditsConfig } from '@/server/entitlements/ai-meter';
import { getConfig, invalidateConfig } from '@/server/config/config-service';
import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';

/** GET /api/admin/ai-credits — AI credit prices per action and the per-family safety cap (`config/aiCredits`). Admin only. */
export const GET = withRoute({ auth: 'admin', name: 'admin.aiCredits.get' }, async () => getConfig(aiCreditsConfig));

const Body = aiCreditsSchema.pick({ prices: true, safetyCap: true });

/** PUT /api/admin/ai-credits — replace the credit prices and the safety cap. Admin only. */
export const PUT = withRoute({ auth: 'admin', body: Body, name: 'admin.aiCredits.put' }, async ({ user, body }) => {
  const db = await getDb();
  await db.doc(aiCreditsConfig.path).set({
    prices: body.prices,
    safetyCap: body.safetyCap,
    updatedBy: user.email ?? user.uid,
    updatedAt: FieldValue.serverTimestamp(),
  });
  invalidateConfig(aiCreditsConfig);
  return getConfig(aiCreditsConfig);
});
