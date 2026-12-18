'use client';

/**
 * Parent: the family's plan (purchasing phases 2 and 3). The plan they are on, or the plans to
 * subscribe to (`GET /api/plans`); plan changes and add-ons here (`POST /api/plans/change`, D22), card and invoices on Stripe's billing page. What the plan still allows
 * (`GET /api/entitlements/summary`), the top-ups for sale (`GET
 * /api/purchases/offers`, bought through Stripe Checkout) and the top-ups
 * bought before (`GET /api/purchases`). Stripe Checkout returns here with
 * `?purchase=<id>`; the page asks for that purchase until the webhook has
 * marked it paid, then refreshes the counts. After a plan Checkout it returns with
 * `?subscribed=1` and asks for the plan until the webhook has recorded it. Monthly add-ons (an
 * extra child) are added and taken off here (`PUT /api/plans/add-ons`). A gift code is used here
 * (`POST /api/gifts/redeem`); a plan given as a gift shows until when it runs.
 */
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useEntitlementSummary } from '@/components/entitlements/entitlement-summary';
import { useUser } from '@/firebase/auth/use-user';
import { grantsText } from '@/lib/catalog/grants-text';
import { RedeemGift } from '@/components/purchases/redeem-gift';
import { api, formatMoney, type PlansView, type PurchaseView, type TopUpOffer, type TopUpOffers } from '@/lib/api';

const POLL_MS = 2000;
const POLL_LIMIT = 30;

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

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
}

/** The plan the family is on, or the plans to subscribe to. */
function PlanSection({ refreshKey, waitForPlan, onPlan }: { refreshKey: number; waitForPlan: boolean; onPlan: () => void }) {
  const [plans, setPlans] = useState<PlansView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const announced = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let tries = 0;
    const load = async () => {
      tries += 1;
      try {
        const found = await api.plans.get();
        if (cancelled) return;
        setPlans(found);
        // Back from Checkout: ask until the webhook has recorded the plan.
        if (waitForPlan && !found.current && tries < POLL_LIMIT) setTimeout(load, POLL_MS);
        else if (waitForPlan && found.current && !announced.current) {
          announced.current = true;
          onPlan();
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load plans');
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey, waitForPlan, onPlan]);

  const go = async (key: string, call: () => Promise<{ url: string }>) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      window.location.assign((await call()).url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setBusy(null);
    }
  };

  // An add-on is charged on the plan's card at once (pro-rated), so no Checkout page.
  const setAddOn = async (priceId: string, quantity: number) => {
    if (busy) return;
    setBusy(`${priceId}:${quantity}`);
    setError(null);
    try {
      setPlans(await api.plans.setAddOn(priceId, quantity));
      onPlan();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(null);
    }
  };

  // Change plan (D6, D22); the current plan's price drops a waiting change.
  const change = async (priceId: string) => {
    if (busy) return;
    setBusy(priceId);
    setError(null);
    try {
      setPlans(await api.plans.change(priceId));
      onPlan();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(null);
    }
  };

  if (!plans?.enabled) return null;
  const current = plans.current;
  const giftPlan = plans.giftPlan;
  const otherPlans = current && !current.startsAt ? plans.offers.filter((o) => o.productId !== current.productId) : [];
  return (
    <>
    <Card data-testid="plan-section">
      <CardHeader>
        <CardTitle className="text-lg">
          {current?.startsAt && giftPlan ? `Your plan: ${giftPlan.name} (a gift), then ${current.name}` : current ? `Your plan: ${current.name}` : giftPlan ? `Your plan: ${giftPlan.name} (a gift)` : 'Plans'}
        </CardTitle>
        {current?.startsAt ? (
          <CardDescription data-testid="plan-starts">
            Starts on {longDate(current.startsAt)}, when your gift plan ends, with your first payment. Each month then gives {grantsText(current.grants)}.
          </CardDescription>
        ) : current ? (
          <CardDescription>
            {current.cancelAtPeriodEnd ? `Ends on ${longDate(current.currentPeriodEnd)}.` : `Renews on ${longDate(current.currentPeriodEnd)}.`}{' '}
            Each month gives {grantsText(current.grants)}.
          </CardDescription>
        ) : giftPlan ? (
          <CardDescription data-testid="gift-plan">
            Your gift plan runs until {longDate(giftPlan.until)}. To carry on after it, choose a monthly plan now: it starts when the gift ends, and you pay nothing until then.
          </CardDescription>
        ) : (
          <CardDescription>A monthly plan for the whole family. Cancel any time; what you made stays yours.</CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <p className="text-red-700">{error}</p>}
        {current?.status === 'past_due' && (
          <p className="text-amber-800">
            Your last payment didn&apos;t go through. Your plan keeps working while the card company tries again; check your card on the billing page.
          </p>
        )}
        {current ? (
          <>
            {!current.startsAt && plans.addOnOffers.length > 0 && (
              <ul className="divide-y" data-testid="add-on-offers">
                {plans.addOnOffers.map((offer) => {
                  const has = current.addOns.find((a) => a.priceId === offer.priceId)?.quantity ?? 0;
                  return (
                    <li key={offer.priceId} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {offer.name}
                          {has > 0 && <Badge variant="secondary" className="ml-2">{has} on your plan</Badge>}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {offer.description || grantsText(offer.grants)}, {formatMoney(offer.amountMinor, offer.currency)} a month each
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        {has > 0 && (
                          <Button variant="outline" onClick={() => setAddOn(offer.priceId, has - 1)} disabled={busy !== null} aria-label={`Take one ${offer.name} off`}>
                            {busy === `${offer.priceId}:${has - 1}` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Take one off'}
                          </Button>
                        )}
                        <Button onClick={() => setAddOn(offer.priceId, has + 1)} disabled={busy !== null}>
                          {busy === `${offer.priceId}:${has + 1}` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Add one'}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {!current.startsAt && plans.addOnOffers.length > 0 && (
              <p className="text-sm text-muted-foreground">
                Adding one charges your card now for the rest of this month. Taking one off takes the unused part of this month off your next bill.
              </p>
            )}
            {current.pendingChange && (
              <div className="flex items-center justify-between gap-3 rounded-md bg-muted p-3" data-testid="plan-pending-change">
                <p className="text-sm">
                  Changes to {current.pendingChange.name} on {longDate(current.pendingChange.at)}.
                </p>
                <Button variant="outline" size="sm" onClick={() => change(current.priceId)} disabled={busy !== null}>
                  {busy === current.priceId ? <LoaderCircle className="h-4 w-4 animate-spin" /> : `Keep ${current.name}`}
                </Button>
              </div>
            )}
            {otherPlans.length > 0 && (
              <ul className="divide-y" data-testid="plan-changes">
                {otherPlans.map((offer) => (
                  <li key={offer.priceId} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="font-medium">{offer.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {offer.description || grantsText(offer.grants)}, {formatMoney(offer.amountMinor, offer.currency)} a month
                      </p>
                    </div>
                    <Button variant="outline" onClick={() => change(offer.priceId)} disabled={busy !== null || current.pendingChange?.priceId === offer.priceId}>
                      {busy === offer.priceId ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Change to this'}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {otherPlans.length > 0 && (
              <p className="text-sm text-muted-foreground">
                A bigger plan starts now: you pay the difference for the rest of this month, and this month&apos;s books become the new plan&apos;s, less what you used. A smaller plan starts at your next renewal.
              </p>
            )}
            <Button variant="outline" onClick={() => go('portal', () => api.plans.portal())} disabled={busy !== null}>
              {busy === 'portal' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Card, invoices or cancel'}
            </Button>
          </>
        ) : waitForPlan ? (
          <div className="flex items-center gap-3">
            <LoaderCircle className="h-5 w-5 animate-spin text-muted-foreground" />
            <p className="text-muted-foreground">Setting up your plan…</p>
          </div>
        ) : plans.offers.length === 0 ? (
          <p className="text-muted-foreground">There are no plans to choose yet.</p>
        ) : (
          <ul className="divide-y" data-testid="plan-offers">
            {plans.offers.map((offer) => (
              <li key={offer.priceId} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{offer.name}</p>
                  <p className="text-sm text-muted-foreground">{offer.description || grantsText(offer.grants)}</p>
                </div>
                <Button onClick={() => go(offer.priceId, () => api.plans.start(offer.priceId))} disabled={busy !== null}>
                  {busy === offer.priceId ? <LoaderCircle className="h-4 w-4 animate-spin" /> : `${formatMoney(offer.amountMinor, offer.currency)} a month`}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Have a gift code?</CardTitle>
        <CardDescription>
          {current ? 'Plan months given to a family already on a plan pay your next bills instead.' : 'Plan months start today, or when a gift plan you already have ends.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <RedeemGift onRedeemed={onPlan} />
      </CardContent>
    </Card>
    </>
  );
}

function PlanPage() {
  const { user } = useUser();
  const params = useSearchParams();
  const returnedPurchase = params.get('purchase');
  const subscribed = params.get('subscribed') === '1';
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

      <PlanSection refreshKey={refreshKey} waitForPlan={subscribed} onPlan={onPaid} />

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
