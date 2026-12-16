import { describe, expect, it } from 'vitest';
import { listRoles, setRole, type RolesAuth } from '../roles';
import { dropPlan } from '../../../../scripts/drop-user-roles.mjs';

function fakeAuth(users: Record<string, Record<string, unknown> | undefined>, pageSize = 2) {
  const claims = { ...users };
  const auth = {
    async getUser(uid: string) {
      if (!(uid in claims)) throw Object.assign(new Error('missing'), { code: 'auth/user-not-found' });
      return { uid, customClaims: claims[uid] };
    },
    async setCustomUserClaims(uid: string, value: Record<string, unknown> | null) {
      claims[uid] = value ?? undefined;
    },
    async listUsers(max = 1000, pageToken?: string) {
      const uids = Object.keys(claims);
      const start = pageToken ? Number(pageToken) : 0;
      const end = Math.min(start + Math.min(max, pageSize), uids.length);
      return {
        users: uids.slice(start, end).map((uid) => ({ uid, customClaims: claims[uid] })),
        pageToken: end < uids.length ? String(end) : undefined,
      };
    },
  } as unknown as RolesAuth;
  return { auth, claims };
}

describe('setRole', () => {
  it('grants a role by setting the claim and keeps other claims', async () => {
    const { auth, claims } = fakeAuth({ a: { isAdmin: true }, u: { other: 'x' } });
    expect(await setRole(auth, 'a', 'u', 'writer', true)).toEqual({ isAdmin: false, isWriter: true });
    expect(claims.u).toEqual({ other: 'x', isWriter: true });
  });

  it('revokes a role by removing the claim', async () => {
    const { auth, claims } = fakeAuth({ a: { isAdmin: true }, u: { isAdmin: true, isWriter: true } });
    expect(await setRole(auth, 'a', 'u', 'admin', false)).toEqual({ isAdmin: false, isWriter: true });
    expect(claims.u).toEqual({ isWriter: true });
  });

  it('refuses to remove the caller’s own admin role', async () => {
    const { auth, claims } = fakeAuth({ a: { isAdmin: true } });
    await expect(setRole(auth, 'a', 'a', 'admin', false)).rejects.toMatchObject({ status: 409 });
    expect(claims.a).toEqual({ isAdmin: true });
  });

  it('answers 404 for an unknown user', async () => {
    const { auth } = fakeAuth({ a: { isAdmin: true } });
    await expect(setRole(auth, 'a', 'nobody', 'writer', true)).rejects.toMatchObject({ status: 404 });
  });
});

describe('listRoles', () => {
  it('lists every account with a role across pages, and leaves the rest out', async () => {
    const { auth } = fakeAuth({ a: { isAdmin: true }, p1: undefined, w: { isWriter: true }, p2: { isAdmin: 'true' }, p3: {} });
    expect(await listRoles(auth)).toEqual({
      a: { isAdmin: true, isWriter: false },
      w: { isAdmin: false, isWriter: true },
    });
  });
});

describe('drop-user-roles dropPlan', () => {
  it('drops the roles map and flat role fields', () => {
    expect(dropPlan({ email: 'a', roles: { isAdmin: false, isWriter: false, isParent: true } }).fields).toEqual(['roles']);
    expect(dropPlan({ isAdmin: false, isWriter: true }, { isWriter: true }).fields).toEqual(['isAdmin', 'isWriter']);
    expect(dropPlan({ email: 'a' })).toEqual({ fields: [], notInClaim: [] });
  });

  it('lists roles the document gave that the claim never did', () => {
    expect(dropPlan({ roles: { isAdmin: true, isWriter: true } }, { isAdmin: true }).notInClaim).toEqual(['writer']);
    expect(dropPlan({ roles: { isAdmin: true } }, {}).notInClaim).toEqual(['admin']);
    expect(dropPlan({ roles: { isAdmin: true, isWriter: true } }, { isAdmin: true, isWriter: true }).notInClaim).toEqual([]);
  });
});
