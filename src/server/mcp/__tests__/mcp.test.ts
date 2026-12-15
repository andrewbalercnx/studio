import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FakeFirestore } from '../../testing/fake-firestore';
import { BadRequestError } from '../../errors';
import { clearClientMetadataCache, redirectUriAllowed } from '../clients';
import {
  ACCESS_TOKEN_TTL_MS,
  checkAuthorizeRequest,
  decideAuthorization,
  handleTokenRequest,
  listActiveGrants,
  OAuthError,
  revokeGrant,
  revokeToken,
  type UserRoles,
} from '../oauth';
import { handleMcpPost, protectedResourceMetadata, authorizationServerMetadata, type McpServerDeps } from '../server';
import { CALLS_PER_MINUTE, DAILY_AI_CAP_USD } from '../guard';
import type { AnyMcpTool } from '../tools';

const BASE = 'https://storypic.test';
const CLAUDE = 'https://claude.ai/oauth/mcp-oauth-client-metadata';
const CLAUDE_CODE = 'https://claude.ai/oauth/claude-code-client-metadata';
const CALLBACK = 'https://claude.ai/api/mcp/auth_callback';

const metadataDocs: Record<string, unknown> = {
  [CLAUDE]: { client_id: CLAUDE, client_name: 'Claude', redirect_uris: [CALLBACK] },
  [CLAUDE_CODE]: {
    client_id: CLAUDE_CODE,
    client_name: 'Claude Code',
    redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback'],
  },
};

const fakeFetch = async (url: string): Promise<Response> =>
  metadataDocs[url] ? new Response(JSON.stringify(metadataDocs[url])) : new Response('nope', { status: 404 });

const VERIFIER = 'a'.repeat(43) + 'verifier-for-tests';
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');

let clock: number;
let fake: FakeFirestore;
let roles: Record<string, UserRoles | null>;
let deps: McpServerDeps;

beforeEach(() => {
  clearClientMetadataCache();
  clock = Date.UTC(2026, 11, 15, 9, 0, 0);
  fake = new FakeFirestore(() => clock);
  roles = {
    writer1: { email: 'w@test', isAdmin: false, isWriter: true },
    admin1: { email: 'a@test', isAdmin: true, isWriter: false },
    parent1: { email: 'p@test', isAdmin: false, isWriter: false },
  };
  deps = {
    db: fake.asFirestore(),
    baseUrl: BASE,
    now: () => clock,
    fetch: fakeFetch,
    loadRoles: async (uid) => roles[uid] ?? null,
  };
});

function authorizeParams(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    response_type: 'code',
    client_id: CLAUDE,
    redirect_uri: CALLBACK,
    code_challenge: CHALLENGE,
    code_challenge_method: 'S256',
    state: 'st-1',
    scope: 'content offline_access',
    resource: `${BASE}/api/mcp`,
    ...overrides,
  };
}

function form(values: Record<string, string>): URLSearchParams {
  return new URLSearchParams(values);
}

async function connect(uid = 'writer1', params = authorizeParams()) {
  const { redirectTo } = await decideAuthorization(deps, uid, params, true);
  const url = new URL(redirectTo);
  const code = url.searchParams.get('code');
  expect(code).toBeTruthy();
  return handleTokenRequest(
    deps,
    form({
      grant_type: 'authorization_code',
      code: code!,
      redirect_uri: params.redirect_uri,
      client_id: params.client_id,
      code_verifier: VERIFIER,
      resource: `${BASE}/api/mcp`,
    })
  );
}

function mcpRequest(token: string | null, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${BASE}/api/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

async function rpc(token: string, method: string, params?: unknown, tools?: AnyMcpTool[]) {
  const response = await handleMcpPost({ ...deps, ...(tools ? { tools } : {}) }, mcpRequest(token, { jsonrpc: '2.0', id: 1, method, params }));
  return { status: response.status, body: await response.json() };
}

describe('client allowlist and redirects', () => {
  it('matches loopback redirects with any port, others exactly', () => {
    const registered = ['http://localhost/callback', 'http://127.0.0.1/callback', CALLBACK];
    expect(redirectUriAllowed(registered, 'http://localhost:3118/callback')).toBe(true);
    expect(redirectUriAllowed(registered, 'http://127.0.0.1:9/callback')).toBe(true);
    expect(redirectUriAllowed(registered, 'http://localhost:3118/other')).toBe(false);
    expect(redirectUriAllowed(registered, CALLBACK)).toBe(true);
    expect(redirectUriAllowed(registered, 'https://claude.ai/api/mcp/auth_callback/x')).toBe(false);
    expect(redirectUriAllowed(registered, 'https://evil.test/callback')).toBe(false);
  });

  it('refuses a client that is not on the allowlist, without redirecting', async () => {
    const check = await checkAuthorizeRequest(deps, authorizeParams({ client_id: 'https://evil.test/client' }));
    expect(check.kind).toBe('error');
  });

  it('refuses an unregistered redirect without redirecting', async () => {
    const check = await checkAuthorizeRequest(deps, authorizeParams({ redirect_uri: 'https://evil.test/cb' }));
    expect(check.kind).toBe('error');
  });

  it('sends protocol errors back to a trusted redirect with state and iss', async () => {
    const check = await checkAuthorizeRequest(deps, authorizeParams({ code_challenge_method: 'plain' }));
    expect(check.kind).toBe('redirect');
    const url = new URL((check as { redirectTo: string }).redirectTo);
    expect(url.origin + url.pathname).toBe(CALLBACK);
    expect(url.searchParams.get('error')).toBe('invalid_request');
    expect(url.searchParams.get('state')).toBe('st-1');
    expect(url.searchParams.get('iss')).toBe(BASE);
  });

  it('refuses another resource and unknown scopes', async () => {
    const wrongResource = await checkAuthorizeRequest(deps, authorizeParams({ resource: 'https://other.test/mcp' }));
    expect(new URL((wrongResource as { redirectTo: string }).redirectTo).searchParams.get('error')).toBe('invalid_target');
    const wrongScope = await checkAuthorizeRequest(deps, authorizeParams({ scope: 'admin:everything' }));
    expect(new URL((wrongScope as { redirectTo: string }).redirectTo).searchParams.get('error')).toBe('invalid_scope');
  });

  it('accepts Claude Code on a loopback port and flags it for the consent page', async () => {
    const check = await checkAuthorizeRequest(
      deps,
      authorizeParams({ client_id: CLAUDE_CODE, redirect_uri: 'http://localhost:51234/callback' })
    );
    expect(check.kind).toBe('consent');
    expect((check as { request: { loopback: boolean; clientHost: string } }).request).toMatchObject({
      loopback: true,
      clientHost: 'claude.ai',
    });
  });
});

describe('consent and tokens', () => {
  it('lets a writer connect and issues bearer tokens', async () => {
    const tokens = await connect();
    expect(tokens).toMatchObject({ token_type: 'Bearer', expires_in: 3600, scope: 'content' });
    expect(tokens.refresh_token).not.toBe(tokens.access_token);
    // Only hashes are stored.
    const stored = [...fake.store.keys()].filter((key) => key.startsWith('mcpTokens/'));
    expect(stored).toHaveLength(2);
    expect(stored.some((key) => key.includes(tokens.access_token))).toBe(false);
  });

  it('refuses consent from an account without the writer or admin claim', async () => {
    await expect(decideAuthorization(deps, 'parent1', authorizeParams(), true)).rejects.toMatchObject({ code: 'NOT_A_WRITER' });
  });

  it('sends access_denied when the person denies', async () => {
    const { redirectTo } = await decideAuthorization(deps, 'writer1', authorizeParams(), false);
    expect(new URL(redirectTo).searchParams.get('error')).toBe('access_denied');
  });

  it('uses a code once, and only with the right verifier', async () => {
    const { redirectTo } = await decideAuthorization(deps, 'writer1', authorizeParams(), true);
    const code = new URL(redirectTo).searchParams.get('code')!;
    const base = { grant_type: 'authorization_code', code, redirect_uri: CALLBACK, client_id: CLAUDE };
    await expect(handleTokenRequest(deps, form({ ...base, code_verifier: 'b'.repeat(50) }))).rejects.toMatchObject({
      error: 'invalid_grant',
    });
    // The failed attempt used the code up.
    await expect(handleTokenRequest(deps, form({ ...base, code_verifier: VERIFIER }))).rejects.toMatchObject({
      error: 'invalid_grant',
    });
  });

  it('refuses an expired code and a code for another client', async () => {
    const { redirectTo } = await decideAuthorization(deps, 'writer1', authorizeParams(), true);
    const code = new URL(redirectTo).searchParams.get('code')!;
    await expect(
      handleTokenRequest(deps, form({ grant_type: 'authorization_code', code, redirect_uri: CALLBACK, client_id: CLAUDE_CODE, code_verifier: VERIFIER }))
    ).rejects.toMatchObject({ error: 'invalid_grant' });

    const second = new URL((await decideAuthorization(deps, 'writer1', authorizeParams(), true)).redirectTo).searchParams.get('code')!;
    clock += 6 * 60 * 1000;
    await expect(
      handleTokenRequest(deps, form({ grant_type: 'authorization_code', code: second, redirect_uri: CALLBACK, client_id: CLAUDE, code_verifier: VERIFIER }))
    ).rejects.toMatchObject({ error: 'invalid_grant' });
  });

  it('refuses client secrets and unknown grant types', async () => {
    await expect(handleTokenRequest(deps, form({ grant_type: 'client_credentials', client_id: CLAUDE }))).rejects.toMatchObject({
      error: 'unsupported_grant_type',
    });
    await expect(
      handleTokenRequest(deps, form({ grant_type: 'refresh_token', client_id: CLAUDE, client_secret: 'x', refresh_token: 'y' }))
    ).rejects.toBeInstanceOf(OAuthError);
  });

  it('rotates refresh tokens, and a reused one ends the connection', async () => {
    const first = await connect();
    const second = await handleTokenRequest(deps, form({ grant_type: 'refresh_token', refresh_token: first.refresh_token, client_id: CLAUDE }));
    expect(second.refresh_token).not.toBe(first.refresh_token);
    expect((await rpc(second.access_token, 'ping')).status).toBe(200);

    await expect(
      handleTokenRequest(deps, form({ grant_type: 'refresh_token', refresh_token: first.refresh_token, client_id: CLAUDE }))
    ).rejects.toMatchObject({ error: 'invalid_grant' });
    // The whole connection is gone, the newest access token included.
    expect((await rpc(second.access_token, 'ping')).status).toBe(401);
  });

  it('refuses a refresh once the role is removed, and revokes the connection', async () => {
    const tokens = await connect();
    roles.writer1 = { email: 'w@test', isAdmin: false, isWriter: false };
    await expect(
      handleTokenRequest(deps, form({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: CLAUDE }))
    ).rejects.toMatchObject({ error: 'invalid_grant' });
    expect(await listActiveGrants(deps.db)).toHaveLength(0);
  });

  it('revocation of either token ends the connection', async () => {
    const tokens = await connect();
    await revokeToken(deps, form({ token: tokens.refresh_token }));
    expect((await rpc(tokens.access_token, 'ping')).status).toBe(401);
    await revokeToken(deps, form({ token: 'unknown' })); // not an error
  });
});

describe('the MCP endpoint', () => {
  it('answers 401 with the resource metadata pointer when there is no token', async () => {
    const response = await handleMcpPost(deps, mcpRequest(null, { jsonrpc: '2.0', id: 1, method: 'initialize' }));
    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toBe(
      `Bearer resource_metadata="${BASE}/.well-known/oauth-protected-resource/api/mcp", scope="content"`
    );
  });

  it('answers 401 invalid_token for an expired access token', async () => {
    const tokens = await connect();
    clock += ACCESS_TOKEN_TTL_MS + 1;
    const response = await handleMcpPost(deps, mcpRequest(tokens.access_token, { jsonrpc: '2.0', id: 1, method: 'ping' }));
    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toContain('error="invalid_token"');
  });

  it('reads the role on every call: removing the claim cuts access at once', async () => {
    const tokens = await connect();
    expect((await rpc(tokens.access_token, 'ping')).status).toBe(200);
    roles.writer1 = null;
    expect((await rpc(tokens.access_token, 'ping')).status).toBe(401);
    expect(await listActiveGrants(deps.db)).toHaveLength(0);
  });

  it('stops working when an admin ends the connection', async () => {
    const tokens = await connect();
    const [grant] = await listActiveGrants(deps.db);
    expect(grant).toMatchObject({ email: 'w@test', clientHost: 'claude.ai' });
    expect(await revokeGrant(deps.db, grant.id, { by: 'admin:a', reason: 'test' })).toBe(true);
    expect((await rpc(tokens.access_token, 'ping')).status).toBe(401);
  });

  it('initializes, negotiating the protocol version', async () => {
    const tokens = await connect();
    const known = await rpc(tokens.access_token, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    expect(known.body.result).toMatchObject({ protocolVersion: '2025-06-18', serverInfo: { name: 'storypic' }, capabilities: { tools: {} } });
    const unknown = await rpc(tokens.access_token, 'initialize', { protocolVersion: '1999-01-01' });
    expect(unknown.body.result.protocolVersion).toBe('2025-11-25');
  });

  it('accepts notifications with 202 and refuses batches, bad origins and unknown methods', async () => {
    const tokens = await connect();
    const note = await handleMcpPost(deps, mcpRequest(tokens.access_token, { jsonrpc: '2.0', method: 'notifications/initialized' }));
    expect(note.status).toBe(202);
    const batch = await handleMcpPost(deps, mcpRequest(tokens.access_token, [{ jsonrpc: '2.0', id: 1, method: 'ping' }]));
    expect((await batch.json()).error.code).toBe(-32600);
    const origin = await handleMcpPost(deps, mcpRequest(tokens.access_token, { jsonrpc: '2.0', id: 1, method: 'ping' }, { Origin: 'https://evil.test' }));
    expect(origin.status).toBe(403);
    expect((await rpc(tokens.access_token, 'resources/list')).body.error.code).toBe(-32601);
  });

  it('lists and runs whoami with the roles read now', async () => {
    const tokens = await connect('admin1');
    const list = await rpc(tokens.access_token, 'tools/list');
    const whoami = list.body.result.tools.find((tool: { name: string }) => tool.name === 'whoami');
    expect(whoami).toMatchObject({ inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } });
    const call = await rpc(tokens.access_token, 'tools/call', { name: 'whoami', arguments: {} });
    expect(call.body.result.structuredContent).toMatchObject({ uid: 'admin1', roles: { admin: true, writer: false } });
  });
});

describe('the per-call guard', () => {
  const calls: string[] = [];
  const writeTool: AnyMcpTool = {
    name: 'save_thing',
    title: 'Save',
    description: 'test',
    input: z.object({ name: z.string().min(1) }).strict(),
    role: 'writer',
    gate: 'write',
    run: async (_ctx, args: { name: string }) => {
      if (args.name === 'bad') throw new BadRequestError('bad name', { code: 'BAD_NAME' });
      calls.push(`save:${args.name}`);
      return { saved: args.name };
    },
  };
  const confirmTool: AnyMcpTool = {
    name: 'go_live',
    title: 'Go live',
    description: 'test',
    input: z.object({ id: z.string() }).strict(),
    role: 'writer',
    gate: 'confirm',
    preview: async (_ctx, args: { id: string }) => ({ willSetLive: args.id }),
    run: async (_ctx, args: { id: string }) => {
      calls.push(`live:${args.id}`);
      return { live: args.id };
    },
  };
  const aiTool: AnyMcpTool = {
    name: 'make_music',
    title: 'Music',
    description: 'test',
    input: z.object({ id: z.string() }).strict(),
    role: 'writer',
    gate: 'confirm',
    estimateUsd: async () => 2.5,
    preview: async (_ctx, args: { id: string }) => ({ for: args.id }),
    run: async (_ctx, args: { id: string }) => {
      calls.push(`music:${args.id}`);
      return { ok: true };
    },
  };
  const adminTool: AnyMcpTool = { ...writeTool, name: 'admin_only', role: 'admin' };
  const tools = [writeTool, confirmTool, aiTool, adminTool];

  beforeEach(() => {
    calls.length = 0;
  });

  const call = async (token: string, name: string, args: Record<string, unknown>) =>
    (await rpc(token, 'tools/call', { name, arguments: args }, tools)).body;

  it('hides and refuses admin tools for writers', async () => {
    const tokens = await connect('writer1');
    const list = await rpc(tokens.access_token, 'tools/list', undefined, tools);
    expect(list.body.result.tools.map((t: { name: string }) => t.name)).not.toContain('admin_only');
    expect((await call(tokens.access_token, 'admin_only', { name: 'x' })).error.code).toBe(-32602);
  });

  it('returns bad arguments and domain errors as tool errors the model can read, and audits writes', async () => {
    const tokens = await connect();
    const invalid = await call(tokens.access_token, 'save_thing', { name: '' });
    expect(invalid.result).toMatchObject({ isError: true, structuredContent: { error: { code: 'INVALID_ARGUMENTS' } } });
    const refused = await call(tokens.access_token, 'save_thing', { name: 'bad' });
    expect(refused.result.structuredContent.error.code).toBe('BAD_NAME');
    const ok = await call(tokens.access_token, 'save_thing', { name: 'a' });
    expect(ok.result.structuredContent).toEqual({ saved: 'a' });

    const audit = [...fake.store.entries()].filter(([key]) => key.startsWith('adminActions/')).map(([, value]) => value);
    expect(audit.map((entry) => entry.outcome).sort()).toEqual(['error', 'ok']);
    expect(audit[0]).toMatchObject({ via: 'mcp', uid: 'writer1', tool: 'save_thing', clientId: CLAUDE });
  });

  it('runs a gated tool only with a confirm token bound to the same arguments, once', async () => {
    const tokens = await connect();
    const preview = await call(tokens.access_token, 'go_live', { id: 'pirates' });
    expect(preview.result.structuredContent).toMatchObject({ needsConfirmation: true, preview: { willSetLive: 'pirates' } });
    expect(calls).toEqual([]);
    const confirmToken = preview.result.structuredContent.confirmToken as string;

    const otherArgs = await call(tokens.access_token, 'go_live', { id: 'dragons', confirmToken });
    expect(otherArgs.result.structuredContent.error.code).toBe('CONFIRM_INVALID');
    // The mismatched attempt used the token up.
    const again = await call(tokens.access_token, 'go_live', { id: 'pirates', confirmToken });
    expect(again.result.structuredContent.error.code).toBe('CONFIRM_INVALID');

    const fresh = (await call(tokens.access_token, 'go_live', { id: 'pirates' })).result.structuredContent.confirmToken;
    clock += 6 * 60 * 1000;
    const late = await call(tokens.access_token, 'go_live', { id: 'pirates', confirmToken: fresh });
    expect(late.result.structuredContent.error.code).toBe('CONFIRM_INVALID');

    const tokens2 = await connect();
    const token3 = (await call(tokens2.access_token, 'go_live', { id: 'pirates' })).result.structuredContent.confirmToken;
    const done = await call(tokens2.access_token, 'go_live', { id: 'pirates', confirmToken: token3 });
    expect(done.result.structuredContent).toEqual({ live: 'pirates' });
    expect(calls).toEqual(['live:pirates']);
  });

  it('shows the AI estimate first and stops at the daily cap', async () => {
    const tokens = await connect();
    const runOnce = async () => {
      const preview = await call(tokens.access_token, 'make_music', { id: 'x' });
      expect(preview.result.structuredContent.estimatedCostUsd).toBe(2.5);
      return call(tokens.access_token, 'make_music', { id: 'x', confirmToken: preview.result.structuredContent.confirmToken });
    };
    expect((await runOnce()).result.isError).toBeUndefined();
    expect((await runOnce()).result.isError).toBeUndefined();
    // Writer cap is $6: a third $2.50 call would pass it.
    expect(DAILY_AI_CAP_USD.writer).toBe(6);
    expect((await runOnce()).result.structuredContent.error.code).toBe('AI_SPEND_CAP');
    expect(calls).toEqual(['music:x', 'music:x']);
    // A new day resets the allowance.
    clock += 24 * 60 * 60 * 1000;
    const next = await connect();
    const preview = await call(next.access_token, 'make_music', { id: 'x' });
    const ran = await call(next.access_token, 'make_music', { id: 'x', confirmToken: preview.result.structuredContent.confirmToken });
    expect(ran.result.isError).toBeUndefined();
  });

  it('limits calls per minute', async () => {
    const tokens = await connect();
    for (let i = 0; i < CALLS_PER_MINUTE; i++) {
      expect((await call(tokens.access_token, 'save_thing', { name: 'n' })).result.isError).toBeUndefined();
    }
    const limited = await call(tokens.access_token, 'save_thing', { name: 'n' });
    expect(limited.result.structuredContent.error.code).toBe('RATE_LIMITED');
    clock += 60_000;
    expect((await call(tokens.access_token, 'save_thing', { name: 'n' })).result.isError).toBeUndefined();
  });
});

describe('discovery metadata', () => {
  it('names the MCP URL as the resource and advertises CIMD for public clients', () => {
    expect(protectedResourceMetadata(BASE)).toMatchObject({ resource: `${BASE}/api/mcp`, authorization_servers: [BASE] });
    expect(authorizationServerMetadata(BASE)).toMatchObject({
      issuer: BASE,
      client_id_metadata_document_supported: true,
      token_endpoint_auth_methods_supported: ['none'],
      code_challenge_methods_supported: ['S256'],
    });
    expect(authorizationServerMetadata(BASE)).not.toHaveProperty('registration_endpoint');
  });
});

