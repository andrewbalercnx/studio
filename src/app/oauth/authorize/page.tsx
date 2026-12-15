'use client';

/**
 * /oauth/authorize — where an MCP client (claude.ai, Claude Code) sends a
 * Storypic writer or admin to connect. Checks the request on the server
 * (POST /api/oauth/authorize/check), signs the person in if needed, and asks
 * for consent; the answer goes to POST /api/oauth/authorize, which says where
 * to send the browser next. Only accounts with the writer or admin claim can
 * approve, and the server checks that again.
 */
import { useEffect, useState } from 'react';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { LoaderCircle } from 'lucide-react';
import { useAuth } from '@/firebase';
import { useUser } from '@/firebase/auth/use-user';
import { authFetch } from '@/lib/auth-fetch';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type CheckedRequest = {
  clientId: string;
  clientHost: string;
  clientName: string | null;
  redirectHost: string;
  loopback: boolean;
  scopes: string[];
};

type Check =
  | { kind: 'consent'; request: CheckedRequest }
  | { kind: 'redirect'; redirectTo: string }
  | { kind: 'error'; message: string };

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await authFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.error?.message ?? `HTTP ${response.status}`);
  return json.data as T;
}

function queryParams(): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(window.location.search).entries());
}

function SignIn() {
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth) return;
    setBusy(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      setError('The email or password is incorrect.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
        Sign in
      </Button>
    </form>
  );
}

export default function AuthorizePage() {
  const auth = useAuth();
  const { user, idTokenResult, loading } = useUser();
  const [check, setCheck] = useState<Check | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    post<Check>('/api/oauth/authorize/check', { params: queryParams() })
      .then((result) => {
        if (result.kind === 'redirect') window.location.replace(result.redirectTo);
        else setCheck(result);
      })
      .catch((err: Error) => setCheck({ kind: 'error', message: err.message }));
  }, []);

  const answer = async (approve: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const { redirectTo } = await post<{ redirectTo: string }>('/api/oauth/authorize', { params: queryParams(), approve });
      window.location.assign(redirectTo);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const privileged = idTokenResult?.claims?.isAdmin === true || idTokenResult?.claims?.isWriter === true;

  let body: React.ReactNode;
  if (!check || loading) {
    body = <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />;
  } else if (check.kind !== 'consent') {
    body = <p className="text-sm text-destructive">{check.kind === 'error' ? check.message : 'Returning to the app…'}</p>;
  } else if (!user) {
    body = <SignIn />;
  } else if (!privileged) {
    body = (
      <div className="space-y-4 text-sm">
        <p>
          You are signed in as <strong>{user.email}</strong>. Only StoryPic writers and admins can connect an AI assistant.
        </p>
        <Button variant="outline" onClick={() => auth && signOut(auth)}>
          Use a different account
        </Button>
      </div>
    );
  } else {
    const request = check.request;
    body = (
      <div className="space-y-4 text-sm">
        <p>
          <strong>{request.clientHost}</strong>
          {request.clientName ? ` (${request.clientName})` : ''} wants to use StoryPic as <strong>{user.email}</strong>.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>It can do what your writer{idTokenResult?.claims?.isAdmin === true ? ' and admin' : ''} role allows through the tools StoryPic offers it.</li>
          <li>Changes to live content and anything that costs AI money ask you to confirm first.</li>
          <li>It cannot see families, children, photos or their stories.</li>
          <li>An admin can end this connection at any time; removing your role ends it too.</li>
        </ul>
        <p className="text-muted-foreground">
          After you allow it, you go back to <strong>{request.redirectHost}</strong>.
        </p>
        {request.loopback && (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900">
            This sends the connection to a program on this computer. Allow it only if you just started connecting from
            Claude Code here.
          </p>
        )}
        <div className="flex items-center justify-between text-muted-foreground">
          <span>Not you?</span>
          <Button variant="link" className="h-auto p-0" onClick={() => auth && signOut(auth)}>
            Use a different account
          </Button>
        </div>
        {error && <p className="text-destructive">{error}</p>}
      </div>
    );
  }

  const consenting = check?.kind === 'consent' && user && privileged && !loading;

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Connect to StoryPic</CardTitle>
          <CardDescription>An AI assistant is asking to work on StoryPic for you.</CardDescription>
        </CardHeader>
        <CardContent>{body}</CardContent>
        {consenting && (
          <CardFooter className="flex gap-2">
            <Button variant="outline" className="flex-1" disabled={busy} onClick={() => answer(false)}>
              Deny
            </Button>
            <Button className="flex-1" disabled={busy} onClick={() => answer(true)}>
              {busy && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
              Allow
            </Button>
          </CardFooter>
        )}
      </Card>
    </main>
  );
}
