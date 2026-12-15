/**
 * Storypic's MCP server for writers and admins: OAuth (./oauth.ts), the
 * endpoint (./server.ts), the per-call guard (./guard.ts) and the tools
 * (./tools.ts). Routes build their dependencies with `mcpDeps()`.
 */
import { getDb } from '../data/db';
import { appBaseUrl } from '../auth-email/password-reset';
import type { OAuthDeps, UserRoles } from './oauth';

/** Roles from the Firebase user record (not a cached ID token): the claim is the one source of truth. */
async function loadRoles(uid: string): Promise<UserRoles | null> {
  const { getAuth } = await import('firebase-admin/auth');
  try {
    const user = await getAuth().getUser(uid);
    if (user.disabled) return null;
    const claims = user.customClaims ?? {};
    return { email: user.email ?? null, isAdmin: claims.isAdmin === true, isWriter: claims.isWriter === true };
  } catch (error) {
    if ((error as { code?: string })?.code === 'auth/user-not-found') return null;
    throw error;
  }
}

export async function mcpDeps(): Promise<OAuthDeps> {
  const db = await getDb(); // also initialises the Admin app for getAuth()
  return { db, baseUrl: appBaseUrl(), loadRoles };
}

export * from './oauth';
export * from './server';
