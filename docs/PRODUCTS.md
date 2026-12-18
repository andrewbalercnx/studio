# Products, prices, entitlements and Stripe

> **Last Updated**: 2026-12-16 (purchasing phase 3a: plans) · Build plan and decisions:
> `docs/sprints/purchasing/PLAN.md`.

What Storypic sells, what each thing gives a family, how the app spends it, and how products reach
Stripe. Families can subscribe to a monthly plan and buy top-ups (one-time extras) while the
`purchasing` flag is on for them, and printed books by card or with print credits.

## Three layers

### 1. Entitlement components (code)

What a product can give. Each needs enforcement code, so the list is fixed in
`src/lib/catalog/entitlement-components.ts`; admins assemble products from it.

| Key | Meter | Spent or checked in |
|-----|-------|---------------------|
| `story_allowance` | quota | `src/server/creation/finish.ts`, when a story is finished |
| `storybook_allowance` | quota | `src/server/books/service.ts`, when a Book is made |
| `print_credit` | consumable | `src/server/orders/service.ts`, paying for a print order with credits |
| `ai_credit` | consumable | `src/server/entitlements/ai-meter.ts`, per AI action, priced in `config/aiCredits` |
| `personal_style_slots` | capacity | `src/server/personal-styles/service.ts`, how many personal Styles may exist |
| `child_slots` | capacity | `src/server/entitlements/child-slots.ts`, how many children may be active |
| `feature_voice_clone` | feature | `src/server/entitlements/ai-meter.ts`, before a narrator voice is cloned |
| `feature_dancing_avatar` | feature | `src/server/entitlements/ai-meter.ts` (the dance) and the avatar job (`familyHasFeature`) |

Quota and consumable units are spent; capacity is never spent, it caps how many may exist at once.
A feature is on while any live lot of it exists (give 1, `lifetime`; on a plan it lasts while the plan
runs). `ai_credit`, `child_slots` and the features are enforced only with the `purchasing` flag on.
Free gives no features; each paid plan should give both. Without the dancing avatar a child still
gets a waiting animation: one of the ready-made ones at Admin → Waiting animations.

Each grant in a product says how it resets: `one_time` (given once when bought), `per_period`
(given again each billing period; unused units end with the period) or `lifetime` (given once, never
ends).

### 2. Products and prices (admin data)

- **Product** (`products`): `name`, `description`, `kind` (`one_time` | `subscription` | `free`),
  `set` (`plans` | `top_ups` | `prints` | `gifts`, `src/lib/catalog/product-sets.ts`), `scope`,
  `interval` (subscriptions), `grants[]`, optional `printProductId`, `active`, and `stripe` (below).
- **Price** (`prices`): `productId`, `currency`, `amountMinor` (pence, VAT included), `interval`,
  `active`, and `stripe` (below).

A sellable item is an active product with an active price. The **free plan** is the one active
product of kind `free`; every family gets its grants (`src/server/entitlements/ledger.ts`). It has no
price and is never published to Stripe.

Admin: `/admin/products` (`/api/admin/products`, `/api/admin/prices`). Families read active products
with their active prices from `GET /api/catalog`.

### 3. Entitlement ledger (runtime)

`entitlementLedgers/{parent uid}` holds dated **lots**: a quantity of one component, from one source
(`free`, `admin`, `plan`, `purchase`, `gift`), for the family or one child, valid from a date until a
date or for good. Spending takes from the lot that ends soonest (`src/server/entitlements/lots.ts`)
inside a Firestore transaction. Admins add, take or set lots at `/admin/allowances`; each change is
recorded in `entitlementLedgers/{uid}/grants`.

## Stripe

Prices are set in our admin and published to Stripe (design decision D9). Checkout always names a
published Stripe Price; there is no inline `price_data`, so what a family pays is what the admin
page shows.

**Publish to Stripe** (`/admin/products`, `POST /api/admin/products/{id}/stripe`,
`src/server/stripe/publish.ts`) makes or updates the Stripe Product and every price of the product,
in the mode of the server's `STRIPE_SECRET_KEY`:

| Ours | Stripe | Saved as |
|------|--------|----------|
| product `{id}` | Product with id `sp_{id}`, `metadata.storypicProductId` | `products/{id}.stripe.{test\|live}` = `{ productId, publishedAt, publishedBy }` |
| price `{id}` | Price with lookup key `sp_{id}`, `tax_behavior: inclusive`, recurring for an interval | `prices/{id}.stripe.{test\|live}` = `{ priceId }` |

- **Per mode.** Test and live are separate Stripe accounts' worth of ids, so a product is published
  once with the test key and once with the live key. Checkout reads the ids of the key's mode; a price
  without one answers 503 `PRICE_NOT_PUBLISHED`. TEST_MODE without a key uses an in-memory fake that
  reads the test ids.
- **Safe to repeat.** The fixed product id and price lookup key mean a second publish updates what
  the first made, including an interrupted one, instead of making duplicates. Publish again after
  changing a product's name, description or active switch, or a price's active switch.
- **Published prices keep their amount.** Stripe can't change a price's amount, so once a price has a
  Stripe id in either mode, only `active` can change (409 otherwise), and it can't be deleted. To
  charge a new amount, add a new price, publish, and switch the old one off. A product with anything
  on Stripe can't be deleted either: switch it off.
- **Tax.** Prices are VAT-inclusive GBP (D10). Checkout doesn't yet turn on Stripe Tax; that waits for
  the accountant's answers on VAT registration.

Webhooks (`/api/webhooks/stripe`, `STRIPE_WEBHOOK_SECRET`) are recorded once each in `stripeEvents`.
They mark print orders paid or refunded, and top-ups paid (adding their lots) or refunded (a full
refund ends the lots; a partial refund changes nothing). Every Checkout is for the family's one Stripe
Customer (`billingAccounts`) and accepts promotion codes made in the Stripe dashboard.

## Selling a top-up

1. Admin → Products: a product in the **Top-ups** set, kind **one-time**, scope **family**, with its
   grants (for example 3 storybook allowance, lifetime) and an active GBP one-off price.
2. **Publish to Stripe** (and again once the live key is in).
3. It shows on the parent's **Plan & top-ups** page (`/parent/plan`) for families with `purchasing` on.
   Units bought never expire. To take them back, refund the payment in full in Stripe.

## Selling a plan

1. Stripe dashboard (once per mode): add `invoice.paid`, `customer.subscription.updated` and
   `customer.subscription.deleted` to the webhook, and turn on the Customer portal (payment method,
   invoices, cancel at period end; switching plans and quantities stay off). See
   `docs/DEPLOYMENT.md` §14 step 7.
2. Admin → Products: a product in the **Plans** set, kind **subscription**, interval **month**. Monthly
   units are `per_period` grants (they expire at the end of each month); slots and other lasting
   things are `lifetime` grants, which last as long as the plan. Give it a GBP monthly price and
   **Publish to Stripe**.
3. Families see it on **Plan & top-ups** and subscribe through Checkout. They change plan on the
   same page: an upgrade applies now (Stripe charges the difference for the rest of the month, and
   this month's units become the new plan's, less what was already used); a downgrade applies at the
   next renewal and shows as waiting until then. Card, invoices and cancelling are on "Card,
   invoices or cancel" (Stripe's billing page). If the plan ends, its lots end; everything made stays.

## Selling the Extra child add-on

1. Admin → Products: a product in the **Top-ups** set, kind **subscription**, interval **month**,
   with 1 **Child slot** (`lifetime`, lasts while it is on the plan) and the child's monthly
   allowance (`per_period`). Give it a GBP monthly price and **Publish to Stripe**.
2. Families on a plan see it on **Plan & top-ups** with "Add one" and "Take one off". Adding charges
   the card now for the rest of the month; taking one off credits the unused part to the next bill.
   It is billed with the plan, on the same subscription.

## Selling a gift

1. In Admin → Products, make a product in the **Gifts** set, kind `one_time`, scope `gift`. Under
   "Gift gives" pick either **A bundle** (then add its grants, `one_time` or `lifetime`) or **Months
   of** a plan (then the number of months, 1–24; it has no grants of its own).
2. Add a GBP one-off price and **Publish to Stripe**.
3. It shows at `/gifts` (open to anyone while `purchasing` is on). The buyer pays at Stripe Checkout
   and gets a code (`STORY-XXXX-XXXX`, valid 24 months), on the page and by email. Admin → Gifts lists
   every gift sold.

4. The family uses the code on their Plan page, or by opening its link (`/gift/{code}`) and signing
   in. A bundle adds its stories and books for good. Plan months give the plan's monthly allowance
   each month and its child slots, Style slots and features until the last month ends, starting that
   day or when a gift plan they already have ends. A family already paying for a plan gets what the
   buyer paid as credit on their account instead, which pays their next bills.

5. To undo a gift, refund it in Stripe (or the buyer disputes it): the code stops working, and a used
   gift's stories, books and plan months end, or its credit comes back off the family's account.
   Admin → Gifts can also void a gift without a refund, or give an unused one a new code, which is
   emailed to the buyer.

A family on a gift plan can choose a paid plan before the gift ends: it starts, with its first
payment, on the day the gift ends.

The design and decisions (G1–G6) are in the "Storypic gifts: design" doc.

## What's next

1. Phase 2c: consent to immediate supply at Checkout (D11) and Stripe Tax (D10).
