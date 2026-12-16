/**
 * Admin and writer roles. The Firebase custom claim is the one source of
 * truth: the server (`src/server/http/auth.ts`), the security rules and the
 * client (`useAdminStatus`) all read the claim, and nothing is mirrored into
 * `users/{uid}`. Every signed-in account is a parent; there is no parent role.
 */
import type { Auth, UserRecord } from 'firebase-admin/auth';
import { BadRequestError, ConflictError, NotFoundError } from '../errors';

export const ROLES = ['admin', 'writer'] as const;
export type Role = (typeof ROLES)[number];

const CLAIM: Record<Role, 'isAdmin' | 'isWriter'> = { admin: 'isAdmin', writer: 'isWriter' };

export type UserRoles = { isAdmin: boolean; isWriter: boolean };

export type RolesAuth = Pick<Auth, 'getUser' | 'setCustomUserClaims' | 'listUsers'>;

function rolesOf(user: Pick<UserRecord, 'customClaims'>): UserRoles {
  const claims = user.customClaims ?? {};
  return { isAdmin: claims.isAdmin === true, isWriter: claims.isWriter === true };
}

/** Roles of every account that holds one, keyed by uid. Accounts without a role are left out. */
export async function listRoles(auth: RolesAuth): Promise<Record<string, UserRoles>> {
  const byUid: Record<string, UserRoles> = {};
  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(1000, pageToken);
    for (const user of page.users) {
      const roles = rolesOf(user);
      if (roles.isAdmin || roles.isWriter) byUid[user.uid] = roles;
    }
    pageToken = page.pageToken;
  } while (pageToken);
  return byUid;
}

/**
 * Grant or revoke one role by setting the custom claim. Other claims are kept.
 * An admin cannot remove their own admin role, so the last admin cannot lock
 * everyone out. The change reaches the user's browser when their ID token next
 * refreshes (sign out and in, or within the hour).
 */
export async function setRole(
  auth: RolesAuth,
  actorUid: string,
  uid: string,
  role: Role,
  grant: boolean
): Promise<UserRoles> {
  if (!ROLES.includes(role)) throw new BadRequestError(`Unknown role: ${role}`);
  if (!grant && role === 'admin' && uid === actorUid) {
    throw new ConflictError('You cannot remove your own admin role');
  }
  let user: UserRecord;
  try {
    user = await auth.getUser(uid);
  } catch (error) {
    if ((error as { code?: string })?.code === 'auth/user-not-found') throw new NotFoundError('No such user');
    throw error;
  }
  const claims: Record<string, unknown> = { ...(user.customClaims ?? {}) };
  if (grant) claims[CLAIM[role]] = true;
  else delete claims[CLAIM[role]];
  await auth.setCustomUserClaims(uid, claims);
  return rolesOf({ customClaims: claims });
}

/** The Admin SDK Auth, with the Admin app initialised. */
export async function getRolesAuth(): Promise<RolesAuth> {
  const { initFirebaseAdminApp } = await import('@/firebase/admin/app');
  const { getAuth } = await import('firebase-admin/auth');
  await initFirebaseAdminApp();
  return getAuth();
}
