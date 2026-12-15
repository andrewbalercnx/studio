'use client';

/**
 * Admin: MCP connections (GET /api/admin/mcp/grants, DELETE /api/admin/mcp/grants/{id}).
 * Each row is one AI assistant a writer or admin connected to Storypic over MCP.
 * Ending one stops its tokens at once; removing the person's role does the same.
 */
import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { useAdminStatus } from '@/hooks/use-admin-status';
import { authFetch } from '@/lib/auth-fetch';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type Grant = {
  id: string;
  uid: string;
  email: string | null;
  clientHost: string;
  clientId: string;
  scopes: string[];
  createdAt: string | null;
  lastUsedAt: string | null;
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await authFetch(path, { cache: 'no-store', ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.ok) throw new Error(body?.error?.message ?? `HTTP ${response.status}`);
  return body.data as T;
}

function when(value: string | null): string {
  return value ? new Date(value).toLocaleString() : '–';
}

export default function McpConnectionsPage() {
  const { isAdmin, loading: authLoading } = useAdminStatus();
  const [grants, setGrants] = useState<Grant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ending, setEnding] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setGrants((await call<{ grants: Grant[] }>('/api/admin/mcp/grants')).grants);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  const end = async (grant: Grant) => {
    setEnding(grant.id);
    try {
      await call(`/api/admin/mcp/grants/${encodeURIComponent(grant.id)}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnding(null);
    }
  };

  if (authLoading) return <LoaderCircle className="m-8 h-6 w-6 animate-spin" />;
  if (!isAdmin) return <p className="p-8">Admins only.</p>;

  return (
    <div className="container mx-auto max-w-4xl space-y-6 p-6">
      <Card>
        <CardHeader>
          <CardTitle>MCP connections</CardTitle>
          <CardDescription>
            AI assistants (claude.ai, Claude Code) that writers and admins connected at{' '}
            <code>/api/mcp</code>. Each acts as its person, with the role their account has right now.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
          {grants === null ? (
            <LoaderCircle className="h-5 w-5 animate-spin" />
          ) : grants.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active connections.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2">Person</th>
                  <th>App</th>
                  <th>Connected</th>
                  <th>Last used</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {grants.map((grant) => (
                  <tr key={grant.id} className="border-t">
                    <td className="py-2">{grant.email ?? grant.uid}</td>
                    <td title={grant.clientId}>{grant.clientHost}</td>
                    <td>{when(grant.createdAt)}</td>
                    <td>{when(grant.lastUsedAt)}</td>
                    <td className="text-right">
                      <Button size="sm" variant="outline" disabled={ending === grant.id} onClick={() => end(grant)}>
                        End
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
