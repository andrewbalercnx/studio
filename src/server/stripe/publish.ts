/**
 * Publish a catalogue product and its prices to Stripe (design decision D9:
 * prices are set in our admin and pushed to Stripe). Ids are kept per Stripe
 * mode, so test and live each have their own:
 *
 *   products/{id}.stripe.{test|live} = { productId, publishedAt, publishedBy }
 *   prices/{id}.stripe.{test|live}   = { priceId }
 *
 * The mode is the one the server's `STRIPE_SECRET_KEY` is in. A Stripe Price
 * can't change its amount, so a price that has a Stripe id in any mode keeps
 * its amount, currency, interval and product: to charge a new amount, add a
 * new price and switch the old one off (`publishedPriceRefusal`).
 */
import type { Firestore } from 'firebase-admin/firestore';
import type { Price, Product } from '@/lib/types';
import { BadRequestError, NotFoundError, ServiceUnavailableError } from '../errors';
import { stripeIdMode, stripePriceLookupKey, stripeProductId, type StripeGateway, type StripeIdMode } from './gateway';

export type PublishDeps = {
  db: Firestore;
  stripe: () => Promise<StripeGateway | null>;
  now: () => Date;
};

export type PublishResult = {
  mode: StripeIdMode;
  stripeProductId: string;
  prices: Array<{ priceId: string; stripePriceId: string; active: boolean }>;
};

/** True when the price has a Stripe Price in either mode. */
export function isPublishedPrice(price: Pick<Price, 'stripe'> | undefined | null): boolean {
  return Boolean(price?.stripe?.test?.priceId || price?.stripe?.live?.priceId);
}

/** Why an edit to a published price is refused, or null when it may be saved. Only `active` may change. */
export function publishedPriceRefusal(before: Price, after: Partial<Price>): string | null {
  if (!isPublishedPrice(before)) return null;
  const fixed: Array<keyof Price> = ['productId', 'currency', 'amountMinor', 'interval'];
  const changed = fixed.filter((key) => (after[key] ?? null) !== (before[key] ?? null));
  return changed.length
    ? `This price is on Stripe, so its ${changed.join(', ')} can't change. Add a new price and switch this one off.`
    : null;
}

export async function publishProductToStripe(deps: PublishDeps, productId: string, by: string): Promise<PublishResult> {
  const productRef = deps.db.collection('products').doc(productId);
  const snap = await productRef.get();
  if (!snap.exists) throw new NotFoundError('Product not found', { code: 'PRODUCT_NOT_FOUND' });
  const product = { id: snap.id, ...snap.data() } as Product;
  if (product.kind === 'free') throw new BadRequestError("The free plan isn't sold, so it isn't published to Stripe", { code: 'FREE_PLAN' });

  const gateway = await deps.stripe();
  if (!gateway) throw new ServiceUnavailableError('Stripe is not set up (no STRIPE_SECRET_KEY)', { code: 'STRIPE_NOT_CONFIGURED' });
  const mode = stripeIdMode(gateway);

  const priceSnap = await deps.db.collection('prices').where('productId', '==', productId).get();
  const prices = priceSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Price);
  for (const price of prices) {
    if (product.kind === 'subscription' && !price.interval) {
      throw new BadRequestError(`Price ${price.id} needs a billing interval for a subscription`, { code: 'PRICE_INTERVAL' });
    }
  }

  const stripeProduct = await gateway.saveProduct({
    id: stripeProductId(productId),
    name: product.name,
    description: product.description ?? '',
    active: product.active,
    metadata: { storypicProductId: productId },
  });

  const published: PublishResult['prices'] = [];
  for (const price of prices) {
    const saved = await gateway.savePrice({
      lookupKey: stripePriceLookupKey(price.id),
      stripeProductId: stripeProduct.id,
      currency: price.currency,
      unitAmountMinor: price.amountMinor,
      interval: price.interval ?? null,
      active: price.active,
      metadata: { storypicPriceId: price.id, storypicProductId: productId },
    });
    published.push({ priceId: price.id, stripePriceId: saved.id, active: price.active });
  }

  await deps.db.runTransaction(async (tx) => {
    tx.update(productRef, { [`stripe.${mode}`]: { productId: stripeProduct.id, publishedAt: deps.now().toISOString(), publishedBy: by } });
    for (const p of published) tx.update(deps.db.collection('prices').doc(p.priceId), { [`stripe.${mode}`]: { priceId: p.stripePriceId } });
  });

  return { mode, stripeProductId: stripeProduct.id, prices: published };
}
