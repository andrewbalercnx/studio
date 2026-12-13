import { getPersonalStyleReviewDeps, reviewInputSchema, reviewPersonalStyle } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/**
 * POST /api/admin/personal-styles/{styleId}/review — decide a held Style.
 * Pictures stage: `{ images: [{ imageId, decision }], reason? }`, one decision per held picture.
 * Sample stage: `{ decision, reason? }`. 409 STYLE_NOT_HELD when it is no longer waiting. Admin only.
 */
export const POST = withRoute<'admin', typeof reviewInputSchema, { styleId: string }>(
  { auth: 'admin', body: reviewInputSchema, name: 'admin.personalStyles.review' },
  async ({ user, params, body }) => reviewPersonalStyle(await getPersonalStyleReviewDeps(), user, params.styleId, body)
);
