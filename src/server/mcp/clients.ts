/**
 * Which MCP clients may ask for a Storypic token, and where they may send the code.
 *
 * Clients identify themselves with a Client ID Metadata Document (CIMD): the
 * `client_id` is an HTTPS URL whose JSON names the client's redirect URIs. We do
 * not run Dynamic Client Registration, so a token can only be issued to a client
 * on this list. Adding a client is a code change on purpose.
 */
import { z } from 'zod';
import { BadRequestError } from '../errors';

/** claude.ai (web, Desktop, mobile, Cowork) and Claude Code. */
export const ALLOWED_CLIENT_IDS: ReadonlySet<string> = new Set([
  'https://claude.ai/oauth/mcp-oauth-client-metadata',
  'https://claude.ai/oauth/claude-code-client-metadata',
]);

const clientMetadataSchema = z.object({
  client_id: z.string().url(),
  client_name: z.string().max(200).optional(),
  redirect_uris: z.array(z.string().url()).min(1).max(20),
});

export type ClientMetadata = {
  clientId: string;
  /** Host of the client_id URL: what the consent screen names, since client_name is self-asserted. */
  clientHost: string;
  clientName: string | null;
  redirectUris: string[];
};

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const CACHE_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5_000;
const cache = new Map<string, { at: number; value: ClientMetadata }>();

/** For tests. */
export function clearClientMetadataCache(): void {
  cache.clear();
}

/**
 * Reads an allowlisted client's metadata document, cached for an hour.
 * Throws INVALID_CLIENT for an unknown client or a document that does not
 * describe itself.
 */
export async function loadClientMetadata(
  clientId: string,
  options: { fetch?: FetchLike; now?: () => number } = {}
): Promise<ClientMetadata> {
  if (!ALLOWED_CLIENT_IDS.has(clientId)) {
    throw new BadRequestError('This app is not allowed to connect to StoryPic', { code: 'INVALID_CLIENT' });
  }
  const now = (options.now ?? Date.now)();
  const hit = cache.get(clientId);
  if (hit && now - hit.at < CACHE_MS) return hit.value;

  const doFetch = options.fetch ?? fetch;
  let raw: unknown;
  try {
    const response = await doFetch(clientId, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    raw = await response.json();
  } catch (error) {
    console.warn('[mcp/clients] client metadata fetch failed', clientId, (error as Error)?.message ?? error);
    throw new BadRequestError('Could not read the connecting app’s details; try again', { code: 'INVALID_CLIENT' });
  }
  const parsed = clientMetadataSchema.safeParse(raw);
  if (!parsed.success || parsed.data.client_id !== clientId) {
    throw new BadRequestError('The connecting app’s details are invalid', { code: 'INVALID_CLIENT' });
  }
  const value: ClientMetadata = {
    clientId,
    clientHost: new URL(clientId).host,
    clientName: parsed.data.client_name ?? null,
    redirectUris: parsed.data.redirect_uris,
  };
  cache.set(clientId, { at: now, value });
  return value;
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Exact match, except that a loopback redirect (Claude Code's local callback)
 * matches with the port ignored, per RFC 8252 §7.3.
 */
export function redirectUriAllowed(registered: readonly string[], requested: string): boolean {
  let want: URL;
  try {
    want = new URL(requested);
  } catch {
    return false;
  }
  return registered.some((entry) => {
    if (entry === requested) return true;
    let have: URL;
    try {
      have = new URL(entry);
    } catch {
      return false;
    }
    return (
      have.protocol === 'http:' &&
      want.protocol === 'http:' &&
      LOOPBACK_HOSTS.has(have.hostname) &&
      have.hostname === want.hostname &&
      have.pathname === want.pathname &&
      have.search === want.search
    );
  });
}
