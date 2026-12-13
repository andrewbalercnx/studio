import { getModerationDeps, moderationNoteSchema, removePersonalStyle } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/**
 * POST /api/admin/personal-styles/{styleId}/remove — delete a family's Style after review: its files
 * go at once, the rights record stays. Body: `{ note?, reportId? }`. 409 STYLE_DELETED. Admin only.
 */
export const POST = withRoute<'admin', typeof moderationNoteSchema, { styleId: string }>(
  { auth: 'admin', body: moderationNoteSchema, name: 'admin.personalStyles.remove' },
  async ({ user, params, body }) => removePersonalStyle(await getModerationDeps(), user, params.styleId, body)
);
