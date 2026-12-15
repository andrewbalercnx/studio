import { getDb } from '@/server/data/db';
import { NotFoundError } from '@/server/errors';
import { withRoute } from '@/server/http';
import { revokeGrant } from '@/server/mcp/oauth';

/** DELETE /api/admin/mcp/grants/{grantId} — ends an MCP connection; its tokens stop working at once. Admin. */
export const DELETE = withRoute<'admin', undefined, { grantId: string }>(
  { auth: 'admin', name: 'admin.mcp.grants.revoke' },
  async ({ user, params }) => {
    const revoked = await revokeGrant(await getDb(), params.grantId, { by: `admin:${user.uid}`, reason: 'revoked by an admin' });
    if (!revoked) throw new NotFoundError('No active connection with that id', { code: 'GRANT_NOT_FOUND' });
    return { revoked: true };
  }
);
