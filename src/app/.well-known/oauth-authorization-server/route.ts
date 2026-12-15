import { NextResponse } from 'next/server';
import { appBaseUrl } from '@/server/auth-email/password-reset';
import { authorizationServerMetadata } from '@/server/mcp/server';

/**
 * GET /.well-known/oauth-authorization-server — RFC 8414 metadata for
 * Storypic's OAuth server (MCP clients only: CIMD, public clients, S256 PKCE).
 * Public.
 */
export async function GET() {
  return NextResponse.json(authorizationServerMetadata(appBaseUrl()), {
    headers: { 'Cache-Control': 'public, max-age=300' },
  });
}
