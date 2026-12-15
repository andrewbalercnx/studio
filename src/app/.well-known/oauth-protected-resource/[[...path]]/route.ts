import { NextResponse } from 'next/server';
import { appBaseUrl } from '@/server/auth-email/password-reset';
import { protectedResourceMetadata } from '@/server/mcp/server';

/**
 * GET /.well-known/oauth-protected-resource[/api/mcp] — RFC 9728 metadata for
 * the MCP endpoint: tells MCP clients which authorization server issues its
 * tokens. Public. The path-suffixed form is the one clients try first.
 */
export async function GET(_request: Request, segment: { params: Promise<{ path?: string[] }> }) {
  const { path } = await segment.params;
  const suffix = (path ?? []).join('/');
  if (suffix !== '' && suffix !== 'api/mcp') {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json(protectedResourceMetadata(appBaseUrl()), {
    headers: { 'Cache-Control': 'public, max-age=300' },
  });
}
