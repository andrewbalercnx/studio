'use client';

/**
 * The link on a gift card (`/gift/{code}`). Signed in, the family uses the code here
 * (`POST /api/gifts/redeem`); otherwise they sign in or create an account and come back here.
 */
import { use } from 'react';
import Link from 'next/link';
import { Gift, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RedeemGift } from '@/components/purchases/redeem-gift';
import { useUser } from '@/firebase/auth/use-user';
import { withNext } from '@/lib/safe-next';

export default function GiftCodePage({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent(use(params).code);
  const { user, loading } = useUser();
  const here = `/gift/${encodeURIComponent(code)}`;

  return (
    <main className="mx-auto max-w-xl space-y-5 p-6 text-center">
      <Gift className="mx-auto h-10 w-10 text-amber-600" />
      <h1 className="text-2xl font-bold">You have a StoryPic gift</h1>
      {loading ? (
        <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
      ) : user ? (
        <div className="space-y-3 text-left">
          <p className="text-center text-muted-foreground">Use it for your family:</p>
          <RedeemGift initialCode={code} />
          <p className="text-center">
            <Link href="/parent/plan" className="underline">
              See your plan
            </Link>
          </p>
        </div>
      ) : (
        <>
          <p className="font-mono text-2xl font-bold tracking-widest">{code}</p>
          <p className="text-muted-foreground">Sign in, or create a free account, to use it. You&apos;ll come back here.</p>
          <div className="flex justify-center gap-3">
            <Button asChild>
              <Link href={withNext('/signup', here)}>Create an account</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={withNext('/login', here)}>Sign in</Link>
            </Button>
          </div>
        </>
      )}
    </main>
  );
}
