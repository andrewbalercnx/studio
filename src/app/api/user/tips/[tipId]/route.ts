import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { claimTip } from '@/server/users/tips';

/**
 * POST /api/user/tips/{tipId} — the family reached a surface with an in-context tip
 * (`storyCreation`, `artGeneration`). Marks it seen in `users/{uid}.tipsSeen` and answers
 * `{ show: true }` only the first time, so a tip shows once per account. 400 `UNKNOWN_TIP`.
 */
export const POST = withRoute<'user', undefined, { tipId: string }>({ auth: 'user', name: 'user.tips.claim' }, async ({ user, params }) =>
  claimTip(await getDb(), user.uid, params.tipId)
);
