/**
 * Repositories for the target entities (docs/architecture/target/domain-model.md).
 *
 * These collections do not exist yet; Phase 5 slices start writing them. Child
 * and Character repositories (which embed `likenessSchema`) are added by the
 * Characters slice, together with the rest of their fields. Story turns were
 * added by the creation slice (5.3).
 */
import { defineRepository, defineSubRepository } from './repository';
import { bookPageSchema, bookSchema, castSheetSchema, renderSchema } from './schemas/book';
import { jobSchema } from './schemas/job';
import { manuscriptPageSchema, manuscriptSchema } from './schemas/manuscript';
import { printOrderSchema, stripeEventSchema } from './schemas/order';
import { purchaseSchema } from './schemas/purchase';
import { subscriptionSchema } from './schemas/subscription';
import { storySchema, turnSchema } from './schemas/story';

export const jobs = defineRepository({ path: 'jobs', schema: jobSchema, label: 'Job' });

export const stories = defineRepository({ path: 'stories', schema: storySchema, label: 'Story' });
export const storyTurns = defineSubRepository({ parent: 'stories', name: 'turns', schema: turnSchema, label: 'Story turn' });

export const manuscripts = defineRepository({ path: 'manuscripts', schema: manuscriptSchema, label: 'Manuscript' });
export const manuscriptPages = defineSubRepository({
  parent: 'manuscripts',
  name: 'pages',
  schema: manuscriptPageSchema,
  label: 'Manuscript page',
});

export const books = defineRepository({ path: 'books', schema: bookSchema, label: 'Book' });
export const bookPages = defineSubRepository({ parent: 'books', name: 'pages', schema: bookPageSchema, label: 'Book page' });
export const castSheets = defineSubRepository({
  parent: 'books',
  name: 'castSheets',
  schema: castSheetSchema,
  label: 'Cast sheet',
});
export const renders = defineSubRepository({
  parent: 'books',
  name: 'renders',
  schema: renderSchema,
  label: 'Render',
  immutable: true,
});

export const printOrders = defineRepository({ path: 'printOrders', schema: printOrderSchema, label: 'Order' });
export const stripeEvents = defineRepository({ path: 'stripeEvents', schema: stripeEventSchema, label: 'Stripe event' });
export const purchases = defineRepository({ path: 'purchases', schema: purchaseSchema, label: 'Purchase' });
export const subscriptions = defineRepository({ path: 'subscriptions', schema: subscriptionSchema, label: 'Subscription' });
