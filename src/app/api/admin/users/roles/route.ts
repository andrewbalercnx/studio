import { withRoute } from '@/server/http';
import { getRolesAuth, listRoles } from '@/server/users';

/**
 * GET /api/admin/users/roles — admin and writer roles of every account that has
 * one, read from the custom claims (admin only).
 * Response: `{ ok: true, data: { byUid: { [uid]: { isAdmin, isWriter } } } }`.
 */
export const GET = withRoute({ auth: 'admin', name: 'admin.users.roles.list' }, async () => ({
  byUid: await listRoles(await getRolesAuth()),
}));
