/**
 * The MCP endpoint (`/api/mcp`): Streamable HTTP, stateless, JSON responses only.
 *
 * Every request needs a Storypic access token (./oauth.ts). Without one the
 * answer is HTTP 401 with a `WWW-Authenticate` header pointing at the protected
 * resource metadata, which is how Claude knows to start sign-in. There is no
 * session and no server-to-client stream: each POST carries one JSON-RPC
 * message and gets one JSON answer.
 *
 * Supported methods: initialize, ping, tools/list, tools/call; notifications
 * are accepted and ignored.
 */
import { AppError } from '../errors';
import { readBearerToken } from '../http/auth';
import { consumeConfirmToken, countCall, issueConfirmToken, recordAudit, releaseAiSlot, takeAiSlot } from './guard';
import { mcpResourceUrl, MCP_SCOPES, verifyAccessToken, type McpPrincipal, type OAuthDeps } from './oauth';
import { annotationsOf, CONFIRM_TOKEN_ARG, inputSchemaOf, mayCall, type AnyMcpTool, type ToolContext } from './tools';
import { MCP_TOOLS } from './registry';
import { productionToolServices, type ToolServices } from './services';

export const SUPPORTED_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const;
const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];

export const SERVER_INSTRUCTIONS =
  'StoryPic is a picture-book app for children. This connection acts as a StoryPic writer or admin. ' +
  'Tools that change live content or spend AI money return a preview and a confirmToken first; show the person the preview and call again with the token only once they agree.\n\n' +
  'Making a story type: start from a live one close to what you want (list_story_types, get_story_type; picnic-hunt and midnight-mystery show the story ledger in use) and keep its shape. ' +
  'Each field\'s description says where the storyteller uses it, and preview_story_type_prompt shows the exact prompt the engine builds from a story type, including what it adds for every story type ' +
  '(the child\'s profile, reading level, safety rules, the three-option format), so write only what is particular to this story. ' +
  'The newer, tested story types use 4 or 5 arc steps (older ones 6 or 7). Clues, suspects and other puzzle pieces are the storyteller\'s to plant and resolve: cap them with the ledger (promptConfig.ledger: per thread kind a max or an exact count, and optional named items the story must use) rather than expecting the child to supply them; a beat that breaks a limit is written again once. ' +
  'Pictures draw only the story\'s cast. A story type\'s own characters (a coach, bandmates, a guide) go in characters with a role, type and look, and the arc and rules refer to them by role; never ask the storyteller in the guidance to name or introduce them (a save warning says so). Judging does not check the pictures. ' +
  'Save with create_story_type (always a draft), play it as a test child (list_test_children, start_story_test, answer_story_test, staying in role), judge it (judge_story_test), revise and test again. ' +
  'A story type goes live only after a judged test of its current version, through set_story_type_status, with the person\'s agreement.';

/** Browser origins allowed to call the endpoint (DNS-rebinding guard); calls without Origin are server-to-server. */
function allowedOrigins(baseUrl: string): Set<string> {
  return new Set([new URL(baseUrl).origin, 'https://claude.ai']);
}

export type McpServerDeps = OAuthDeps & {
  tools?: readonly AnyMcpTool[];
  services?: ToolServices;
};

type JsonRpcId = string | number;
type JsonRpcRequest = { jsonrpc: '2.0'; id?: JsonRpcId | null; method?: string; params?: Record<string, unknown> };

const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

const rpcError = (id: JsonRpcId | null, code: number, message: string, data?: unknown): Response =>
  json({ jsonrpc: '2.0', id, error: { code, message, ...(data !== undefined ? { data } : {}) } });

const rpcResult = (id: JsonRpcId, result: unknown): Response => json({ jsonrpc: '2.0', id, result });

export function protectedResourceMetadataUrl(baseUrl: string): string {
  return `${baseUrl}/.well-known/oauth-protected-resource/api/mcp`;
}

function unauthorized(baseUrl: string, tokenSent: boolean, description: string): Response {
  const parts = [
    ...(tokenSent ? ['error="invalid_token"', `error_description="${description}"`] : []),
    `resource_metadata="${protectedResourceMetadataUrl(baseUrl)}"`,
    `scope="${MCP_SCOPES.join(' ')}"`,
  ];
  return json({ error: tokenSent ? 'invalid_token' : 'unauthorized', error_description: description }, 401, {
    'WWW-Authenticate': `Bearer ${parts.join(', ')}`,
  });
}

/** GET and DELETE: no server-to-client stream and no sessions. */
export function methodNotAllowed(): Response {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } });
}

export async function handleMcpPost(deps: McpServerDeps, request: Request): Promise<Response> {
  const origin = request.headers.get('origin');
  if (origin && !allowedOrigins(deps.baseUrl).has(origin)) {
    return json({ error: 'forbidden', error_description: 'Origin not allowed' }, 403);
  }
  const version = request.headers.get('mcp-protocol-version');
  if (version && !(SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(version)) {
    return json({ error: 'unsupported_protocol_version', supported: SUPPORTED_PROTOCOL_VERSIONS }, 400);
  }

  const token = readBearerToken(request);
  if (!token) return unauthorized(deps.baseUrl, false, 'Sign in to StoryPic to use this connector');
  let principal: McpPrincipal;
  try {
    principal = await verifyAccessToken(deps, token);
  } catch (error) {
    if (error instanceof AppError && error.status === 401) return unauthorized(deps.baseUrl, true, error.message);
    throw error;
  }

  let message: JsonRpcRequest;
  try {
    message = JSON.parse(await request.text());
  } catch {
    return rpcError(null, -32700, 'Parse error');
  }
  if (Array.isArray(message)) return rpcError(null, -32600, 'Batched requests are not supported');
  if (!message || typeof message !== 'object' || message.jsonrpc !== '2.0') {
    return rpcError(null, -32600, 'Invalid request');
  }
  // Notifications and responses from the client need no answer.
  if (message.id === undefined || message.id === null || typeof message.method !== 'string') {
    return new Response(null, { status: 202 });
  }
  const id = message.id;
  const tools = deps.tools ?? MCP_TOOLS;

  switch (message.method) {
    case 'initialize': {
      const asked = message.params?.protocolVersion;
      const protocolVersion =
        typeof asked === 'string' && (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(asked)
          ? asked
          : LATEST_PROTOCOL_VERSION;
      return rpcResult(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'storypic', title: 'StoryPic', version: '1.0.0' },
        instructions: SERVER_INSTRUCTIONS,
      });
    }
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, {
        tools: tools
          .filter((tool) => mayCall(tool, principal))
          .map((tool) => ({
            name: tool.name,
            title: tool.title,
            description: tool.description,
            inputSchema: inputSchemaOf(tool),
            annotations: annotationsOf(tool),
          })),
      });
    case 'tools/call': {
      const name = message.params?.name;
      const args = (message.params?.arguments ?? {}) as Record<string, unknown>;
      const tool = tools.find((candidate) => candidate.name === name);
      if (!tool || !mayCall(tool, principal)) return rpcError(id, -32602, `Unknown tool: ${String(name)}`);
      if (typeof args !== 'object' || args === null || Array.isArray(args)) {
        return rpcError(id, -32602, 'arguments must be an object');
      }
      return rpcResult(id, await callTool(deps, principal, tool, args));
    }
    default:
      return rpcError(id, -32601, `Method not found: ${message.method}`);
  }
}

function toolResult(data: unknown, isError = false): Record<string, unknown> {
  const structured = data && typeof data === 'object' && !Array.isArray(data) ? data : { result: data };
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    structuredContent: structured,
    ...(isError ? { isError: true } : {}),
  };
}

/**
 * Runs one tool through the guard. Errors a caller can act on (bad input, a
 * refused write, a limit) come back as a tool result with isError, so the model
 * can read and correct them; anything else is logged and reported generically.
 */
export async function callTool(
  deps: McpServerDeps,
  principal: McpPrincipal,
  tool: AnyMcpTool,
  rawArgs: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const now = deps.now ?? Date.now;
  const ctx: ToolContext = { db: deps.db, principal, now, services: deps.services ?? productionToolServices };
  const audited = tool.gate !== 'read' || tool.estimateUsd !== undefined;
  let estimateUsd: number | undefined;
  let reachedRun = false;
  try {
    await countCall(deps.db, principal.uid, now());

    const { [CONFIRM_TOKEN_ARG]: confirmToken, ...toolArgs } = rawArgs;
    const parsed = tool.input.safeParse(toolArgs);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return toolResult(
        {
          error: {
            code: 'INVALID_ARGUMENTS',
            message: `${issue?.path.length ? `${issue.path.join('.')}: ` : ''}${issue?.message ?? 'invalid arguments'}`,
            issues: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })),
          },
        },
        true
      );
    }
    const args = parsed.data;

    if (tool.estimateUsd) estimateUsd = await tool.estimateUsd(ctx, args);
    if (tool.gate === 'confirm' && (!tool.confirmIf || (await tool.confirmIf(ctx, args)))) {
      if (typeof confirmToken !== 'string' || confirmToken.length === 0) {
        if (!tool.preview) throw new Error(`Tool ${tool.name} is gated but has no preview`);
        const preview = await tool.preview(ctx, args);
        const token = await issueConfirmToken(deps.db, principal, tool.name, toolArgs, now());
        return toolResult({
          needsConfirmation: true,
          preview,
          ...(estimateUsd !== undefined ? { estimatedCostUsd: Number(estimateUsd.toFixed(4)) } : {}),
          confirmToken: token,
          next: `Show this to the person. To go ahead, call ${tool.name} again with the same arguments and confirmToken.`,
        });
      }
      await consumeConfirmToken(deps.db, principal, tool.name, toolArgs, confirmToken, now());
    }

    let result: unknown;
    reachedRun = true;
    if (estimateUsd !== undefined) {
      const slot = await takeAiSlot(deps.db, principal, estimateUsd, now());
      try {
        result = await tool.run(ctx, args);
      } finally {
        await releaseAiSlot(deps.db, principal.uid, slot);
      }
    } else {
      result = await tool.run(ctx, args);
    }
    if (audited) await recordAudit(deps.db, { principal, tool, args: rawArgs, outcome: 'ok', estimateUsd, now: now() });
    return toolResult(result);
  } catch (error) {
    const known = error instanceof AppError;
    if (audited && reachedRun) {
      await recordAudit(deps.db, {
        principal,
        tool,
        args: rawArgs,
        outcome: 'error',
        errorCode: known ? error.code : 'INTERNAL',
        estimateUsd,
        now: now(),
      });
    }
    if (known) {
      return toolResult(
        { error: { code: error.code, message: error.message, ...(error.details !== undefined ? { details: error.details } : {}) } },
        true
      );
    }
    console.error(`[mcp] tool ${tool.name} failed`, error);
    return toolResult({ error: { code: 'INTERNAL', message: 'The tool failed on the server; try again later' } }, true);
  }
}

/** RFC 9728 protected resource metadata for `/api/mcp`. */
export function protectedResourceMetadata(baseUrl: string): Record<string, unknown> {
  return {
    resource: mcpResourceUrl(baseUrl),
    authorization_servers: [baseUrl],
    scopes_supported: [...MCP_SCOPES],
    bearer_methods_supported: ['header'],
    resource_name: 'StoryPic',
  };
}

/** RFC 8414 authorization server metadata. CIMD clients only, public, S256 PKCE. */
export function authorizationServerMetadata(baseUrl: string): Record<string, unknown> {
  return {
    issuer: baseUrl,
    authorization_endpoint: `${baseUrl}/oauth/authorize`,
    token_endpoint: `${baseUrl}/api/oauth/token`,
    revocation_endpoint: `${baseUrl}/api/oauth/revoke`,
    scopes_supported: [...MCP_SCOPES, 'offline_access'],
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_methods_supported: ['none'],
    revocation_endpoint_auth_methods_supported: ['none'],
    code_challenge_methods_supported: ['S256'],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  };
}

