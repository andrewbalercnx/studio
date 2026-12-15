import { z } from 'zod';
import { withRoute } from '@/server/http';
import { decideAuthorization, mcpDeps } from '@/server/mcp';

export const dynamic = 'force-dynamic';

const Body = z.object({ params: z.record(z.string()), approve: z.boolean() });

/**
 * POST /api/oauth/authorize — the signed-in user's answer on the consent page.
 * Approve (writers and admins only, by their claim) issues a one-time code;
 * deny sends access_denied. Answers `{ redirectTo }`, where the page sends the
 * browser next.
 */
export const POST = withRoute({ auth: 'user', body: Body, name: 'oauth.authorize' }, async ({ user, body }) => {
  return decideAuthorization(await mcpDeps(), user.uid, body.params, body.approve);
});
