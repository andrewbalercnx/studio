'use client';

/**
 * Close the account, or keep one that is closing (decision 6). Closing needs the account password
 * (the server checks the sign-in is under five minutes old); the account is then kept for 30 days,
 * and everything goes after that except the order and payment records, with child data taken out.
 */
import { useState } from 'react';
import { EmailAuthProvider, getAuth, reauthenticateWithCredential } from 'firebase/auth';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authErrorMessage } from '@/lib/auth-errors';
import { api, type AccountClosure } from '@/lib/api';

function day(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function CloseAccount({ closure, onChange }: { closure: AccountClosure | null; onChange: (closure: AccountClosure | null) => void }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const keep = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.parent.keepAccount();
      onChange(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const close = async () => {
    setBusy(true);
    setError(null);
    try {
      const user = getAuth().currentUser;
      if (!user?.email) throw new Error('This account has no password to check.');
      try {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
      } catch (err: unknown) {
        throw new Error(authErrorMessage((err as { code?: string })?.code));
      }
      await user.getIdToken(true);
      onChange((await api.parent.closeAccount()).closure);
      setOpen(false);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (closure) {
    return (
      <Card className="border-destructive" data-testid="account-closing">
        <CardHeader>
          <CardTitle className="text-lg">Your account is closing</CardTitle>
          <CardDescription>
            On {day(closure.deletesOn)} we delete your children&apos;s profiles, photos, voices, stories, books and styles, and your sign-in.
            Order and payment records stay, without your children&apos;s details, for six years for tax.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button onClick={() => void keep()} disabled={busy} data-testid="account-keep">
            {busy && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
            Keep my account
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>
    );
  }

  if (!open) {
    return (
      <Button variant="ghost" className="w-full text-destructive" onClick={() => setOpen(true)} data-testid="account-close-open">
        Close my account
      </Button>
    );
  }

  return (
    <Card className="border-destructive" data-testid="account-close">
      <CardHeader>
        <CardTitle className="text-lg">Close your account?</CardTitle>
        <CardDescription>
          We keep everything for 30 days in case you change your mind, and email you once to say when. After that we delete your
          children&apos;s profiles, photos, voices, stories, books and styles, and your sign-in. Order and payment records stay, without
          your children&apos;s details, for six years for tax. A plan stops at the end of the month you have paid for.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="close-password">Your password</Label>
          <Input id="close-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <Button variant="destructive" onClick={() => void close()} disabled={busy || !password} data-testid="account-close-confirm">
            {busy && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
            Close my account
          </Button>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
            Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
