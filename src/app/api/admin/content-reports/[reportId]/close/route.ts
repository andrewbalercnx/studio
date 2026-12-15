import { closeContentReport, closeReportInputSchema, getContentReportDeps } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/** POST /api/admin/content-reports/{reportId}/close — close a report with what was decided. Body: `{ outcome }`. 409 REPORT_CLOSED. Admin only. */
export const POST = withRoute<'admin', typeof closeReportInputSchema, { reportId: string }>(
  { auth: 'admin', body: closeReportInputSchema, name: 'admin.contentReports.close' },
  async ({ user, params, body }) => closeContentReport(await getContentReportDeps(), user, params.reportId, body.outcome)
);
