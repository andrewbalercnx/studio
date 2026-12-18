import type { OfferGrant } from '@storypic/shared-types';

const SINGULAR: Record<string, string> = { stories: 'story', storybooks: 'storybook', books: 'book', styles: 'style', children: 'child', credits: 'credit' };

/** What a product gives, in words: "3 stories, 2 books, Narrator voice clone". A premium feature is named, not counted. */
export function grantsText(grants: OfferGrant[]): string {
  return grants.map((g) => (g.unit === 'feature' ? g.label : `${g.quantity} ${g.quantity === 1 ? (SINGULAR[g.unit] ?? g.unit) : g.unit}`)).join(', ');
}
