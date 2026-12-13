import { getContentReportDeps, listContentReports } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/** GET /api/admin/content-reports — takedown reports, open first (oldest first), then the latest closed. Admin only. */
export const GET = withRoute({ auth: 'admin', name: 'admin.contentReports.list' }, async () => listContentReports(await getContentReportDeps()));
