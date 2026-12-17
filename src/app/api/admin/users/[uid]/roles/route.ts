import { z } from 'zod';
import { withRoute } from '@/server/http';
import { ROLES, getRolesAuth, setRole } from '@/server/users';

const Body = z.object({ role: z.enum(ROLES), grant: z.boolean() });

/**
 * PUT /api/admin/users/{uid}/roles — grant or revoke the admin or writer role
 * by setting the user's custom claim (admin only). Response: `{ ok: true, data: { isAdmin, isWriter } }`.
 */
export const PUT = withRoute<'admin', typeof Body, { uid: string }>(
  { auth: 'admin', body: Body, name: 'admin.users.roles.set' },
  async ({ user, body, params }) => setRole(await getRolesAuth(), user.uid, params.uid, body.role, body.grant)
);
