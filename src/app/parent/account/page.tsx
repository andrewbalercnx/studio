'use client';

/**
 * The Account tab: the plan line (what is left and when more comes, from `GET /api/parent/account`),
 * then everything about the account that is not one of the home's jobs: the plan and a gift code,
 * picture styles, PIN, addresses and emails, the app, help tours, signing out, and closing the account
 * (or keeping one that is closing).
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { ChevronRight, LoaderCircle } from 'lucide-react';
import { useAuth } from '@/firebase';
import { useUser } from '@/firebase/auth/use-user';
import { useFeatureFlag } from '@/hooks/use-feature-flag';
import { useAppContext } from '@/hooks/use-app-context';
import { useParentGuard } from '@/hooks/use-parent-guard';
import { useLiveHelpWizards } from '@/hooks/use-live-help-wizards';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RedeemGift } from '@/components/purchases/redeem-gift';
import { CloseAccount } from '@/components/parent/close-account';
import { api, type AccountClosure, type ParentHomePlan } from '@/lib/api';

function Row({ href, label, line, testId }: { href: string; label: string; line?: string; testId: string }) {
  return (
    <Link href={href} data-testid={testId} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
      <span className="flex-1">
        <span className="block font-medium">{label}</span>
        {line && <span className="block text-sm text-muted-foreground">{line}</span>}
      </span>
      <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
    </Link>
  );
}

export default function AccountPage() {
  const auth = useAuth();
  const router = useRouter();
  const { user } = useUser();
  const { startWizard } = useAppContext();
  const { isParentGuardValidated } = useParentGuard();
  const purchasing = useFeatureFlag('purchasing').enabled;
  const personalStyles = useFeatureFlag('personal_styles').enabled;
  const wizards = useLiveHelpWizards();
  const [plan, setPlan] = useState<ParentHomePlan | null>(null);
  const [closure, setClosure] = useState<AccountClosure | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const account = await api.parent.account();
      setPlan(account.plan);
      setClosure(account.closure);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    if (isParentGuardValidated) void load();
  }, [isParentGuardValidated, load]);

  const handleSignOut = async () => {
    if (!auth) return;
    await signOut(auth);
    router.push('/login');
  };

  if (!isParentGuardValidated) return null; // The guard shows the PIN dialog.

  return (
    <div className="mx-auto max-w-xl space-y-6" data-testid="parent-account">
      <div>
        <h1 className="text-2xl font-bold">Account</h1>
        {user?.email && <p className="text-sm text-muted-foreground">{user.email}</p>}
      </div>

      {closure && <CloseAccount closure={closure} onChange={setClosure} />}

      <Card data-testid="account-plan">
        <CardHeader>
          <CardTitle className="text-lg">{plan?.planName ? `Your plan: ${plan.planName}` : 'Your plan'}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {error ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-destructive">{error}</p>
              <Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button>
            </div>
          ) : !plan ? (
            <LoaderCircle className="h-5 w-5 animate-spin" />
          ) : (
            <p data-testid="account-plan-line">{plan.text}</p>
          )}
          {purchasing && (
            <Button asChild variant="outline" size="sm">
              <Link href="/parent/plan">Change plan or get more</Link>
            </Button>
          )}
        </CardContent>
      </Card>

      {purchasing && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Have a gift code?</CardTitle>
            <CardDescription>Plan months start today, or when a gift plan you already have ends. On a paid plan they pay your next bills instead.</CardDescription>
          </CardHeader>
          <CardContent>
            <RedeemGift onRedeemed={() => void load()} />
          </CardContent>
        </Card>
      )}

      <div className="divide-y rounded-lg border bg-card">
        <Row href="/parent/settings" label="PIN, addresses and emails" testId="account-settings" />
        {personalStyles && <Row href="/parent/styles" label="Your own picture styles" testId="account-styles" />}
        <Row href="/install" label="Install the app" line="On a phone or tablet" testId="account-install" />
      </div>

      {wizards.length > 0 && (
        <div className="rounded-lg border bg-card">
          <p className="px-4 pt-3 text-sm font-medium text-muted-foreground">Help tours</p>
          <ul className="divide-y">
            {wizards.map((wizard) => (
              <li key={wizard.id}>
                <button type="button" onClick={() => startWizard(wizard.id)} className="w-full px-4 py-3 text-left hover:bg-muted/50">
                  {wizard.title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Button variant="outline" className="w-full" onClick={handleSignOut} data-testid="account-sign-out">
        Sign out
      </Button>

      {!closure && plan && <CloseAccount closure={null} onChange={setClosure} />}
    </div>
  );
}
