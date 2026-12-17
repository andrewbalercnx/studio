/**
 * Product sets: how the catalogue is grouped for families and for the admin (design doc "Product
 * model"; docs/sprints/purchasing/PLAN.md). Code-defined, because each set has its own rules; the
 * products in them are admin data.
 */
import type { ProductSetKey } from '@/lib/types';

export type ProductSetDef = {
  key: ProductSetKey;
  label: string;
  description: string;
  /** A family holds at most one live product of an exclusive set (its plan). */
  exclusive: boolean;
};

export const PRODUCT_SETS: Record<ProductSetKey, ProductSetDef> = {
  plans: {
    key: 'plans',
    label: 'Plans',
    description: 'What a family is on: the free plan or one subscription. A family holds one plan at a time.',
    exclusive: true,
  },
  top_ups: {
    key: 'top_ups',
    label: 'Top-ups and add-ons',
    description: 'Bought on top of any plan: extra books, stories or slots, once or monthly.',
    exclusive: false,
  },
  prints: {
    key: 'prints',
    label: 'Printed books',
    description: 'A physical book, linked to a print product.',
    exclusive: false,
  },
  gifts: {
    key: 'gifts',
    label: 'Gifts',
    description: 'Bought for another family: plan months or a bundle, redeemed with a code.',
    exclusive: false,
  },
};

export const PRODUCT_SET_LIST: ProductSetDef[] = Object.values(PRODUCT_SETS);

export function isProductSetKey(key: unknown): key is ProductSetKey {
  return typeof key === 'string' && key in PRODUCT_SETS;
}
