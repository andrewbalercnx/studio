import { getModerationDeps, moderationNoteSchema, unsuspendPersonalStyle } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/**
 * POST /api/admin/personal-styles/{styleId}/unsuspend — lift a pause: `ready` again if it was ready,
 * otherwise `draft`. Body: `{ note?, reportId? }`. 409 STYLE_NOT_SUSPENDED. Admin only.
 */
export const POST = withRoute<'admin', typeof moderationNoteSchema, { styleId: string }>(
  { auth: 'admin', body: moderationNoteSchema, name: 'admin.personalStyles.unsuspend' },
  async ({ user, params, body }) => unsuspendPersonalStyle(await getModerationDeps(), user, params.styleId, body)
);
