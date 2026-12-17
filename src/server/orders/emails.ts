/** Order emails (slice 5.5b): sent after the change commits, best effort. */
import type { PrintOrderV2 } from '../data/schemas/order';
import { emailLayout, escapeHtml } from '../parent-email/mailer';

export type SendEmail = (message: { to: string; subject: string; html: string }) => Promise<void>;

function money(order: Pick<PrintOrderV2, 'amountMinor' | 'currency'>): string {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: order.currency }).format(order.amountMinor / 100);
}

export function paidEmail(orderId: string, order: PrintOrderV2, baseUrl: string) {
  const copies = order.quantity === 1 ? 'one printed copy' : `${order.quantity} printed copies`;
  return {
    to: order.contactEmail,
    subject: 'Your StoryPic book order is confirmed',
    html: emailLayout(
      'Thank you for your order',
      `<p>We have your payment of ${money(order)} for ${copies} of your book.</p>
<p>It will be printed and posted to ${escapeHtml(order.shippingAddress.name)}, ${escapeHtml(order.shippingAddress.postalCode)}. We will email you again when it is on its way.</p>
<p><a href="${baseUrl}/orders/${encodeURIComponent(orderId)}">See your order</a></p>`,
      baseUrl
    ),
  };
}

export function shippedEmail(orderId: string, order: PrintOrderV2, baseUrl: string) {
  const tracking = order.mixam.trackingUrl ? `<p><a href="${escapeHtml(order.mixam.trackingUrl)}">Track your parcel</a></p>` : '';
  return {
    to: order.contactEmail,
    subject: 'Your StoryPic book is on its way',
    html: emailLayout('Your book is on its way', `<p>Your printed book has been posted.</p>${tracking}<p><a href="${baseUrl}/orders/${encodeURIComponent(orderId)}">See your order</a></p>`, baseUrl),
  };
}

export function approvalNeededEmail(to: string, orderId: string, order: PrintOrderV2, baseUrl: string) {
  return {
    to,
    subject: `Print order ${orderId} is waiting for approval`,
    html: emailLayout(
      'A paid print order is waiting for approval',
      `<p>${order.quantity} × ${escapeHtml(order.layoutId)}, ${money(order)}, paid by ${order.payment.method ?? 'unknown'}.</p>
<p><a href="${baseUrl}/admin/print-orders">Open print orders</a></p>`,
      baseUrl
    ),
  };
}

/** What happens to the money when an order stops: said the same way in both emails below. */
function moneyBack(order: PrintOrderV2): string {
  if (order.payment.credits) return 'The print credits it used are back on your plan.';
  if (order.payment.method === 'stripe' && order.payment.paidAt) return `Your payment of ${money(order)} is being refunded to your card.`;
  if (order.payment.paidAt) return 'We will be in touch about your payment.';
  return 'Nothing was charged.';
}

/** An admin cancelled the order (e.g. the printer could not take it). */
export function cancelledEmail(orderId: string, order: PrintOrderV2, baseUrl: string) {
  return {
    to: order.contactEmail,
    subject: 'Your StoryPic book order was cancelled',
    html: emailLayout(
      'We had to cancel your order',
      `<p>We're sorry: we couldn't print this order, so we have cancelled it.</p>
<p>${escapeHtml(moneyBack(order))} Your book is still in your library and you can order it again.</p>
<p><a href="${baseUrl}/orders/${encodeURIComponent(orderId)}">See your order</a></p>`,
      baseUrl
    ),
  };
}

/** The payment was refunded from Stripe while the order was still going ahead. */
export function refundedEmail(orderId: string, order: PrintOrderV2, baseUrl: string) {
  return {
    to: order.contactEmail,
    subject: 'Your StoryPic book order was refunded',
    html: emailLayout(
      'Your order was refunded',
      `<p>Your payment of ${money(order)} has been refunded, and this order will not be printed.</p>
<p><a href="${baseUrl}/orders/${encodeURIComponent(orderId)}">See your order</a></p>`,
      baseUrl
    ),
  };
}
