import { findPersonalStyles, getModerationDeps } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/**
 * GET /api/admin/personal-styles/find?q= — any family's Styles with their rights record and audit
 * trail: by Style id (`ps_…`), by the id of a Book made in one, or by family uid. With no `q`, the
 * suspended Styles. Admin only.
 */
export const GET = withRoute({ auth: 'admin', name: 'admin.personalStyles.find' }, async ({ request }) =>
  findPersonalStyles(await getModerationDeps(), new URL(request.url).searchParams.get('q'))
);
