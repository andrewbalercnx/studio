import { z } from 'zod';
import { withRoute } from '@/server/http';
import { checkAuthorizeRequest, mcpDeps } from '@/server/mcp';

export const dynamic = 'force-dynamic';

const Body = z.object({ params: z.record(z.string()) });

/**
 * POST /api/oauth/authorize/check — the consent page (/oauth/authorize) asks
 * whether its query is a valid MCP sign-in request. Public. Answers
 * `{ kind: 'consent', request }` (show the consent screen),
 * `{ kind: 'redirect', redirectTo }` (send the error back to the app) or
 * `{ kind: 'error', message }` (show it; the app's address is not trusted).
 */
export const POST = withRoute({ auth: 'public', body: Body, name: 'oauth.authorize.check' }, async ({ body }) => {
  return checkAuthorizeRequest(await mcpDeps(), body.params);
});
