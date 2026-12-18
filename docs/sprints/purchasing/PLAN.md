# Purchasing: plans, top-ups, prints and AI usage limits

> **Created**: 2026-12-14 · Design and decisions: the "Storypic products and Stripe purchasing – design"
> doc (owner's Claude Doc). This file is the build plan in the repo; the doc holds the reasoning.

## Owner decisions (2026-12-14)

| # | Decision |
|---|----------|
| D1 | Sell plans (subscriptions), top-ups (one-time) and printed books |
| D2 | A paid plan grants books, stories, picture Style slots and premium features |
| D3 | One plan covers the whole family |
| D4 | Unused monthly units expire at the end of the period; bought top-ups never expire |
| D5 | Free plan: 1 story and 2 books once, plus a small AI credit amount |
| D6 | Upgrade now (pro-rated), downgrade at period end |
| D7 | When a plan lapses nothing made is lost; capacity above Free cannot be used for new work |
| D8 | Prices: open, set after the cost report (phase 1a) |
| D9 | Products and prices are made in our admin and pushed to Stripe; no inline `price_data` |
| D10 | UK only, VAT-inclusive GBP, Stripe Tax (VAT registration and rates: accountant to confirm) |
| D11 | Consent to immediate supply at Checkout (wording: solicitor to confirm) |
| D12 | Promo codes at launch, gifts later |
| D13 | One AI credit meter priced per action, plus a per-family safety cap |
| D14 | At a limit: hard stop, with an offer to the parent ("Ask a grown-up" for a child) |
| D15 | A story counts against the allowance when it finishes; story turns count toward the safety cap |
| – | Free includes 1 child, the first paid plan 2; further children are an add-on |
| D16 | An extra child is a monthly add-on to the plan |
| D17 | An extra child brings a slot and its own allowance |
| D18 | Over the limit, the parent picks which children stay active; the others keep their Books but cannot start stories |

## Phases

Each phase starts only with the owner's go-ahead; each PR is merged only with the owner's OK.
Everything customer-facing is behind the flag `purchasing` (off by default).

### Phase 1 – catalogue and ledger rework (no money moves)

- **1a. What AI costs us.** Every AI call log records its kind (text, image, tts, video) and units
  (images, characters, clips); an admin price table (`config/aiPricing`) turns logs into an
  estimated cost; `/admin/ai-costs` shows cost by purpose, per Book, per finished story and by
  family over the last N days. Feeds D8 and the credit price table.
- **1b. Ledger lots.** `entitlementLedgers` holds dated lots instead of one balance per pool; the
  Free plan becomes a catalogue product; `FREE_TIER_GRANTS`, `ensureFreeTier`,
  `buildFreeTierLedger`, `freeTierGranted`, the balance maps and `src/lib/entitlements/ledger.server.ts`
  are removed; one migration script converts existing ledgers.
  Built: lots in `src/server/entitlements/{lots,ledger}.ts`; Books and print orders record the lots
  they took; `POST /api/entitlements/check` (no callers) removed. PR #122, merged 2026-12-15; the
  owner ran the ledger conversion the same day (2 of 2 ledgers).
- **1c. Catalogue**, in four PRs:
  1. Old-ledger conversion and its script removed; the free plan is given per component; capacity
     component `personal_style_slots` replaces `MAX_PERSONAL_STYLES_PER_FAMILY`; product sets
     (`products.set`). PR #123.
  2. Capacity component `child_slots` (Free 1, first plan 2, Extra child add-on 1) and
     `children.paused`, enforced behind `purchasing` (D16–D18). PR #126.
  3. Consumable `ai_credit` priced per action (`config/aiCredits`, Admin → AI costs), the per-family
     safety cap (`aiUsage`), `/api/tts` and voice preview and clone onto the harness (the diagnostics
     ElevenLabs version switch removed). Feature components wait for plans (phase 3).
  4. Stripe ids per mode and Publish to Stripe; `externalPriceId` removed; `docs/PRODUCTS.md` rewritten. Built: `src/server/stripe/` (gateway moved from orders, `publish.ts`), `POST /api/admin/products/{id}/stripe`; Stripe Product id `sp_{id}`, Price lookup key `sp_{id}`; published prices keep their amount.

### Phase 2 – one-time purchases

- 2a + 2b (PR #152, built): one Stripe Customer per family and mode (`billingAccounts`), used by print
  order and top-up Checkouts; one webhook route with a handler per kind (`src/server/stripe/webhook.ts`,
  `stripeEvents.kind`/`targetId`); top-ups (`src/server/purchases`, `purchases` collection,
  `/api/purchases/**`): Checkout for a published top-up price, the webhook adds `purchase` lots that
  never expire, a full refund ends them, a partial refund changes nothing; promotion codes allowed on
  every Checkout (D12). Parent Plan page `/parent/plan` (balances, top-ups, history, waits for the
  payment after Checkout) and a "get more" link where a story or book limit stops a child. All behind
  `purchasing`.
- The Extra child add-on is monthly (D16), so it moves to phase 3.
- 2c (open): consent to immediate supply at Checkout (D11, Terms wording for the solicitor) and Stripe
  Tax (D10, waits for the accountant).
- PR #156 (built): "Out of AI credits" toast with "Get more" on every parent screen that spends AI
  credits (closes #153).
### Phase 3 – plans (Stripe Billing, Customer Portal)

Decisions (2026-12-16): D19 an upgrade mid-month gives the new plan's monthly amount minus what was
already used this month; D20 plans are monthly only at launch; D21 a plan keeps working while Stripe
retries a failed payment and ends only when the subscription is cancelled; D22 plan changes and
add-ons happen on our Plan page, and Stripe's portal keeps card, invoices and cancel.

- 3a (PR #158): subscriptions. `src/server/plans`, `subscriptions` collection, `/api/plans`,
  `/api/plans/portal`; the webhook reconciles from Stripe's subscription snapshot (lots per billing
  month for `per_period` grants, one lot for the plan's life for the rest; ended with the plan);
  Plan page shows the plan or the plans to choose, and links to the Customer Portal. Plans must be
  monthly (`validateProduct`).
- 3b (PR #159): upgrades and downgrades (D6, D19) through the portal. The reconcile makes the
  current month's plan lots match the plan now: new quantity, spent kept; components the plan lacks end.
- 3c (PR #160): the Extra child add-on (D16, D17) as more items on the plan's subscription,
  `PUT /api/plans/add-ons`. Stripe's portal cannot change a subscription with two products, so plan
  changes moved to our Plan page too (D22, `POST /api/plans/change`): upgrade now, downgrade at the
  renewal through a subscription schedule (`subscriptions.pendingChange`). The portal keeps card,
  invoices and cancel.
- 3d (PR #170): premium features (Andrew, 2026-12-17: lock both to paid plans). Components of meter
  `feature`: `feature_voice_clone`, `feature_dancing_avatar`, given by paid plans; the AI meter refuses
  a clone or a dance without them (402 `PLAN_FEATURE`), and the avatar job skips the dance. Personal
  Styles stay on slots. Andrew (14:55): free families need ready-made animations instead, picked by
  the parent with a default, so the "dancing avatar" became the **waiting animation**: a library at
  `/admin/waiting-animations`, a picker on each child's page, the server decides what plays.
- 3d generate (PR #171): Andrew chose "Generate them in Admin" (17:53). **Generate one** on the admin
  page: describe a character, it is drawn and then animated with the dance video model
  (`waitingAnimation.make` / `.check` jobs). Uploads stay.
### Phase 4 – gifts

Design and decisions: the "Storypic gifts: design" doc. Andrew (2026-12-17) approved G1–G6 as
recommended: plan months and story bundles; the buyer passes the code on (we never email the
recipient); a family already on a paid plan gets the gift's price as a Stripe balance credit; codes
last 24 months; guest Checkout; 3, 6 and 12 months of one plan and one bundle (prices wait on D8).

- 4a (PR #173): sell a gift. Gift products (`giftOf`, `months`), `gifts` and `giftCodes`, guest
  Checkout, the webhook's `gift` kind (code, buyer email, a full refund voids an unredeemed code),
  `/gifts`, `/gifts/thanks` with a printable card, Admin → Gifts.
- 4b (PR #175): redeem. `POST /api/gifts/redeem` from `/gift/{code}` (sign-in returns there with
  `?next=`) and the code box on the Plan page; bundles as lots for good, plan months as dated lots
  written at once (monthly grants a lot a month, the rest one lot for the span), after any running
  gift plan; the "Gift plan until" state (`PlansView.giftPlan`); G3's Stripe balance credit; 10
  refused codes an hour. A plan chosen during a gift plan starts as a Stripe trial ending with the gift (PR #179, fixes #174).
- 4c (PR #177): undo. A full refund, a dispute or an admin voids a gift, used or not: its lots end or
  its credit is taken back off the Stripe balance; expired codes shown; admin void and reissue (new
  code emailed to the buyer). Phase 4 complete.
