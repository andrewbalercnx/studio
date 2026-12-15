import { getModerationDeps, suspendInputSchema, suspendPersonalStyle } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/**
 * POST /api/admin/personal-styles/{styleId}/suspend — pause a family's Style at once: no new Books,
 * redraws, print preparation or print orders in it. Emails the family the notice. Body:
 * `{ reason: 'report' | 'check', note?, reportId? }`. 409 STYLE_NOT_SUSPENDABLE. Admin only.
 */
export const POST = withRoute<'admin', typeof suspendInputSchema, { styleId: string }>(
  { auth: 'admin', body: suspendInputSchema, name: 'admin.personalStyles.suspend' },
  async ({ user, params, body }) => suspendPersonalStyle(await getModerationDeps(), user, params.styleId, body)
);
