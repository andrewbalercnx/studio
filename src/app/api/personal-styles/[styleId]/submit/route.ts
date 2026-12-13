import { getPersonalStyleDeps, submitPersonalStyle } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/**
 * POST /api/personal-styles/{styleId}/submit — send a draft to be checked.
 * The pictures are checked, the look described and a sample drawn; the Style
 * becomes `ready`, `held` for a person to look, or returns to `draft` with a
 * reason on each refused picture. 409 NO_IMAGES / IMAGES_REFUSED / STYLE_NOT_EDITABLE.
 */
export const POST = withRoute<'user', undefined, { styleId: string }>({ auth: 'user', name: 'personalStyles.submit' }, async ({ user, params }) =>
  submitPersonalStyle(await getPersonalStyleDeps(), user, params.styleId)
);
