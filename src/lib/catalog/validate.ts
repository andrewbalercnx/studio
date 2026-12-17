/**
 * Pure validation for catalog products and prices — shared by the admin API (server-authoritative)
 * and unit tests. Returns a list of human-readable errors (empty = valid).
 */
import type { Product, Price, ProductKind, ProductScope, BillingInterval, GrantReset, Currency } from '@/lib/types';
import { isEntitlementComponentKey } from './entitlement-components';
import { isProductSetKey, PRODUCT_SET_LIST } from './product-sets';

const KINDS: ProductKind[] = ['one_time', 'subscription', 'free'];
const SCOPES: ProductScope[] = ['family', 'child', 'gift'];
const INTERVALS: BillingInterval[] = ['month', 'year'];
const RESETS: GrantReset[] = ['one_time', 'per_period', 'lifetime'];
const CURRENCIES: Currency[] = ['GBP', 'USD', 'EUR'];
/** The longest plan-months gift. */
export const MAX_GIFT_MONTHS = 24;

export type ProductInput = Partial<Product>;
export type PriceInput = Partial<Price>;

export function validateProduct(p: ProductInput): string[] {
  const errors: string[] = [];

  if (!p.name || !p.name.trim()) errors.push('name is required');
  if (!p.kind || !KINDS.includes(p.kind)) errors.push(`kind must be one of: ${KINDS.join(', ')}`);
  if (!p.scope || !SCOPES.includes(p.scope)) errors.push(`scope must be one of: ${SCOPES.join(', ')}`);
  if (!isProductSetKey(p.set)) {
    errors.push(`set must be one of: ${PRODUCT_SET_LIST.map((s) => s.key).join(', ')}`);
  } else {
    // Each set's own rules.
    if (p.kind === 'free' && p.set !== 'plans') errors.push('the free plan belongs to the plans set');
    if (p.set === 'plans' && p.kind === 'one_time') errors.push('a plan is free or a subscription');
    if ((p.set === 'prints') !== !!p.printProductId) errors.push('a printed-book product is in the prints set and links a print product');
    if ((p.set === 'gifts') !== (p.scope === 'gift')) errors.push("a gift has scope 'gift' and is in the gifts set");
    if (p.set === 'gifts' && p.kind !== 'one_time') errors.push('a gift is bought once (kind one_time)');
  }

  // Gifts: plan months (giftOf + months, no grants of its own) or a bundle (grants only).
  const planMonths = !!p.giftOf;
  if (planMonths || p.months != null) {
    if (p.set !== 'gifts') errors.push('only a gift can give plan months');
    if (!planMonths) errors.push('months needs giftOf (the plan the gift copies)');
    if (!Number.isInteger(p.months) || (p.months as number) < 1 || (p.months as number) > MAX_GIFT_MONTHS) {
      errors.push(`months must be a whole number from 1 to ${MAX_GIFT_MONTHS}`);
    }
    if (Array.isArray(p.grants) && p.grants.length > 0) errors.push("a plan-months gift has no grants of its own: it copies its plan's");
  }

  // Subscriptions need a billing interval; non-subscriptions must not have one.
  if (p.kind === 'subscription') {
    if (!p.interval || !INTERVALS.includes(p.interval)) {
      errors.push(`subscription requires interval: ${INTERVALS.join(' | ')}`);
    } else if (p.interval !== 'month') {
      errors.push('subscriptions are monthly (decision D20)');
    }
  } else if (p.interval) {
    errors.push('interval is only valid for subscription products');
  }

  // Grants
  if (planMonths) {
    // checked above
  } else if (!Array.isArray(p.grants) || p.grants.length === 0) {
    errors.push('at least one grant is required');
  } else {
    p.grants.forEach((g, i) => {
      if (!g || !isEntitlementComponentKey(g.component as string)) {
        errors.push(`grant[${i}].component is not a known entitlement component`);
      }
      if (typeof g?.quantity !== 'number' || !Number.isFinite(g.quantity) || g.quantity <= 0) {
        errors.push(`grant[${i}].quantity must be a positive number`);
      }
      if (!g || !RESETS.includes(g.reset)) {
        errors.push(`grant[${i}].reset must be one of: ${RESETS.join(', ')}`);
      }
      // Coherence: per_period only makes sense for subscriptions.
      if (g?.reset === 'per_period' && p.kind !== 'subscription') {
        errors.push(`grant[${i}].reset 'per_period' requires a subscription product`);
      }
    });
  }

  // A printed-book product (links a PrintProduct) should grant a print credit.
  if (p.printProductId && Array.isArray(p.grants) && !p.grants.some((g) => g.component === 'print_credit')) {
    errors.push('a product linked to a PrintProduct should grant print_credit');
  }

  return errors;
}

export function validatePrice(price: PriceInput): string[] {
  const errors: string[] = [];

  if (!price.productId || !price.productId.trim()) errors.push('productId is required');
  if (!price.currency || !CURRENCIES.includes(price.currency)) {
    errors.push(`currency must be one of: ${CURRENCIES.join(', ')}`);
  }
  if (typeof price.amountMinor !== 'number' || !Number.isInteger(price.amountMinor) || price.amountMinor < 0) {
    errors.push('amountMinor must be a non-negative integer (minor units)');
  }
  if (price.interval && !INTERVALS.includes(price.interval)) {
    errors.push(`interval must be one of: ${INTERVALS.join(', ')}`);
  }

  return errors;
}

/** Format a minor-unit amount for display, e.g. (2499,'GBP') -> "£24.99". */
export function formatPrice(amountMinor: number, currency: Currency): string {
  const symbol = currency === 'GBP' ? '£' : currency === 'USD' ? '$' : '€';
  return `${symbol}${(amountMinor / 100).toFixed(2)}`;
}
