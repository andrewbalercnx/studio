import { getPersonalStyleReviewDeps, listHeldPersonalStyles } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/** GET /api/admin/personal-styles — family Styles held for a person to look at, oldest first, with each picture's check and the parent's source answer. Admin only. */
export const GET = withRoute({ auth: 'admin', name: 'admin.personalStyles.held' }, async () => listHeldPersonalStyles(await getPersonalStyleReviewDeps()));
