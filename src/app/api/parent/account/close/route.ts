import { withRoute } from '@/server/http';
import { closeAccount, getClosureDeps, keepAccount } from '@/server/account-closure';

/**
 * POST /api/parent/account/close — close the family's account. Needs an ID token from a password
 * sign-in in the last five minutes (403 `REAUTH_REQUIRED` otherwise). Everything is deleted after 30
 * days except order and payment records (kept without child data); a live plan stops at the end of
 * its paid month; one email says when. 200 `{ closure: { requestedAt, deletesOn } }`.
 *
 * DELETE /api/parent/account/close — keep the account: nothing is deleted, and a plan the closing
 * stopped renews again. 200 `{ closure: null }`.
 */
export const POST = withRoute({ auth: 'user', name: 'parent.account.close' }, async ({ user }) => ({
  closure: await closeAccount(await getClosureDeps(), user),
}));

export const DELETE = withRoute({ auth: 'user', name: 'parent.account.keep' }, async ({ user }) => {
  await keepAccount(await getClosureDeps(), user);
  return { closure: null };
});
