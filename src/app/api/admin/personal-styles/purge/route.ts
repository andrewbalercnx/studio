import { getModerationDeps, purgeFamilyPersonalStyles, purgeInputSchema } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/**
 * POST /api/admin/personal-styles/purge — delete every Style of one family (account closure or an
 * erasure request): files gone, each rights record kept. Body: `{ ownerUid, note? }`. Admin only.
 */
export const POST = withRoute<'admin', typeof purgeInputSchema>(
  { auth: 'admin', body: purgeInputSchema, name: 'admin.personalStyles.purge' },
  async ({ user, body }) => purgeFamilyPersonalStyles(await getModerationDeps(), user, body.ownerUid, body.note?.trim() || null)
);
