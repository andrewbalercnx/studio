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
| – | Free includes 1 child, the first paid plan 2; further children are an add-on (D16–D18 open) |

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
  they took; `POST /api/entitlements/check` (no callers) removed; `scripts/migrate-ledger-lots.ts`
  creates the Free plan product if none is active and converts old ledgers (owner runs it after
  merge, `docs/DEPLOYMENT.md` §14). Until then old ledgers convert on read (`legacy.ts`).
- **1c. Catalogue.** Product sets; capacity (`child_slots`, `personal_style_slots`), consumable
  (`ai_credit`) and feature components; `MAX_PERSONAL_STYLES_PER_FAMILY` removed; Stripe ids per
  mode and Publish to Stripe; `externalPriceId` removed; the per-family safety cap on AI calls;
  `docs/PRODUCTS.md` rewritten; once the 1b script has run, `src/server/entitlements/legacy.ts`,
  `migrate-lots.ts`, the script and the read-time conversion are removed.

### Phase 2 – one-time purchases
### Phase 3 – plans (Stripe Billing, Customer Portal)
### Phase 4 – gifts
