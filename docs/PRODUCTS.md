# Commercial Catalog — Products, Prices & Entitlements

> **Out of date since purchasing phase 1b (2026-12-14)**: the ledger is now dated lots and the free
> tier is the active product of kind `free`; see `docs/SYSTEM_DESIGN.md` §"Entitlements" and
> `docs/SCHEMA.md` `entitlementLedgers`. This file is rewritten in phase 1c
> (`docs/sprints/purchasing/PLAN.md`).

> **Last Updated**: 2026-06-06 · **Status**: catalog + admin management built (payment-agnostic);
> entitlement enforcement wired for story + storybook creation. Print-credit enforcement, purchase
> grants and gifting are deferred (see end). No money moves yet — Stripe is a later sprint.

This describes the payment-agnostic commercial catalog that lets a product manager assemble and manage
purchasable products ("SKUs") from a fixed set of entitlement components, independent of any payment
provider.

## Why a separate layer from `PrintProduct`

`PrintProduct` (see SCHEMA) is the **manufacturing spec + our Mixam cost** for a physical book — not a
customer-facing offer. The catalog here is the **commercial** layer: what we sell, what it grants, and
(eventually) what it costs. A sellable printed-book product *links* a `PrintProduct` for the physical
spec but carries its own customer price and entitlement grant.

## Three layers

### 1. Entitlement components (code-defined)
The grantable building blocks. Fixed in code because each needs enforcement logic; the PM assembles
products from them but does not invent new ones. Registry: `src/lib/catalog/entitlement-components.ts`.

| Key | Meter | Unit | Meaning |
|-----|-------|------|---------|
| `print_credit` | consumable | books | balance that decrements when a physical book is printed |
| `story_allowance` | quota | stories | how many stories may be created |
| `storybook_allowance` | quota | storybooks | how many storybooks may be generated |

Each grant in a product also has a **reset rule**: `one_time` (a print credit), `per_period`
(subscription quota that resets each billing cycle), or `lifetime` (e.g. free tier "1 story ever").

### 2. Products & Prices (data, admin-managed)
- **Product** (`products` collection): an assembled offer — `name`, `kind` (`one_time` | `subscription`
  | `free`), `scope` (`family` | `child` | `gift`), `interval` (`month`/`year`, subscriptions only),
  `grants[]` (components + quantity + reset), optional `printProductId` (link to manufacturing spec),
  `active`. This is what the PM builds.
- **Price** (`prices` collection): a money point on a product — `currency`, `amountMinor` (minor units,
  e.g. pence), `interval`, `active`, and a reserved `externalPriceId` (Stripe later). **£0 is allowed**
  (free tier); a product with **no active price** is "configured, not for sale". Mirrors Stripe's
  Product/Price split 1:1 so there's no migration when payment lands.

A **purchasable SKU = an active product + an active price.**

### 3. Entitlement ledger (runtime)
Per-family / per-child balances that a grant tops up and that story/storybook/print creation consume.
Modelled in `src/lib/entitlements/` (`entitlementLedgers` collection). **Enforcement is wired for
story and storybook creation**:
- `story_allowance` is enforced at the shared **completion chokepoint** `POST /api/storyCompile`
  (covers kids and all parent flows): it pre-flight-blocks at the limit and **consumes on
  completion** (idempotent via a `storyAllowanceConsumed` flag, so abandoned creates never burn
  quota). `kids/create` also calls the non-consuming `POST /api/entitlements/check` at start for an
  early friendly block.
- `storybook_allowance` is consumed inside `POST /api/storybookV2/create`.

The decrement runs in a Firestore transaction (`consumeEntitlement`) so concurrent creates cannot
double-spend. `print_credit` enforcement is deliberately deferred — see Deferred, below.

## How the example cases assemble

| Case | kind / scope | grants | price |
|------|--------------|--------|-------|
| Printed book | `one_time` / `family` (+`printProductId`) | `print_credit ×1 one_time` | per-unit £ |
| Friend buys a print token | `one_time` / `gift` | `print_credit ×1 one_time` | per-unit £ |
| Family subscription | `subscription` / `family`, monthly | `story_allowance ×N per_period`, `storybook_allowance ×M per_period` | £/mo |
| Child subscription | `subscription` / `child`, monthly | `story_allowance ×… per_period`, … | £/mo |
| Free tier (1 story, 2 storybooks) | `free` / `family` | `story_allowance ×1 lifetime`, `storybook_allowance ×2 lifetime` | £0 |

## Management & access

- Admin/PM page: `/admin/products` — list, create, edit (assemble components + prices),
  activate/deactivate.
- Writes go through **server-validated, admin-gated API routes** (`/api/admin/products`,
  `/api/admin/prices`) — pricing is server-authoritative, never trusted from the client.
- Consumer/purchase read: `/api/catalog` returns active products with their active prices, assembled
  server-side (server-first).
- Firestore rules: `products`/`prices` readable by authenticated users, writable by admins only.

## Allowance management (admin, now) and the road to monetisation

`/admin/allowances` (`GET/POST /api/admin/allowances`, `src/server/entitlements/admin-allowances.ts`)
finds a family by email and shows the family pool and each child's own balances; an admin adds to,
takes from, or sets what is left of any component, with a required reason. Each change and the
balance it changed are written in one transaction, and the change is recorded in
`entitlementLedgers/{uid}/grants` (`source: 'admin'`, who, before → after, reason).

That history is the seam for monetisation. A completed purchase will apply its product's grants
with `applyProductGrants` and write a `grants` record with `source: 'purchase'`, the product and
price ids and the payment reference. Gift redemption will do the same with `source: 'gift'`. The
admin page then shows bought, gifted and manual changes in one list. Still to come, in order:
1. Product-driven grants (admin "grant product X" using the catalog, not raw numbers).
2. Stripe Checkout + webhook → grant on payment (`externalPriceId` is the hook).
3. Subscriptions: per-period renewal of quota grants.
4. Parent-facing plan page: current balances, history, buy more.

## Design decisions (agreed defaults)

1. **Components fixed in code; products fully admin-assembled.**
2. **Catalog + admin first; ledger/enforcement second.**
3. **Gifting (friend → print token) is phase 2** (purchaser ≠ recipient + redeemable codes).
4. **Scope resolution (when enforcement lands):** consume a child's own allowance first, then draw
   from the family pool.

## Deferred (clearly out of this build)

- **Print-credit enforcement** — consuming/blocking `print_credit` at print time. **Blocked on
  grants**: the free tier grants no `print_credit` and there is no purchase flow to grant it yet, so
  enforcing it now would reject *every* print order. It lands together with the purchase/grant work
  (Stripe sprint). Story and storybook enforcement are wired — see §3.
- **Granting on purchase** — topping the ledger up from a completed purchase (free-tier seeding is
  wired; purchase grants land with payment).
- **Gifting / redeemable print tokens** — `scope: 'gift'` is modelled in the type but the
  purchaser→recipient redemption flow is phase 2.
- **Payment** — Stripe Checkout/webhooks (separate sprint); `externalPriceId` is the reserved hook.
