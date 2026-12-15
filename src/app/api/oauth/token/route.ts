import { NextResponse } from 'next/server';
import { handleTokenRequest, mcpDeps, OAuthError } from '@/server/mcp';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store', Pragma: 'no-cache' };

/**
 * POST /api/oauth/token — exchanges an authorization code (with its PKCE
 * verifier) or a refresh token for MCP tokens. Form-encoded (RFC 6749 §4.1.3);
 * errors in RFC 6749 §5.2 shape. Public clients only (no client secret).
 */
export async function POST(request: Request) {
  let form: URLSearchParams;
  try {
    form = new URLSearchParams(await request.text());
  } catch {
    return NextResponse.json({ error: 'invalid_request', error_description: 'Body must be form-encoded' }, { status: 400, headers: NO_STORE });
  }
  try {
    const tokens = await handleTokenRequest(await mcpDeps(), form);
    return NextResponse.json(tokens, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof OAuthError) {
      return NextResponse.json({ error: error.error, error_description: error.description }, { status: error.status, headers: NO_STORE });
    }
    console.error('[oauth/token] failed', error);
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers: NO_STORE });
  }
}
