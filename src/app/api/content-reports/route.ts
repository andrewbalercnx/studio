import { contentReportInputSchema, getContentReportDeps, submitContentReport } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/**
 * POST /api/content-reports — the public takedown report (page `/report-content`). No sign-in: a
 * rights holder need not be a user. Always `{ received: true }` for a valid body. Body: `{ name,
 * email, work, whereSeen, link?, statement: true, textVersion }`.
 */
export const POST = withRoute({ auth: 'public', body: contentReportInputSchema, name: 'contentReports.submit' }, async ({ body }) =>
  submitContentReport(await getContentReportDeps(), body)
);
