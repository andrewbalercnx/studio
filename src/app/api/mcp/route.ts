import { NextResponse } from 'next/server';
import { handleMcpPost, mcpDeps, methodNotAllowed } from '@/server/mcp';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/mcp — Storypic's MCP server (Streamable HTTP, stateless, JSON
 * responses) for writers and admins. Bearer token from /api/oauth/token;
 * without one, 401 with `WWW-Authenticate` pointing at the resource metadata.
 */
export async function POST(request: Request) {
  try {
    return await handleMcpPost(await mcpDeps(), request);
  } catch (error) {
    console.error('[api/mcp] failed', error);
    return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Internal error' } }, { status: 500 });
  }
}

/** No server-to-client stream and no sessions. */
export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
