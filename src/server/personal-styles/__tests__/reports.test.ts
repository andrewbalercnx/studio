import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeFirestore } from '../../testing/fake-firestore';
import type { VerifiedUser } from '../../http/auth';
import {
  CURRENT_TAKEDOWN_VERSION,
  MAX_REPORTS_PER_EMAIL_PER_DAY,
  closeContentReport,
  contentReportInputSchema,
  listContentReports,
  openContentReportCount,
  submitContentReport,
  type ContentReportDeps,
} from '../reports';

const admin: VerifiedUser = { uid: 'admin1', email: null, claims: { uid: 'admin1' } as unknown as VerifiedUser['claims'] };
const body = (overrides: Record<string, unknown> = {}) =>
  contentReportInputSchema.parse({
    name: 'Rights Co',
    email: 'claims@rights.test',
    work: 'Our character Sunny Bear, see our site.',
    whereSeen: 'A printed book a customer showed us.',
    link: 'https://rights.test/sunny',
    statement: true,
    textVersion: CURRENT_TAKEDOWN_VERSION,
    ...overrides,
  });

let fake: FakeFirestore;
let deps: ContentReportDeps;
let clock: Date;

beforeEach(() => {
  fake = new FakeFirestore();
  clock = new Date('2026-12-14T09:00:00Z');
  deps = { db: fake.asFirestore(), now: () => clock };
});

describe('the public report', () => {
  it('needs the ticked statement and the current page version', () => {
    expect(contentReportInputSchema.safeParse({ ...body(), statement: false }).success).toBe(false);
    expect(contentReportInputSchema.safeParse({ ...body(), textVersion: 'old' }).success).toBe(false);
    expect(contentReportInputSchema.safeParse({ ...body(), link: '' }).success).toBe(true);
  });

  it('stores an open report, drops a bot quietly, and stops one address after its daily limit', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await submitContentReport(deps, body())).toEqual({ received: true });
    expect(await submitContentReport(deps, body({ website: 'http://spam.test' }))).toEqual({ received: true });
    let list = await listContentReports(deps);
    expect(list.openCount).toBe(1);
    expect(list.reports[0]).toMatchObject({ status: 'open', name: 'Rights Co', link: 'https://rights.test/sunny', styleIds: [] });

    for (let i = 1; i < MAX_REPORTS_PER_EMAIL_PER_DAY + 2; i++) await submitContentReport(deps, body({ email: 'CLAIMS@rights.test' }));
    expect(await openContentReportCount(deps)).toBe(MAX_REPORTS_PER_EMAIL_PER_DAY);
    clock = new Date('2026-12-15T09:30:00Z');
    await submitContentReport(deps, body());
    expect(await openContentReportCount(deps)).toBe(MAX_REPORTS_PER_EMAIL_PER_DAY + 1);
  });
});

describe('closing a report', () => {
  it('records the outcome and who closed it, once', async () => {
    await submitContentReport(deps, body());
    const [report] = (await listContentReports(deps)).reports;
    const closed = await closeContentReport(deps, admin, report.reportId, 'Style removed; reporter told');
    expect(closed).toMatchObject({ status: 'closed', outcome: 'Style removed; reporter told', closedBy: 'admin1' });
    expect(await openContentReportCount(deps)).toBe(0);
    expect((await listContentReports(deps)).reports.map((r) => r.status)).toEqual(['closed']);
    await expect(closeContentReport(deps, admin, report.reportId, 'again')).rejects.toMatchObject({ status: 409, code: 'REPORT_CLOSED' });
    await expect(closeContentReport(deps, admin, 'nope', 'x')).rejects.toMatchObject({ status: 404 });
  });
});
