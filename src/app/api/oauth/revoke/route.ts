import { NextResponse } from 'next/server';
import { mcpDeps, OAuthError, revokeToken } from '@/server/mcp';

export const dynamic = 'force-dynamic';

/**
 * POST /api/oauth/revoke — RFC 7009 token revocation. Revoking an access or
 * refresh token ends the whole MCP connection. Form-encoded; unknown tokens
 * answer 200.
 */
export async function POST(request: Request) {
  try {
    await revokeToken(await mcpDeps(), new URLSearchParams(await request.text()));
    return new NextResponse(null, { status: 200 });
  } catch (error) {
    if (error instanceof OAuthError) {
      return NextResponse.json({ error: error.error, error_description: error.description }, { status: error.status });
    }
    console.error('[oauth/revoke] failed', error);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
}
