'use client';

/**
 * Public: where Stripe Checkout returns a gift buyer (`?gift=<id>&session=<Checkout Session id>`).
 * Asks for the gift until the webhook has marked it paid, then shows the code, its link and a card
 * to print. The Checkout Session id is what lets this page see the code: the buyer may have no
 * account. The same code goes to the buyer by email.
 */
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, LoaderCircle, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { grantsText } from '@/components/purchases/grants-text';
import { api, type GiftView } from '@/lib/api';

const POLL_MS = 2000;
const POLL_LIMIT = 30;

function summary(gift: GiftView): string {
  return gift.kind === 'plan_months' ? `${gift.months} month${gift.months === 1 ? '' : 's'} of ${gift.planName}` : grantsText(gift.grants);
}

function Thanks() {
  const params = useSearchParams();
  const giftId = params.get('gift') ?? '';
  const session = params.get('session') ?? '';
  const [gift, setGift] = useState<GiftView | null>(null);
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let tries = 0;
    const ask = async () => {
      tries += 1;
      try {
        const found = await api.gifts.get(giftId, session);
        if (cancelled) return;
        setGift(found);
        if (found.status !== 'pending') return;
      } catch {
        // Keep asking; the page says so if the payment never arrives.
      }
      if (cancelled) return;
      if (tries >= POLL_LIMIT) setGaveUp(true);
      else setTimeout(ask, POLL_MS);
    };
    if (giftId && session) void ask();
    else setGaveUp(true);
    return () => {
      cancelled = true;
    };
  }, [giftId, session]);

  if (!gift?.code) {
    return (
      <main className="mx-auto max-w-xl space-y-4 p-6 text-center">
        {gaveUp ? (
          <p>We haven&apos;t heard from the payment yet. Your code will arrive by email as soon as it does.</p>
        ) : (
          <>
            <LoaderCircle className="mx-auto h-8 w-8 animate-spin" />
            <p>Waiting for your payment to go through…</p>
          </>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl space-y-6 p-6">
      <div className="space-y-2 text-center print:hidden">
        <CheckCircle2 className="mx-auto h-10 w-10 text-green-600" />
        <h1 className="text-2xl font-bold">Thank you</h1>
        <p className="text-muted-foreground">Pass the code on to the family it&apos;s for. We&apos;ve emailed it to you too.</p>
      </div>
      <div className="space-y-3 rounded-2xl border-4 border-amber-400 bg-amber-50 p-8 text-center" data-testid="gift-card">
        <p className="text-lg font-semibold text-amber-900">A StoryPic gift for you</p>
        <p className="text-amber-900">{summary(gift)}</p>
        <p className="font-mono text-3xl font-bold tracking-widest" data-testid="gift-code">
          {gift.code}
        </p>
        <p className="text-sm text-amber-900">
          Open <span className="font-medium">{gift.link}</span>, or type the code on your StoryPic Plan page.
        </p>
        {gift.expiresAt && <p className="text-xs text-amber-800">Use it by {new Date(gift.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>}
      </div>
      <div className="text-center print:hidden">
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="mr-2 h-4 w-4" /> Print the card
        </Button>
      </div>
    </main>
  );
}

export default function GiftThanksPage() {
  return (
    <Suspense fallback={<LoaderCircle className="m-6 h-6 w-6 animate-spin" />}>
      <Thanks />
    </Suspense>
  );
}
