/**
 * Storypic's OAuth 2.1 authorization server for MCP clients (claude.ai, Claude Code).
 *
 * - Authorization code with S256 PKCE; clients identified by an allowlisted
 *   Client ID Metadata Document (./clients.ts). Public clients only.
 * - Consent is given by a signed-in Storypic account whose Firebase custom claim
 *   says writer or admin. The claim is read again on every token use, so
 *   `scripts/set-admin.mjs --revoke` cuts access on the next call.
 * - Tokens are opaque random strings; only their SHA-256 is stored
 *   (`mcpTokens/{hash}`), under a grant (`mcpGrants/{grantId}`) that an admin
 *   can revoke. Access tokens last an hour, refresh tokens 30 days and rotate on
 *   use; presenting a used refresh token again revokes the whole grant.
 */
import { createHash, randomBytes } from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { BadRequestError, ForbiddenError, UnauthenticatedError } from '../errors';
import { loadClientMetadata, redirectUriAllowed, type FetchLike } from './clients';

export const ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const AUTH_CODE_TTL_MS = 5 * 60 * 1000;

/** `content`: story types and story tests. Roles still come from the claim; a scope can only narrow. */
export const MCP_SCOPES = ['content'] as const;
export type McpScope = (typeof MCP_SCOPES)[number];
const GRANTABLE_SCOPES = new Set<string>([...MCP_SCOPES, 'offline_access']);

export const GRANTS = 'mcpGrants';
export const TOKENS = 'mcpTokens';
export const AUTH_CODES = 'mcpAuthCodes';

export type UserRoles = { email: string | null; isAdmin: boolean; isWriter: boolean };

export type OAuthDeps = {
  db: Firestore;
  baseUrl: string;
  now?: () => number;
  fetch?: FetchLike;
  /** Fresh roles from the Firebase user record; null when the user is gone or disabled. */
  loadRoles: (uid: string) => Promise<UserRoles | null>;
};

export function mcpResourceUrl(baseUrl: string): string {
  return `${baseUrl}/api/mcp`;
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function newSecret(): string {
  return randomBytes(32).toString('base64url');
}

function nowOf(deps: { now?: () => number }): number {
  return (deps.now ?? Date.now)();
}

/** An error the token and revoke endpoints return in RFC 6749 §5.2 shape. */
export class OAuthError extends Error {
  constructor(
    readonly error: 'invalid_request' | 'invalid_client' | 'invalid_grant' | 'unsupported_grant_type' | 'invalid_scope' | 'invalid_target',
    readonly description: string,
    readonly status = 400
  ) {
    super(description);
  }
}

// ---------------------------------------------------------------------------
// Authorize
// ---------------------------------------------------------------------------

export const authorizeParamsSchema = z.object({
  response_type: z.string().optional(),
  client_id: z.string().min(1).max(500),
  redirect_uri: z.string().min(1).max(2000),
  code_challenge: z.string().optional(),
  code_challenge_method: z.string().optional(),
  state: z.string().max(2000).optional(),
  scope: z.string().max(500).optional(),
  resource: z.string().max(500).optional(),
});
export type AuthorizeParams = z.infer<typeof authorizeParamsSchema>;

export type CheckedAuthorize = {
  clientId: string;
  clientHost: string;
  clientName: string | null;
  redirectUri: string;
  redirectHost: string;
  /** True for a localhost callback: any local program could be listening there. */
  loopback: boolean;
  scopes: string[];
  codeChallenge: string;
  state: string | null;
  resource: string;
};

/**
 * The outcome of checking an authorize request: either it may go to consent,
 * or the client must be sent back with an error (only once the redirect URI is
 * trusted), or the error is shown on our page because we cannot trust where to
 * send it.
 */
export type AuthorizeCheck =
  | { kind: 'consent'; request: CheckedAuthorize }
  | { kind: 'redirect'; redirectTo: string }
  | { kind: 'error'; message: string };

function redirectWith(redirectUri: string, params: Record<string, string | null | undefined>): string {
  const url = new URL(redirectUri);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, value);
  }
  return url.toString();
}

export async function checkAuthorizeRequest(deps: OAuthDeps, raw: unknown): Promise<AuthorizeCheck> {
  const parsed = authorizeParamsSchema.safeParse(raw);
  if (!parsed.success) return { kind: 'error', message: 'The sign-in link is incomplete. Start again from the app.' };
  const params = parsed.data;

  let client;
  try {
    client = await loadClientMetadata(params.client_id, { fetch: deps.fetch, now: deps.now });
  } catch (error) {
    return { kind: 'error', message: (error as Error).message };
  }
  if (!redirectUriAllowed(client.redirectUris, params.redirect_uri)) {
    return { kind: 'error', message: 'The app asked to return to an address it has not registered.' };
  }

  const fail = (error: string, description: string): AuthorizeCheck => ({
    kind: 'redirect',
    redirectTo: redirectWith(params.redirect_uri, {
      error,
      error_description: description,
      state: params.state,
      iss: deps.baseUrl,
    }),
  });

  if (params.response_type !== 'code') return fail('unsupported_response_type', 'Only response_type=code is supported');
  if (!params.code_challenge || params.code_challenge_method !== 'S256') {
    return fail('invalid_request', 'PKCE with code_challenge_method=S256 is required');
  }
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(params.code_challenge)) {
    return fail('invalid_request', 'code_challenge is malformed');
  }
  const requested = (params.scope ?? '').split(' ').filter(Boolean);
  if (requested.some((scope) => !GRANTABLE_SCOPES.has(scope))) return fail('invalid_scope', 'Unknown scope requested');
  const scopes = requested.filter((scope) => scope !== 'offline_access');
  const resource = mcpResourceUrl(deps.baseUrl);
  if (params.resource !== undefined && params.resource !== resource) {
    return fail('invalid_target', `The only resource is ${resource}`);
  }

  const redirect = new URL(params.redirect_uri);
  return {
    kind: 'consent',
    request: {
      clientId: client.clientId,
      clientHost: client.clientHost,
      clientName: client.clientName,
      redirectUri: params.redirect_uri,
      redirectHost: redirect.host,
      loopback: redirect.protocol === 'http:',
      scopes: scopes.length > 0 ? scopes : [...MCP_SCOPES],
      codeChallenge: params.code_challenge,
      state: params.state ?? null,
      resource,
    },
  };
}

function privileged(roles: UserRoles | null): roles is UserRoles {
  return roles !== null && (roles.isAdmin || roles.isWriter);
}

/**
 * The signed-in user's answer on the consent page. Approve issues a one-time
 * code (stored hashed, five minutes); deny sends access_denied. Only a writer
 * or admin may approve.
 */
export async function decideAuthorization(
  deps: OAuthDeps,
  uid: string,
  raw: unknown,
  approve: boolean
): Promise<{ redirectTo: string }> {
  const check = await checkAuthorizeRequest(deps, raw);
  if (check.kind === 'error') throw new BadRequestError(check.message, { code: 'INVALID_AUTHORIZE_REQUEST' });
  if (check.kind === 'redirect') return { redirectTo: check.redirectTo };
  const request = check.request;

  if (!approve) {
    return {
      redirectTo: redirectWith(request.redirectUri, {
        error: 'access_denied',
        error_description: 'The user did not allow access',
        state: request.state,
        iss: deps.baseUrl,
      }),
    };
  }

  const roles = await deps.loadRoles(uid);
  if (!privileged(roles)) {
    throw new ForbiddenError('Only StoryPic writers and admins can connect an MCP client', { code: 'NOT_A_WRITER' });
  }

  const code = newSecret();
  const now = nowOf(deps);
  await deps.db.collection(AUTH_CODES).doc(sha256(code)).create({
    uid,
    clientId: request.clientId,
    redirectUri: request.redirectUri,
    codeChallenge: request.codeChallenge,
    scopes: request.scopes,
    resource: request.resource,
    createdAt: Timestamp.fromMillis(now),
    expireAt: Timestamp.fromMillis(now + AUTH_CODE_TTL_MS),
  });
  return {
    redirectTo: redirectWith(request.redirectUri, { code, state: request.state, iss: deps.baseUrl }),
  };
}

// ---------------------------------------------------------------------------
// Token
// ---------------------------------------------------------------------------

export type TokenResponse = {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
};

type GrantDoc = {
  uid: string;
  email: string | null;
  clientId: string;
  scopes: string[];
  resource: string;
  active: boolean;
};

type TokenDoc = {
  grantId: string;
  uid: string;
  kind: 'access' | 'refresh';
  expireAt: Timestamp;
  usedAt?: Timestamp;
};

function issueTokens(
  tx: FirebaseFirestore.Transaction,
  db: Firestore,
  grantId: string,
  uid: string,
  scopes: string[],
  now: number
): TokenResponse {
  const access = newSecret();
  const refresh = newSecret();
  const tokens = db.collection(TOKENS);
  tx.create(tokens.doc(sha256(access)), {
    grantId,
    uid,
    kind: 'access',
    createdAt: Timestamp.fromMillis(now),
    expireAt: Timestamp.fromMillis(now + ACCESS_TOKEN_TTL_MS),
  });
  tx.create(tokens.doc(sha256(refresh)), {
    grantId,
    uid,
    kind: 'refresh',
    createdAt: Timestamp.fromMillis(now),
    expireAt: Timestamp.fromMillis(now + REFRESH_TOKEN_TTL_MS),
  });
  return {
    access_token: access,
    token_type: 'Bearer',
    expires_in: Math.floor(ACCESS_TOKEN_TTL_MS / 1000),
    refresh_token: refresh,
    scope: scopes.join(' '),
  };
}

function pkceMatches(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  return createHash('sha256').update(verifier).digest('base64url') === challenge;
}

function requireClient(form: URLSearchParams): string {
  const clientId = form.get('client_id');
  if (!clientId) throw new OAuthError('invalid_client', 'client_id is required', 401);
  return clientId;
}

function checkResource(deps: OAuthDeps, form: URLSearchParams): void {
  const resource = form.get('resource');
  if (resource !== null && resource !== mcpResourceUrl(deps.baseUrl)) {
    throw new OAuthError('invalid_target', `The only resource is ${mcpResourceUrl(deps.baseUrl)}`);
  }
}

async function exchangeCode(deps: OAuthDeps, form: URLSearchParams): Promise<TokenResponse> {
  const clientId = requireClient(form);
  const code = form.get('code');
  const redirectUri = form.get('redirect_uri');
  const verifier = form.get('code_verifier');
  if (!code || !redirectUri || !verifier) {
    throw new OAuthError('invalid_request', 'code, redirect_uri and code_verifier are required');
  }
  checkResource(deps, form);
  const now = nowOf(deps);
  const codeRef = deps.db.collection(AUTH_CODES).doc(sha256(code));

  const stored = await deps.db.runTransaction(async (tx) => {
    const snap = await tx.get(codeRef);
    if (!snap.exists) return null;
    tx.delete(codeRef); // one use, whatever the outcome
    return snap.data() as {
      uid: string;
      clientId: string;
      redirectUri: string;
      codeChallenge: string;
      scopes: string[];
      resource: string;
      expireAt: Timestamp;
    };
  });
  if (!stored || stored.expireAt.toMillis() <= now) throw new OAuthError('invalid_grant', 'The code is invalid or expired');
  if (stored.clientId !== clientId || stored.redirectUri !== redirectUri) {
    throw new OAuthError('invalid_grant', 'The code was issued to another client or redirect URI');
  }
  if (!pkceMatches(verifier, stored.codeChallenge)) throw new OAuthError('invalid_grant', 'code_verifier does not match');

  const roles = await deps.loadRoles(stored.uid);
  if (!privileged(roles)) throw new OAuthError('invalid_grant', 'The account is no longer a writer or admin');

  const grantRef = deps.db.collection(GRANTS).doc();
  return deps.db.runTransaction(async (tx) => {
    tx.create(grantRef, {
      uid: stored.uid,
      email: roles.email,
      clientId,
      scopes: stored.scopes,
      resource: stored.resource,
      active: true,
      createdAt: Timestamp.fromMillis(now),
      lastUsedAt: Timestamp.fromMillis(now),
    });
    return issueTokens(tx, deps.db, grantRef.id, stored.uid, stored.scopes, now);
  });
}

async function revokeGrantInTx(
  tx: FirebaseFirestore.Transaction,
  ref: FirebaseFirestore.DocumentReference,
  now: number,
  reason: string,
  by: string
): Promise<void> {
  tx.update(ref, { active: false, revokedAt: Timestamp.fromMillis(now), revokedBy: by, revokeReason: reason });
}

async function refreshTokens(deps: OAuthDeps, form: URLSearchParams): Promise<TokenResponse> {
  const clientId = requireClient(form);
  const refresh = form.get('refresh_token');
  if (!refresh) throw new OAuthError('invalid_request', 'refresh_token is required');
  checkResource(deps, form);
  const now = nowOf(deps);
  const tokenRef = deps.db.collection(TOKENS).doc(sha256(refresh));

  // First pass: find the grant and check the role outside the transaction (an Auth call).
  const peek = await tokenRef.get();
  const peeked = peek.exists ? (peek.data() as TokenDoc) : null;
  if (!peeked || peeked.kind !== 'refresh') throw new OAuthError('invalid_grant', 'The refresh token is invalid');
  const roles = await deps.loadRoles(peeked.uid);

  type Outcome = { tokens: TokenResponse } | { error: string };
  const outcome: Outcome = await deps.db.runTransaction(async (tx): Promise<Outcome> => {
    const snap = await tx.get(tokenRef);
    const token = snap.data() as TokenDoc | undefined;
    if (!token || token.kind !== 'refresh') return { error: 'The refresh token is invalid' };
    const grantRef = deps.db.collection(GRANTS).doc(token.grantId);
    const grantSnap = await tx.get(grantRef);
    const grant = grantSnap.data() as GrantDoc | undefined;
    if (!grant || !grant.active) return { error: 'The connection was revoked' };
    if (grant.clientId !== clientId) return { error: 'The refresh token was issued to another client' };
    if (token.usedAt) {
      // Reuse of a rotated refresh token: someone else may hold it. End the connection.
      await revokeGrantInTx(tx, grantRef, now, 'refresh token reused', 'system');
      return { error: 'The refresh token was already used' };
    }
    if (token.expireAt.toMillis() <= now) return { error: 'The refresh token has expired' };
    if (!privileged(roles)) {
      await revokeGrantInTx(tx, grantRef, now, 'role removed', 'system');
      return { error: 'The account is no longer a writer or admin' };
    }
    tx.update(tokenRef, { usedAt: Timestamp.fromMillis(now) });
    tx.update(grantRef, { lastUsedAt: Timestamp.fromMillis(now) });
    return { tokens: issueTokens(tx, deps.db, token.grantId, token.uid, grant.scopes, now) };
  });
  if ('error' in outcome) throw new OAuthError('invalid_grant', outcome.error);
  return outcome.tokens;
}

/** POST /api/oauth/token, form-encoded per RFC 6749 §4.1.3. */
export async function handleTokenRequest(deps: OAuthDeps, form: URLSearchParams): Promise<TokenResponse> {
  if (form.get('client_secret')) throw new OAuthError('invalid_client', 'Only public clients are supported', 401);
  switch (form.get('grant_type')) {
    case 'authorization_code':
      return exchangeCode(deps, form);
    case 'refresh_token':
      return refreshTokens(deps, form);
    default:
      throw new OAuthError('unsupported_grant_type', 'Use authorization_code or refresh_token');
  }
}

/**
 * POST /api/oauth/revoke (RFC 7009): revoking either token ends the whole
 * connection. Unknown tokens are not an error.
 */
export async function revokeToken(deps: OAuthDeps, form: URLSearchParams): Promise<void> {
  const token = form.get('token');
  if (!token) throw new OAuthError('invalid_request', 'token is required');
  const snap = await deps.db.collection(TOKENS).doc(sha256(token)).get();
  if (!snap.exists) return;
  const { grantId } = snap.data() as TokenDoc;
  await revokeGrant(deps.db, grantId, { by: 'client', reason: 'revoked by the client', now: nowOf(deps) });
}

// ---------------------------------------------------------------------------
// Using a token
// ---------------------------------------------------------------------------

export type McpPrincipal = {
  uid: string;
  email: string | null;
  isAdmin: boolean;
  isWriter: boolean;
  grantId: string;
  clientId: string;
  scopes: string[];
};

/** Writes `lastUsedAt` at most this often, so a busy connection is not a write per call. */
const LAST_USED_RESOLUTION_MS = 5 * 60 * 1000;

/**
 * Checks an access token on the MCP endpoint: known, unexpired, its grant
 * active, and the account still a writer or admin by its claim right now.
 * Losing the role revokes the grant.
 */
export async function verifyAccessToken(deps: OAuthDeps, token: string): Promise<McpPrincipal> {
  const now = nowOf(deps);
  const snap = await deps.db.collection(TOKENS).doc(sha256(token)).get();
  const doc = snap.exists ? (snap.data() as TokenDoc) : null;
  if (!doc || doc.kind !== 'access' || doc.expireAt.toMillis() <= now) {
    throw new UnauthenticatedError('The access token is invalid or expired', { code: 'INVALID_TOKEN' });
  }
  const grantRef = deps.db.collection(GRANTS).doc(doc.grantId);
  const grantSnap = await grantRef.get();
  const grant = grantSnap.exists ? (grantSnap.data() as GrantDoc & { lastUsedAt?: Timestamp }) : null;
  if (!grant || !grant.active) throw new UnauthenticatedError('The connection was revoked', { code: 'INVALID_TOKEN' });

  const roles = await deps.loadRoles(doc.uid);
  if (!privileged(roles)) {
    await revokeGrant(deps.db, doc.grantId, { by: 'system', reason: 'role removed', now });
    throw new UnauthenticatedError('The account is no longer a writer or admin', { code: 'INVALID_TOKEN' });
  }
  if (!grant.lastUsedAt || now - grant.lastUsedAt.toMillis() > LAST_USED_RESOLUTION_MS) {
    await grantRef.update({ lastUsedAt: Timestamp.fromMillis(now) });
  }
  return {
    uid: doc.uid,
    email: roles.email,
    isAdmin: roles.isAdmin,
    isWriter: roles.isWriter,
    grantId: doc.grantId,
    clientId: grant.clientId,
    scopes: grant.scopes,
  };
}

// ---------------------------------------------------------------------------
// Grants (admin page)
// ---------------------------------------------------------------------------

export type McpGrantSummary = {
  id: string;
  uid: string;
  email: string | null;
  clientId: string;
  clientHost: string;
  scopes: string[];
  createdAt: string | null;
  lastUsedAt: string | null;
};

function iso(value: unknown): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

/** Active connections, most recently used first. */
export async function listActiveGrants(db: Firestore): Promise<McpGrantSummary[]> {
  const snap = await db.collection(GRANTS).where('active', '==', true).get();
  const rows = snap.docs.map((doc) => {
    const data = doc.data() as GrantDoc & { createdAt?: Timestamp; lastUsedAt?: Timestamp };
    let clientHost = data.clientId;
    try {
      clientHost = new URL(data.clientId).host;
    } catch {
      // keep the raw id
    }
    return {
      id: doc.id,
      uid: data.uid,
      email: data.email ?? null,
      clientId: data.clientId,
      clientHost,
      scopes: data.scopes ?? [],
      createdAt: iso(data.createdAt),
      lastUsedAt: iso(data.lastUsedAt),
    };
  });
  return rows.sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? ''));
}

/** Ends a connection: its access and refresh tokens stop working at once. */
export async function revokeGrant(
  db: Firestore,
  grantId: string,
  options: { by: string; reason: string; now?: number }
): Promise<boolean> {
  const ref = db.collection(GRANTS).doc(grantId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || (snap.data() as GrantDoc).active !== true) return false;
    await revokeGrantInTx(tx, ref, options.now ?? Date.now(), options.reason, options.by);
    return true;
  });
}
