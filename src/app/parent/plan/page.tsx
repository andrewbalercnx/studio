'use client';

/**
 * Parent: the family's plan (purchasing phase 2). What the plan still allows
 * (`GET /api/entitlements/summary`), the top-ups for sale (`GET
 * /api/purchases/offers`, bought through Stripe Checkout) and the top-ups
 * bought before (`GET /api/purchases`). Stripe Checkout returns here with
 * `?purchase=<id>`; the page asks for that purchase until the webhook has
 * marked it paid, then refreshes the counts.
 */
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useEntitlementSummary } from '@/components/entitlements/entitlement-summary';
import { useUser } from '@/firebase/auth/use-user';
import { api, formatMoney, type PurchaseView, type TopUpOffer, type TopUpOffers } from '@/lib/api';

const POLL_MS = 2000;
const POLL_LIMIT = 30;

const SINGULAR: Record<string, string> = { stories: 'story', storybooks: 'storybook', books: 'book', styles: 'style', children: 'child', credits: 'credit' };

function grantsText(grants: TopUpOffer['grants']): string {
  return grants.map((g) => `${g.quantity} ${g.quantity === 1 ? (SINGULAR[g.unit] ?? g.unit) : g.unit}`).join(', ');
}

function dateText(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
}

/** After Checkout: waits for the payment to land, up to a minute. */
function ReturnedFromCheckout({ purchaseId, onPaid }: { purchaseId: string; onPaid: () => void }) {
  const [purchase, setPurchase] = useState<PurchaseView | null>(null);
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let tries = 0;
    const ask = async () => {
      tries += 1;
      try {
        const found = await api.purchases.get(purchaseId);
        if (cancelled) return;
        setPurchase(found);
        if (found.status !== 'pending') {
          onPaid();
          return;
        }
      } catch {
        // Keep asking; the page says so if it never arrives.
      }
      if (cancelled) return;
      if (tries >= POLL_LIMIT) setGaveUp(true);
      else setTimeout(ask, POLL_MS);
    };
    void ask();
    return () => {
      cancelled = true;
    };
  }, [purchaseId, onPaid]);

  if (purchase?.status === 'paid') {
    return (
      <Card className="border-green-300 bg-green-50" data-testid="purchase-paid">
        <CardContent className="flex items-center gap-3 py-4">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-green-700" />
          <p className="text-green-900">
            Thank you. {grantsText(purchase.grants)} added to your plan.
          </p>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardContent className="flex items-center gap-3 py-4">
        {gaveUp ? (
          <p className="text-muted-foreground">
            We haven&apos;t heard from the card company yet. If you paid, your top-up appears here within a few minutes.
          </p>
        ) : (
          <>
            <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-muted-foreground" />
            <p className="text-muted-foreground">Confirming your payment…</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function PlanPage() {
  const { user } = useUser();
  const returnedPurchase = useSearchParams().get('purchase');
  const [refreshKey, setRefreshKey] = useState(0);
  const { summary } = useEntitlementSummary(undefined, refreshKey);
  const [offers, setOffers] = useState<TopUpOffers | null>(null);
  const [history, setHistory] = useState<PurchaseView[] | null>(null);
  const [buying, setBuying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api.purchases.offers().then(setOffers).catch((err: Error) => setError(err.message));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    api.purchases.list().then(setHistory).catch(() => setHistory([]));
  }, [user, refreshKey]);

  const onPaid = useCallback(() => setRefreshKey((k) => k + 1), []);

  const buy = async (offer: TopUpOffer) => {
    if (buying) return;
    setBuying(offer.priceId);
    setError(null);
    try {
      const { url } = await api.purchases.start(offer.priceId, 1);
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the payment');
      setBuying(null);
    }
  };

  return (
    <div className="container mx-auto max-w-3xl space-y-6 px-4 py-6">
      <h1 className="text-2xl font-bold">Your plan</h1>

      {returnedPurchase && <ReturnedFromCheckout purchaseId={returnedPurchase} onPaid={onPaid} />}

      {summary && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Left on your plan</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="plan-balances">
              <li>
                <p className="text-2xl font-bold">{summary.story.remaining}</p>
                <p className="text-sm text-muted-foreground">{summary.story.remaining === 1 ? 'story' : 'stories'}</p>
              </li>
              <li>
                <p className="text-2xl font-bold">{summary.storybook.remaining}</p>
                <p className="text-sm text-muted-foreground">{summary.storybook.remaining === 1 ? 'book' : 'books'}</p>
              </li>
              {summary.aiCredits && (
                <li>
                  <p className="text-2xl font-bold">{summary.aiCredits.remaining}</p>
                  <p className="text-sm text-muted-foreground">AI credits</p>
                </li>
              )}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Top-ups</CardTitle>
          <CardDescription>One-off extras that stay on your plan until you use them.</CardDescription>
        </CardHeader>
        <CardContent>
          {error && <p className="mb-3 text-red-700">{error}</p>}
          {!offers ? (
            <div className="flex justify-center py-6">
              <LoaderCircle className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : !offers.enabled || offers.offers.length === 0 ? (
            <p className="text-muted-foreground">There are no top-ups to buy yet.</p>
          ) : (
            <ul className="divide-y" data-testid="top-up-offers">
              {offers.offers.map((offer) => (
                <li key={offer.priceId} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{offer.name}</p>
                    <p className="text-sm text-muted-foreground">{offer.description || grantsText(offer.grants)}</p>
                  </div>
                  <Button onClick={() => buy(offer)} disabled={buying !== null}>
                    {buying === offer.priceId ? <LoaderCircle className="h-4 w-4 animate-spin" /> : `Buy · ${formatMoney(offer.amountMinor, offer.currency)}`}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {history && history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {history.length} {history.length === 1 ? 'top-up' : 'top-ups'} bought
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y" data-testid="purchase-history">
              {history.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {p.productName}
                      {p.quantity > 1 ? ` × ${p.quantity}` : ''} · {formatMoney(p.amountMinor, p.currency)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {dateText(p.paidAt ?? p.createdAt)} · {grantsText(p.grants)}
                    </p>
                  </div>
                  <Badge variant={p.status === 'refunded' ? 'secondary' : 'default'}>{p.status === 'refunded' ? 'Refunded' : 'Paid'}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function ParentPlanPage() {
  return (
    <Suspense>
      <PlanPage />
    </Suspense>
  );
}
