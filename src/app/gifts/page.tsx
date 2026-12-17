'use client';

/**
 * Public: StoryPic gifts for sale (purchasing phase 4). No sign-in needed: a grandparent or friend
 * picks a gift and pays at Stripe Checkout, which asks for their email. Stripe returns them to
 * `/gifts/thanks` with the code to pass on.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Gift, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { grantsText } from '@/components/purchases/grants-text';
import { api, formatMoney, type GiftOffer, type GiftOffers } from '@/lib/api';

function whatItGives(offer: GiftOffer): string {
  if (offer.kind === 'plan_months') {
    return `${offer.months} month${offer.months === 1 ? '' : 's'} of ${offer.planName}: each month gives ${grantsText(offer.grants)}.`;
  }
  return `${grantsText(offer.grants)}, to use whenever they like.`;
}

export default function GiftsPage() {
  const [offers, setOffers] = useState<GiftOffers | null>(null);
  const [buying, setBuying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.gifts
      .offers()
      .then(setOffers)
      .catch(() => setOffers({ enabled: false, offers: [] }));
  }, []);

  const buy = async (offer: GiftOffer) => {
    setBuying(offer.priceId);
    setError(null);
    try {
      const { url } = await api.gifts.start(offer.priceId);
      window.location.assign(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We could not start the payment. Please try again.');
      setBuying(null);
    }
  };

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="space-y-2 text-center">
        <Gift className="mx-auto h-10 w-10 text-amber-600" />
        <h1 className="text-3xl font-bold">Give StoryPic</h1>
        <p className="text-muted-foreground">
          Give a family stories and picture books made with their own children in them. You get a code to pass on; they use it on
          their Plan page.
        </p>
      </div>
      {error && <p className="text-center text-red-700">{error}</p>}
      {!offers ? (
        <LoaderCircle className="mx-auto h-8 w-8 animate-spin" />
      ) : !offers.enabled || offers.offers.length === 0 ? (
        <p className="text-center text-muted-foreground" data-testid="gifts-closed">
          Gifts aren&apos;t on sale yet. Please come back soon.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2" data-testid="gift-offers">
          {offers.offers.map((offer) => (
            <li key={offer.priceId}>
              <Card className="h-full">
                <CardHeader>
                  <CardTitle className="text-lg">{offer.name}</CardTitle>
                  <CardDescription>{offer.description || whatItGives(offer)}</CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between gap-3">
                  <span className="text-xl font-semibold">{formatMoney(offer.amountMinor, offer.currency)}</span>
                  <Button onClick={() => buy(offer)} disabled={buying !== null}>
                    {buying === offer.priceId ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Gift className="mr-2 h-4 w-4" />} Buy as a gift
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <p className="text-center text-sm text-muted-foreground">
        Codes work for 24 months. See our <Link href="/terms" className="underline">terms</Link>.
      </p>
    </main>
  );
}
