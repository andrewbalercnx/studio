import { getDb } from '@/server/data/db';
import { withRoute } from '@/server/http';
import { listActiveGrants } from '@/server/mcp/oauth';

/** GET /api/admin/mcp/grants — active MCP connections (who, which app, when last used). Admin. */
export const GET = withRoute({ auth: 'admin', name: 'admin.mcp.grants' }, async () => {
  return { grants: await listActiveGrants(await getDb()) };
});
