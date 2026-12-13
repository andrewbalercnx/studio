import { getFeatureFlag } from '@/lib/feature-flags.server';
import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { librarySummary } from '@/server/library/summary';

/**
 * GET /api/library/summary — the caller's Story and Book counts, in total and
 * per child, as the lists show them. For count badges that link to those lists.
 * Response: `{ ok: true, data: { totals: {stories, books}, byChild: {[childId]: {stories, books}}, personalStyles } }`;
 * `personalStyles` is the family's picture Style count, null while `personal_styles` is off.
 */
export const GET = withRoute({ auth: 'user', name: 'library.summary' }, async ({ user }) =>
  librarySummary(await getDb(), user.uid, {
    personalStyles: await getFeatureFlag('personal_styles', { uid: user.uid, email: user.email ?? undefined }),
  })
);
