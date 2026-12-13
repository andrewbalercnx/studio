import { getFeatureFlag } from '@/lib/feature-flags.server';
import { listBookStyles } from '@/server/catalog';
import { ageInYears, getCreationReadDb, requireOwnChild } from '@/server/creation';
import { withRoute } from '@/server/http';

/**
 * GET /api/book-styles[?childId=] — the Styles a child can choose for a Book:
 * the family's own `ready` Styles first (while `personal_styles` is on), then
 * the curated ones, each with `kind`. With `childId` (the caller's child;
 * persona scope applies) both are filtered to that child's age on the server.
 * Response: `{ ok: true, data: { styles: BookStyleChoice[], familyCount } }`.
 */
export const GET = withRoute({ auth: 'user', name: 'book-styles.list' }, async ({ user, request }) => {
  const db = await getCreationReadDb();
  const childId = new URL(request.url).searchParams.get('childId');
  let ownerUid = user.uid;
  let age: number | null = null;
  if (childId) {
    const child = await requireOwnChild(db, user, childId);
    ownerUid = child.ownerUid;
    age = ageInYears(child.data.dateOfBirth, new Date());
  }
  const includePersonal = await getFeatureFlag('personal_styles', { uid: user.uid, email: user.email ?? undefined });
  return listBookStyles(db, { ownerUid, age, includePersonal });
});
