/**
 * The one Stripe webhook (`POST /api/webhooks/stripe`). It verifies the
 * signature, then offers the event to each handler (print orders, top-up
 * purchases): the first that recognises it applies it, in the same Firestore
 * transaction that records `stripeEvents/{eventId}`, so every event is applied
 * at most once. Checkout Sessions say what they pay for in
 * `metadata.kind` (`order`, `purchase`, `subscription` or `gift`); refunds are matched by payment intent.
 */
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { stripeEvents } from '../data/repositories';
import { BadRequestError, ServiceUnavailableError } from '../errors';
import type { StripeEvent, StripeGateway } from './gateway';

/** What a Checkout Session pays for: `metadata.kind` and the id it carries. */
export type CheckoutKind = 'order' | 'purchase' | 'subscription' | 'gift';

export type AppliedEvent = { outcome: string; after: null | (() => Promise<void>) };

export interface StripeEventHandler {
  readonly kind: CheckoutKind;
  /** The id of this handler's record the event is about (read outside the transaction), or null when it isn't one of its own. */
  resolve(event: StripeEvent): Promise<string | null>;
  /** Apply the event to that record inside the webhook's transaction; `after` runs once it commits. */
  applyIn(tx: Transaction, event: StripeEvent, id: string): Promise<AppliedEvent>;
}

export type WebhookDeps = { db: Firestore; stripe: () => Promise<StripeGateway | null> };

export function str(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

/** A Checkout Session's `metadata`, as strings. */
export function metadataOf(object: Record<string, unknown>): Record<string, string> {
  const raw = (object.metadata as Record<string, unknown> | undefined) ?? {};
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
}

/**
 * Apply one Stripe event, once. Throws on a bad signature (400) or when Stripe
 * is not configured (503); any other error is a 500, so Stripe retries.
 */
export async function handleStripeWebhook(
  deps: WebhookDeps,
  handlers: StripeEventHandler[],
  rawBody: string,
  signature: string | null
): Promise<{ eventId: string; outcome: string }> {
  const stripe = await deps.stripe();
  if (!stripe) throw new ServiceUnavailableError('Stripe is not configured', { code: 'STRIPE_NOT_CONFIGURED' });
  let event: StripeEvent;
  try {
    event = stripe.constructEvent(rawBody, signature);
  } catch (error) {
    throw new BadRequestError('Invalid Stripe signature', { code: 'INVALID_SIGNATURE', cause: error });
  }

  let target: { handler: StripeEventHandler; id: string } | null = null;
  for (const handler of handlers) {
    const id = await handler.resolve(event);
    if (id) {
      target = { handler, id };
      break;
    }
  }

  const eventRepo = stripeEvents.using(deps.db);
  const result = await deps.db.runTransaction(async (tx) => {
    if (await eventRepo.getIn(tx, event.id)) return { outcome: 'duplicate', after: null } as AppliedEvent;
    const applied: AppliedEvent = target ? await target.handler.applyIn(tx, event, target.id) : { outcome: 'ignored', after: null };
    await eventRepo.createIn(tx, { type: event.type, kind: target?.handler.kind ?? null, targetId: target?.id ?? null, outcome: applied.outcome }, { id: event.id });
    return applied;
  });
  if (result.after) await result.after();
  return { eventId: event.id, outcome: result.outcome };
}
