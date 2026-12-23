/**
 * What a new family gets free, as the public landing page says it: the active free plan's story
 * and book grants (`products` of kind `free`), so the page never promises more or less than the
 * ledger gives.
 */
import type { Firestore } from 'firebase-admin/firestore';
import type { Product } from '@/lib/types';
import { readFreePlan } from './ledger';

export type FreeOffer = {
  stories: number;
  books: number;
  /** True when the free grants come back every month (`per_period`). */
  everyMonth: boolean;
  /** The line as shown, e.g. "3 stories and 1 picture book free". */
  text: string;
};

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** The offer from a free plan product; null when it gives no stories or books. Pure. */
export function freeOfferOf(free: Pick<Product, 'grants'> | null): FreeOffer | null {
  if (!free) return null;
  const sum = (component: string) => free.grants.filter((g) => g.component === component).reduce((n, g) => n + g.quantity, 0);
  const stories = sum('story_allowance');
  const books = sum('storybook_allowance');
  if (stories === 0 && books === 0) return null;
  const everyMonth = free.grants.some((g) => (g.component === 'story_allowance' || g.component === 'storybook_allowance') && g.reset === 'per_period');
  const parts = [stories > 0 ? plural(stories, 'story', 'stories') : null, books > 0 ? plural(books, 'picture book', 'picture books') : null].filter(Boolean);
  return { stories, books, everyMonth, text: `${parts.join(' and ')} free${everyMonth ? ' every month' : ''}` };
}

export async function readFreeOffer(db: Firestore): Promise<FreeOffer | null> {
  return freeOfferOf(await readFreePlan(db));
}
