# Database Schema Documentation

> **Last Updated**: 2026-12-30 (`storyTypes.characters`: a story type's own characters, cast when a story starts; adventure `stories.modeState.storyTypeCast`; story characters are now also made by every story-writing turn that brings someone in, not only by a chosen option). 2026-12-24 (closing an account: `users.closure` (server-written), `printOrders.erasedAt`; a closed account's documents are deleted 30 days later except orders and payments, kept without child data). 2026-12-23 (`users.pinFailedAttempts` and `pinLockedUntil` are also cleared when a new PIN is set, and a wrong current PIN counts toward the lockout; no field added). 2026-12-23 (`stories.hiddenAt` replaces the `abandoned` status and `abandonedAt`: the child's ✕ hides a Story, a grown-up unhides or deletes it). 2026-12-22 (`stories/*/turns.options[].picture` and `turns.narration`: a picture for each choice and the turn read aloud, for children who cannot read yet; Storage `stories/{storyId}/**` is now server-written only and the owner reads it by `ownerUid`). 2026-12-18 (undoing gifts: `gifts` gains `voidReason`, `creditTakeBack`, `audit[]`; a reissued code's old `giftCodes` doc is deleted). 2026-12-18 (redeeming gifts: `gifts` gains `redeemedAs`, `planStartsAt`, `planEndsAt`, `creditId`; new server-only `giftRedeemTries`; gift lots `gift:{giftId}:{component}` (bundle), `gift:{giftId}:{month}:{component}` and `gift:{giftId}:span:{component}` (plan months); ledger history `source: 'gift'` with `giftId`). 2026-12-17 (new server-only `gifts` and `giftCodes`; `products.giftOf` and `months` for plan-months gifts; `stripeEvents.kind` adds `gift`). 2026-12-17 (`waitingAnimations` gains `status`, `prompt`, `stillUrl`/`stillPath`, `error` for generated ones; new `waitingAnimations` collection and `children.waitingAnimationId`; grant and lot components gain the premium features `feature_voice_clone` and `feature_dancing_avatar`). 2026-12-17 (`subscriptions` gains `addOns` and `pendingChange`). 2026-12-17 (`users.emailPrefs` (the family's email switches: `asks` on, `dailyBooks` and `weeklySummary` off by default) and `users.emailDigest` (what the daily and weekly emails last told, so a repeated run sends nothing), both server-written). 2026-12-17 (new `asks` collection ("Ask a grown-up", server only); `books.status` `locked` is set only by an order and released when it is cancelled). 2026-12-17 (`books.checkedAt`, `checkedBy` and `share`: the parent checks a finished Book and may share it with a private link; `shareLinks` and `stories/*/shareTokens` removed with the old share page, their rules block dropped, `scripts/drop-old-share-links.mjs` deletes existing documents). 2026-12-17 (`characters.keep` and `keepAt`: the child keeps a story-made character as a friend; only kept ones come back in stories; `scripts/keep-story-characters.mjs` marks existing story-made characters kept). 2026-12-17 (`users.onboardingState` removed with the first-book checklist; its `tipsSeen` moves up to `users.tipsSeen`, written by `POST /api/user/tips/{tipId}`; `scripts/drop-onboarding-state.mjs` moves existing values and drops the old field). 2026-12-17 (`characters.photoConsent`: who ticked "I have their OK to use this photo" and when, per photo, server-written by `POST /api/characters/{id}/photos`; a child's `dateOfBirth` is required on create and edit; `users.hasCompletedStartupWizard` and `helpWizards.isDefaultStartup` removed with the startup tour, existing values dropped by `scripts/drop-startup-tour.mjs`). 2026-12-17 (`users.homeDismissed`: suggestions the parent put off with "Not now" on the parent home, per child; server-written by `POST /api/parent/home/dismiss`). 2026-12-16 (new `subscriptions`: a family's plan, a copy of its Stripe Subscription, server only; `stripeEvents.kind` adds `subscription`; plan lots `plan:{subscriptionId}:{periodStart}:{component}` (monthly) and `plan:{subscriptionId}:once:{component}`; ledger history `source: 'plan'` with `subscriptionId`). 2026-12-16 (`users.roles` removed: roles are custom claims only, set by `PUT /api/admin/users/{uid}/roles`; there is no parent role; the rules refuse `roles` on owner create and update; `scripts/drop-user-roles.mjs` removes it from existing documents). 2026-12-16 (new `purchases` (top-ups bought through Stripe Checkout) and `billingAccounts` (the family's Stripe Customer per mode), both server only; `stripeEvents.orderId` replaced by `kind` and `targetId`; ledger history records `source: 'purchase'` with `purchaseId`). 2026-12-15 (`storyTests.storyTypeHash`: what the tested story type says, so a draft tested inline counts for the saved type with the same content). 2026-12-15 (`products.stripe` and `prices.stripe`: Stripe ids per mode, written by Publish to Stripe; `prices.externalPriceId` removed). 2026-12-15 (`devTodos` collection removed: follow-up work is GitHub Issues). 2026-12-15 (new component `ai_credit`; new `aiUsage` collection (safety cap counts, read-aloud carry) and `config/aiCredits` (credit prices, safety cap); `systemConfig/diagnostics.elevenLabsApiVersion` removed (speech uses the `narration` model of `config/aiModels`); AI purpose `voice.clone`). 2026-12-15 (`storyTypes.promptConfig.ledger.threadKinds[]` gains `exactly` and `seeds`). 2026-12-15 (new `storyTests` collection with `steps`: story tests played over MCP, server only, TTL on `expireAt`). 2026-12-15 (`children.paused`; new capacity component `child_slots`). 2026-12-15 (new MCP collections `mcpGrants`, `mcpTokens`, `mcpAuthCodes`, `mcpConfirms`, `mcpUsage`, and the audit log `adminActions`; all server only, TTL on `expireAt`). 2026-12-15 (`storyTypes`: one schema, `src/lib/story-type-schema.ts`; removed `tags`, `defaultPhaseId`, `endingPhaseId`, `levelBands`, `ageRange`, `version`, `levelBandOverrides`, `promptConfig.warmupInstructions`, `promptConfig.model.name`; rules refuse all client writes). 2026-12-15 (`products.set`: product sets; new component `personal_style_slots` (capacity) replaces the fixed three-Style limit; the free plan is given per component; old-shape ledgers are no longer read). 2026-12-14 (`entitlementLedgers` holds dated `lots` instead of `family`/`children` balances and `freeTierGranted`; the free plan is the active `products` doc of kind `free`; `books.allowance` and `printOrders.payment.credits` record `lots` taken instead of `source`). 2026-12-14 (`aiFlowLogs.kind` and `aiFlowLogs.units`: what a call made and its billable units; new `config/aiPricing`, the admin AI price table). 2026-12-14 (`aiFlowLogs.expireAt`: Firestore TTL deletes AI request logs after 90 days). 2026-12-13 (`imageStyles.sampleDescription` removed: every sample image uses one fixed scene; regenerating a sample deletes the old field). 2026-12-13 (`personalStyles` gains `suspendedFrom` and `audit[]` (who suspended, unsuspended, removed, deleted or purged it, when and why); new `contentReports` collection (takedown reports, server only)). 2026-12-13 (`personalStyles` gains `submission`, `submittedAt`, `holdStage`, `sampleStoragePath`, `sampleCheck`, `readyAt`, `reviews[]`; `images[].check` gains `summary`, `reviewedBy`, `reviewedAt`; `jobs.kind` adds `personalStyle.check`, `personalStyle.make`; AI purposes `personalStyle.check`, `personalStyle.describe`, `personalStyle.sample`). 2026-12-13 (`personalStyles` written by `/api/personal-styles/**`; a deleted Style keeps `images[]` rights records with `url`/`storagePath` null, and gains `deletedAt`). 2026-12-13 (new `personalStyles` collection: a family's own picture Style, owner-read, server-written; Storage `users/{uid}/styles/**`). 2026-12-13 (`scene.continuity.viewpoint`: where each picture looks from). 2026-12-13 (`scene.castActions[].outfit` and `manuscripts.outfits` are written by the continuity pass, not pagination; no field added or removed). 2026-12-13 (`manuscripts.setting`; `scene.continuity`: the scene continuity pass). 2026-12-12 (`imageStyles.exampleImages[].source`: where a reference image came from and its licence). 2026-12-12 (`manuscripts.outfits`; `scene.castActions[].outfit`). 2026-12-11 (`jobs.kind` adds `likeness.animate.check`; `likeness.avatarAnimation` may be a still dance-pose image when no video could be made). 2026-12-11 (`stories/*/turns.introducedCast`: characters a turn created, introduced to the child). 2026-12-11 (`storyTypes.backgroundMusic` and `storyGenerators.backgroundMusic` are read again, by `GET /api/stories/{id}/music`; `children.musicEnabled` written through `PATCH /api/children/{id}`). 2026-12-10 (`systemConfig/opsHealth.lastAlertedAt.ai_provider_*`: AI provider alert dedup). 2026-12-10 (`storyTypes.promptConfig.ledger` and the adventure `stories.modeState.ledger { characters, things, threads }`: the story ledger). 2026-12-10 (`storyTypes.lastWrittenBy` and `storyTypes/*/history`: story types written through `/api/internal/story-types`). 2026-12-10 (`storyGenerators.listSecond`). 2026-12-10 (`stories/*/turns.acceptsText`: whether a prompt also takes the child's typed answer). 2026-12-10 (`storyGenerators.ageFrom`, `ageTo`, `recommendFrom`, `recommendTo`: the ages a mode is offered to and recommended for, with per-mode defaults). 2026-12-10 (`storyGenerators.childGuide { about, howTo }`: advice for the child in the mode chooser, the only fields writers may change). 2026-12-10 (`stories/*/turns.input.text`: personal details redacted before storage; no field added). 2026-12-10 (`aiFlowLogs`: harness calls also store `messages` and `generationConfig`, so the whole prompt a flow sent can be read back). 2026-11-11 (`books.allowance`: the pool a Book's allowance came from, and whether it was given back). 2026-11-11 (print copies: `books.print` and `books/*/pages/*.printArt`, server-written; `jobs.kind` adds `book.preparePrint`, `book.printArt`; AI purpose `book.printArt`). 2026-11-11 (`books.layoutId` is now set by the parent through `PUT /api/books/{id}/layout`; no field added). 2026-11-06 (slice 6.3: the old `children`/`characters` fields are gone — `ownerParentUid`, `imageDescription`, `canonicalImageUrl`, `avatarUrl`, `avatarAnimationUrl` and their `*Generation` companions migrated into `ownerUid` + `likeness.*` and dropped (`scripts/drop-legacy-likeness.mjs`); the rules and `listOwnedPeople` match `ownerUid` only). 2026-11-05 (slice 6.4a: authored configuration written through `/api/admin/catalog/**`; writers lose direct browser writes). 2026-11-05 (slice 5.7b: `children`/`characters` server-written in the rules; photo uploads through the routes only in the Storage rules). 2026-11-05 (slice 5.7a: `children`/`characters` gain `ownerUid` and `likeness.*` (server-written; old fields mirrored until the 5.7b migration); `jobs.kind` adds `likeness.avatar`, `likeness.animate`). 2026-11-05 (slice 5.6b: `printStoryBooks` removed; rules deny client access). 2026-11-05 (print orders, slice 5.5b: `printOrders` v2 shape (`schemaVersion: 2`) read by owners via `ownerUid`; new `stripeEvents`; `systemConfig/orders`; `jobs.kind` adds `order.submit`). 2026-11-04 (print render, slice 5.5a: `manuscripts.backCover`; Books get `title`, `end` and `back` pages; `books/*/renders` written by `book.render` with checksums, page count, trim, bleed and spine width; `jobs.kind` adds `book.render`). 2026-11-04 (`users`: roles are custom claims only — owner writes to `roles`, the flat `isAdmin`/`isWriter`/`canShowWizardTargets` fields, and PIN fields are refused; `scripts/set-admin.mjs` sets the claim). 2026-11-02 (`entitlementLedgers/*/grants` history; new `authEmailThrottle`). 2026-11-01 (`aiFlowLogs`: `purpose`, `storyId`, `manuscriptId`, `bookId`, `jobId`, `jobKind`; harness calls always logged). 2026-10-30 (AI model names: Gemini 2.5 and older retired, mapped to 3.x on read). 2026-10-29 (Phase 5.4: `stories` holds Stories (`schemaVersion: 2`) only and is server-written only — the owner reads a Story and its `turns`; `storySessions` (with `messages`, `events`), `children/{id}/sessions`, the legacy story fields and the `stories/{id}/storybooks` subcollection are removed (trial-data reset at deploy, `docs/DEPLOYMENT.md` §10; rules deny every client access to them); `systemConfig/kids-flows` removed; `storyGenerators` is read through `GET /api/creation-modes`. Phase 5.3: target-shaped Stories (`schemaVersion: 2`, `ownerUid`, `modeId`, `cast`, `modeState`…) and the `stories/{id}/turns` subcollection, written by the new creation routes — present, the UI switches in 5.4; AI-introduced characters get `origin: 'story'` / `originStoryId`; rules: owner-read, no client writes on target Stories and turns, legacy owner updates unchanged; `jobs.kind` adds `story.finish`. Phase 5.2: the web app and kids PWA read `books`, `manuscripts` and their pages directly (owner-filtered queries) and create Books through `POST /api/books`; `stories/*/storybooks` is legacy and read-only (no route writes it any more except the old print/share path), kept until the trial data reset. Phase 5.1: new `manuscripts`, `books`, `jobs` collections for the server-side Book pipeline — present, not yet used by the UI; rules owner-read / admin-write. Phase 3 rules: field-level protection for users, sessions, stories and storybooks; owner fields immutable; help docs admin-only; `systemConfig` admin-only except `diagnostics`. Earlier: security rules: `printOrders` writes admin/server-only; `printStoryBooks` owner create limited to drafts without PDF fields, owner update removed). Earlier: 2026-06-11 (W4-A: `users.pinFailedAttempts` + `users.pinLockedUntil` — verify-pin brute-force lockout state; W3-A: printOrders `adminNextAction`/`needsAdminAttention`/`failureSummary`, `systemConfig/opsHealth`; W3-B: `systemConfig/featureFlags`; W3-C: new `feedback` + `tickets` collections, `systemConfig/orderTransparency`; W2-C: page `lastEditedAt`/`lastEditedBy` + audio-reset on parent page edits, printOrders `artStatusSnapshot`/`degradedArtAcknowledged`, `saveAddress` → `users/{uid}/addresses`; W2-B: `users.onboardingState`)
>
> **IMPORTANT**: This document must be updated whenever the Firestore schema changes.
> See [CLAUDE.md](../CLAUDE.md) for standing rules on documentation maintenance.

## Overview

StoryPic Kids uses Cloud Firestore (NoSQL) as its primary database. This document describes all collections, their fields, relationships, and security rules.

---

## Collections

### `users`

User profiles. Roles are not stored here: they are Firebase custom claims (`isAdmin`, `isWriter`).

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Firebase UID |
| `email` | string | Yes | User's email address |
| `createdAt` | timestamp | Yes | Account creation time |
| `pinHash` | string | No | Hashed parent PIN |
| `pinSalt` | string | No | Salt for PIN hash |
| `pinUpdatedAt` | timestamp | No | Last PIN update time |
| `pinFailedAttempts` | number | No | Consecutive failed PIN verifications (brute-force lockout counter; reset on success, when a lock is set, and whenever `POST /api/parent/set-pin` sets a new PIN) |
| `pinLockedUntil` | timestamp | No | PIN verification refused (`429 PIN_LOCKED`) until this time; set for 5 minutes after 5 consecutive failures, removed on the next successful verification or a PIN reset |
| `savedShippingAddress` | PrintOrderAddress | No | Default shipping address |
| `canShowWizardTargets` | boolean | No | Allow wizard target overlays |
| `notifiedUser` | boolean | No | Receives admin notifications for print orders |
| `maintenanceUser` | boolean | No | Receives maintenance/error notification emails |
| `homeDismissed` | map<childId, string[]> | No | Parent home suggestions put off with "Not now", per child (`add_age`, `add_photo`, `add_likes`, `add_friend`, `add_description`, `record_voice`). Written by `POST /api/parent/home/dismiss`; unknown kinds are ignored on read |
| `tipsSeen` | map<string, boolean> | No | In-context tips already shown, keyed by tip id (`storyCreation`, `artGeneration`); a tip shows once per account. Server-written by `POST /api/user/tips/{tipId}` in a transaction |
| `emailPrefs` | map | No | The family's email switches `{ asks, dailyBooks, weeklySummary }` (booleans). Missing keys read as the defaults: `asks` on, `dailyBooks` and `weeklySummary` off. Server-written by `PUT /api/user/email-prefs`; the daily and weekly runs find families with `emailPrefs.dailyBooks == true` / `emailPrefs.weeklySummary == true` |
| `emailDigest` | map | No | What the opt-in emails last did: `dailyTold` (ids of books already named in a daily email and still waiting to be checked), `dailySentAt`, `weeklySentAt` (ISO strings). Server-written by the digest run |
| `closure` | map | No | Set while the account is closing (`POST /api/parent/account/close`): `{ requestedAt, deleteAfter, planToResume }` (ISO strings; `planToResume` is the plan that closing set to stop, or null). Removed by "Keep my account" (`DELETE …/close`). Once `deleteAfter` has passed, the daily run (`POST /api/internal/account-closures/run`) deletes the family. Server-written: rules refuse it from the client |

**Subcollections**:
- `voices/{voiceId}` - Parent's cloned voices for TTS (see `ParentVoice` type)
- `addresses/{addressId}` - Parent's saved shipping addresses (see `SavedAddress` type)

**Security**: Read/write by owner; admins have full access.

**Closing an account** (`src/server/account-closure/erase.ts`): 30 days after `closure.requestedAt` the
family's `children`, `characters`, `stories` (with turns), `manuscripts`, `books`, `jobs`, `asks`,
`entitlementLedgers`, `aiUsage`, `aiRunTraces`, `feedback`, `tickets`, `mcpGrants`, `mcpTokens`, their
Storage files and `users/{uid}` with its subcollections are deleted; `personalStyles` go through the
moderation purge (rights records kept). `printOrders` (stripped, `erasedAt`), `purchases`, `subscriptions`,
`gifts` and `billingAccounts` stay as order and payment records.

---

### `users/{uid}/addresses/{addressId}` (Subcollection)

Saved shipping addresses for print orders.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `name` | string | Yes | Recipient name |
| `line1` | string | Yes | Address line 1 |
| `line2` | string | No | Address line 2 |
| `city` | string | Yes | City/Town |
| `state` | string | No | County/Region |
| `postalCode` | string | Yes | Postcode |
| `country` | string | Yes | Country code (e.g., "GB") |
| `label` | string | No | User label (e.g., "Home", "Work") |
| `isDefault` | boolean | No | Default address flag |
| `createdAt` | timestamp | Yes | Creation time |
| `updatedAt` | timestamp | Yes | Last update time |

**Migration**: Legacy `savedShippingAddress` field on user document is auto-migrated to this subcollection on first access.

**Write paths**: `POST /api/user/addresses` (address book CRUD) and, since Sprint W2-C,
`POST /api/printOrders/mixam` with `saveAddress: true` (checkout opt-in; deduped on
line1 + postcode; the first saved address becomes the default).

**Security**: Read/write by owner; admins have full access.

---

### `children`

Child profiles owned by parents.

**Likeness (slice 5.7)**: the target fields live under `likeness`:
`{ photos, appearance, portrait, avatar, avatarSource ('portrait' | 'description' | 'photo'), avatarAnimation,
likenessJob: { describe, portrait, avatar, animate } }` (each job summary `{ jobId, status }`), plus `ownerUid`.
Children and Characters are written only by the server (the `/api/children/**` and
`/api/characters/**` routes and the `likeness.*` jobs) and by admins; the rules refuse browser writes.
Documents are in the target shape: `ownerUid` and a normalised `likeness` object. The old field names
(`ownerParentUid`, `imageDescription`, `canonicalImageUrl`, `avatarUrl`, `avatarAnimationUrl` and their
`*Generation` companions) were migrated into `likeness.*` and then dropped in slice 6.3
(`scripts/migrate-likeness.mjs`, then `scripts/drop-legacy-likeness.mjs`). The same applies to `characters`.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `displayName` | string | Yes | Child's display name |
| `pronouns` | 'he/him' \| 'she/her' \| 'they/them' | No | Defaults to 'they/them' |
| `dateOfBirth` | timestamp | Yes | Child's birth date. Required when a child is made or edited through `/api/children` (the setup asks month and year and stores the 1st of the month); older children may lack it, and the parent home then suggests adding it |
| `photos` | string[] | No | Original uploaded photo URLs (also in `likeness.photos`) |
| `photoConsent` | map | No | `{ [photoId]: { by: uid, at: timestamp } }`: the parent ticked "I have their OK to use this photo" for each photo kept (a character's photo is of someone else). Server-written by `POST /api/characters/{id}/photos` (400 `CONSENT_REQUIRED` without it); the entry is removed with its photo |
| `likeness` | object | No | Normalised likeness (ADR-0006): `{ photos, appearance, portrait, avatar, avatarSource, avatarAnimation, likenessJob }` — the single source for appearance, portrait and avatar |
| `likes` | string[] | Yes | Positive preferences |
| `dislikes` | string[] | Yes | Negative preferences |
| `description` | string | No | Child description |
| `ownerUid` | string | Yes | Owning parent's Firebase UID |
| `createdAt` | timestamp | Yes | Creation time |
| `updatedAt` | timestamp | No | Last update time |
| `namePronunciation` | string | No | Phonetic pronunciation for TTS |
| `preferredVoiceId` | string | No | Preferred TTS voice ID (default: Alice `Xb7hH8MSUJpSbSDYk0k2`) |
| `autoReadAloud` | boolean | No | Enable TTS for stories (story creation & reader) |
| `spokenTurns` | boolean | No | Spoken story choices: each story question and choice is read aloud while making a story (`turns.narration`). Default false; only a parent turns it on (guided setup, child page) |
| `musicEnabled` | boolean | No | Enable background music during story creation (default: true). Set from the music button on the play view through `PATCH /api/children/{id}` |
| `paused` | boolean | No | Set by the parent (`PATCH /api/children/{id}`) when the family has more children than its `child_slots`: a paused child keeps everything made but cannot start a new Story, and takes no slot. Read as `false` when absent. Enforced only while the `purchasing` flag is on |
| `waitingAnimationId` | string \| null | No | What plays while the storyteller writes the next question: a `waitingAnimations` id, `own` (the child's own dance, a paid-plan feature while `purchasing` is on), or null for the default. Set through `PUT /api/children/{id}/waiting-animations`; which one plays is decided on the server |
| `deletedAt` | timestamp | No | Soft delete timestamp |
| `deletedBy` | string | No | UID of user who deleted |

**Security**: Parents can CRUD their own children; admins have full access; soft-deleted items hidden from non-admins.

---

### `characters`

Story characters with traits, owned by parents.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `displayName` | string | Yes | Character name |
| `pronouns` | 'he/him' \| 'she/her' \| 'they/them' | No | Defaults to 'they/them' |
| `type` | 'Family' \| 'Friend' \| 'Pet' \| 'Toy' \| 'Other' | Yes | Character type |
| `relationship` | string | No | Family relationship (for type='Family') |
| `namePronunciation` | string | No | Phonetic pronunciation for TTS |
| `photos` | string[] | No | Original uploaded photo URLs (also in `likeness.photos`) |
| `likeness` | object | No | Normalised likeness (ADR-0006): `{ photos, appearance, portrait, avatar, avatarSource, avatarAnimation, likenessJob }` — the single source for appearance, portrait and avatar |
| `likes` | string[] | Yes | Character likes |
| `dislikes` | string[] | Yes | Character dislikes |
| `description` | string | No | Character description |
| `ownerUid` | string | Yes | Owning parent's Firebase UID |
| `childId` | string | No | Optional child-specific (blank = family-wide) |
| `createdAt` | timestamp | Yes | Creation time |
| `updatedAt` | timestamp | Yes | Last update time |
| `isParentGenerated` | boolean | No | true = parent-created, false = AI-generated |
| `origin` | 'parent' \| 'story' | No | Slice 5.3: `story` = introduced by the AI while a Story was created (`POST /api/stories/{id}/turns`); written with the turn |
| `originStoryId` | string | No | Slice 5.3: the Story that introduced it |
| `keep` | `'kept'` \| `'declined'` | No | A story-made character's answer to "Keep {name} as a friend?" at the end of its story, written by `POST /api/characters/{id}/keep` (child mode). Only `kept` brings it back in the child's stories and lists it for the parent; absent (never answered) counts as not kept. Story-made characters from before this existed were marked `kept` by `scripts/keep-story-characters.mjs` |
| `keepAt` | timestamp | No | When `keep` was answered |
| `usageCount` | number | No | Times used in stories |
| `lastUsedAt` | timestamp | No | Last story usage |
| `deletedAt` | timestamp | No | Soft delete timestamp |
| `deletedBy` | string | No | UID of user who deleted |

**Security**: Parents can CRUD their own characters; admins have full access.

---

### `storySessions` — removed (slice 5.4)

The session documents (with `messages` and `events`) and their per-child mirror
`children/{childId}/sessions` belonged to the retired creation flows. Every client now creates Stories
through the creation routes; the trial-data reset deletes these collections and the rules deny all
client access. The kept print and order routes (print slice) still look the old sessions up and find
nothing.

---

### `stories` (Story) and `stories/{id}/turns`

See [Story and turns](#target-model-stories-story-and-storiesidturns) below: every document in
`stories` is a Story written by the creation routes (`schemaVersion: 2`). The legacy fields of the
retired flows (`parentUid`, `storyText`, `metadata.title`, `storyMode`, `actors`, `audioUrl`,
`actorAvatarUrl`, `selectedImageStyle*`, `pageGeneration` / `imageGeneration`, soft delete) and the
`stories/{storyId}/storybooks` subcollection (with its pages, made by the `storybookV2` routes
removed in slice 5.2) are removed by the trial-data reset. Their print code (`printStoryBooks`, `storyBook/printable`, `storyBook/{id}`) was deleted
in slice 5.6b, and their share page, `shareLinks` and `stories/*/shareTokens` were removed with it on
2026-12-17 (`scripts/drop-old-share-links.mjs` deletes any left): a Book's own link (`books.share`) replaces them.

---

### Target model: `stories` (Story) and `stories/{id}/turns`

**Written by the creation routes since slice 5.3; every client uses it since slice 5.4.** One `stories/{storyId}`
document is both the creation in progress and the finished story (ADR-0004), written only by the
creation routes and the `story.finish` job (`docs/architecture/target/creation.md`,
`slices/5.3-creation-server.md`, `slices/5.4-creation-clients.md`). **`schemaVersion: 2`** marks a
Story; a document without it is not a Story (the Book pipeline's `story-source.ts` and the read
routes treat it as not found). Schema: `storySchema` and `turnSchema` in
`src/server/data/schemas/story.ts`. Id `st_<hash(ownerUid, idempotencyKey)>`. There is no client
rename: titles come from the mode or `story.finish`.

| Field | Type | Description |
|-------|------|-------------|
| `schemaVersion` | 2 | Marks a target Story |
| `ownerUid` | string | The family (the child's `ownerUid`) |
| `childId` | string | The hero |
| `modeId` | `wizard` \| `freeplay` \| `guided` \| `friends` \| `adventure` | Creation mode (config: `storyGenerators`, see the mapping in the slice doc) |
| `storyTypeId` | string \| null | `adventure` only |
| `status` | `creating` \| `finishing` \| `complete` \| `failed` | pipeline.md state machine |
| `cast` | CastMember[] | `{ castId, ref: { kind: child\|character, id }, role: hero\|supporting, addedBy: setup\|child\|ai }`; `castId` = `ref.id`. On `done` it becomes who the final text names |
| `text` | string \| null | Final text with `[[cast:<castId>]]` tokens; set on `done` |
| `title`, `synopsis` | string \| null | Written by `story.finish` (synopsis with names, for the story card) |
| `titleHint` | string \| null | A title the mode proposed (wizard, friends); `story.finish` keeps it |
| `modeState` | map | The engine's state between turns (answers, phase, arc step, world state…). Server-only. Adventure keeps the story ledger in `modeState.ledger { characters: [{name, note}], things: [{name, note}], threads: [{id, kind, text, status: open\|resolved, resolution?}] }` |
| `turnCount` | number | Turns recorded |
| `pendingTurn` | `{ idempotencyKey, leaseUntil }` \| null | The turn being processed (one at a time) |
| `idempotencyKey` | string | The create request's key |
| `finishJobId` | string \| null | Latest `story.finish` job |
| `finishRuns` | number | Finishing runs started (a retry after `failed` is a new run) |
| `allowance` | `{ charged, remaining, reason }` \| null | The `story_allowance` decision, made once in the transaction that sets `complete` |
| `error` | `{ code, message }` \| null | Why finishing failed |
| `completedAt` | timestamp \| null | |
| `hiddenAt` | timestamp \| null | Set when the child put the Story away (their ✕, `creating` or `failed` only). It leaves every list the child sees and keeps its status; a grown-up unhides it (`null` again, the child carries on) or deletes it. Replaces the old `abandoned` status and `abandonedAt` (owner step: `scripts/hide-abandoned-stories.mjs`) |
| `createdAt`, `updatedAt` | timestamp | |

#### `stories/{storyId}/turns/{index}`

The creation conversation, server-written. Doc id = `index` zero-padded (`0000`, `0001`…).

| Field | Type | Description |
|-------|------|-------------|
| `ownerUid`, `childId` | string | |
| `index` | number | Order in the conversation |
| `role`, `kind` | `ai`/`prompt`, `child`/`input`, `ai`/`done` | |
| `idempotencyKey` | string \| null | The request that produced it; a repeat returns the recorded reply |
| `prompt`, `promptDisplay` | string \| null | With `[[cast:id]]` tokens / names resolved |
| `options` | `[{ id, text, display, preselected, picture }]` \| null | `picture`: what the choice shows besides its words, chosen on the server (`src/server/creation/turn-pictures.ts`): `{ kind: 'cast', castId, avatarUrl }` for the first cast member the option names other than the hero, else `{ kind: 'icon', icon }` (a key from `TURN_ICON_KEYS`), else null. Absent on turns stored before it |
| `expects` | `choice` \| `text` \| `castPick` \| null | UI hint |
| `acceptsText` | boolean \| null | The child may type their own answer besides the options (set by the mode; null on turns stored before the field, read as true for freeplay and guided) |
| `progress` | `{ step, of }` \| null | |
| `addedCast` | string[] | castIds that joined with this turn |
| `introducedCast` | string[] | castIds of characters this turn created (subset of `addedCast`); the play screens introduce them before the prompt. Default `[]` |
| `narration` | `{ voiceId, promptUrl, optionUrls: { [optionId]: url \| null } }` \| null | A prompt turn read aloud in the child's narrator voice, made with the turn while `children.spokenTurns` is on (`src/server/creation/turn-voice.ts`). MP3s in Storage at `stories/{storyId}/turns/{index}/{prompt\|option-<id>}-<uuid>.mp3`. A clip that failed or took over 12 s is null. Null when read-aloud is off, on `done` turns and on turns stored before it |
| `input`, `inputDisplay` | ChildInput \| null, string \| null | `{kind:'choice',optionId}` \| `{kind:'text',text}` \| `{kind:'castPick',castIds}`. Typed text is stored with personal details replaced by `[private detail]` (`src/server/creation/personal-details.ts`) |

**Characters introduced by the AI** are created in `characters` with `origin: 'story'`,
`originStoryId`, `ownerUid`, `childId` (scoped to the hero), `isParentGenerated: false`,
`photos: []` and no avatar — in the same transaction as the turn that introduced them.
They come back in later stories only once the child keeps them (`keep: 'kept'`); until then only the
Story that made them (and its Book) uses them.

**Read by clients**: the web app and kids PWA listen to `stories/{id}` and its `turns` (filtered on
`ownerUid`) while a Story is being created; lists and readers (and mobile) use `GET /api/stories` and
`GET /api/stories/{id}`, which render title, synopsis, text and prompts with names on the server.

**Security**: owner reads the Story and its turns (`ownerUid == request.auth.uid`; lists filter on
`ownerUid`); no client writes at all (create, update, delete and turns are admin/server only).

### Target model: `manuscripts`, `books`, `jobs`

Written by the server-side Book pipeline (slice 5.1; `docs/architecture/target/domain-model.md`,
`pipeline.md`, `slices/5.1-book-server.md`) and used by the web app and the kids PWA since slice 5.2
(`slices/5.2-book-clients.md`): they create Books with `POST /api/books` and read these documents
directly through listeners (`src/hooks/use-books.ts`). List queries on `books` and on the `pages`
subcollections filter on `ownerUid == request.auth.uid`, which the owner-read rules require; the
browser never writes them. The mobile app does not use them yet. Schemas are the zod schemas in
`src/server/data/schemas/` (repositories validate every read and write). Every document, including
subcollection documents, carries **`ownerUid`** (ADR-0007). `createdAt` / `updatedAt` are server
timestamps on all of them.

#### `manuscripts/{manuscriptId}`

The words of a Story in a Form, split into story pages. Id `ms_<hash(storyId, formId, length, density)>`,
so one per shape.

| Field | Type | Description |
|-------|------|-------------|
| `ownerUid` | string | Story owner |
| `storyId` | string | `stories/{storyId}` (a `complete` Story) |
| `childId` | string | From the story (persona scope) |
| `form` | string | Form id (`storyOutputTypes` doc id) |
| `readingLevel` | string | From the Form (`ageRange`, else `all`) |
| `length` | number | Story pages (picture books 12, 16 or 24). Fixed |
| `density` | string | `picture-led`, `balanced` or `text-led`. Fixed |
| `status` | `draft` \| `paginating` \| `ready` \| `failed` | Narration does not change it |
| `narration` | `{ voiceId }` \| null | Child's `preferredVoiceId` or the default voice |
| `cover` | Scene \| null | Scene notes for the cover picture (written by pagination) |
| `backCover` | Scene \| null | Scene notes for the back cover picture: everyone together, celebrating, the hero always present (written by pagination; older Manuscripts derive it from the last page) |
| `outfits` | map castId → string | The outfit each character is introduced in, copied from their first page; their cast sheet is drawn wearing it (written by the continuity pass; by pagination on Manuscripts made before 2026-12-13; `{}` on older Manuscripts) |
| `setting` | `{ season, timeline, tone, feelingArc, locations: map locationKey → description }` \| null | The book-wide setting decided by the continuity pass after pagination: the season, how time passes, the pictures' overall feel and how it changes through the book, and the one canonical look of each place. Null when the pass failed or on older Manuscripts |
| `title` | string \| null | Story title at pagination (cover text) |

#### `manuscripts/{manuscriptId}/pages/{n}`

| Field | Type | Description |
|-------|------|-------------|
| `ownerUid` | string | |
| `pageNumber` | number | 1-based; also the doc id |
| `text` | string | The words a child reads: names resolved, no `$$id$$` tokens, no audio directions |
| `narrationText` | string \| null | What the narrator reads: names as pronounced, `[directions]` kept |
| `scene` | Scene | `{ location, presentCast: castId[], action, locationKey, mood, tag, castActions: [{castId, action, outfit?}], continuity? }`. `continuity` = `{ timeOfDay, season, weather, lighting, viewpoint, feeling, notes }` from the continuity pass (`notes`: what the picture keeps from other pages); absent on older Manuscripts or when the pass failed. `outfit`: what the character wears on this page, from the continuity pass's wardrobe, carried forward from the page an outfit starts on (their first page, or one whose text changes their clothes); absent when the pass gave them none or failed. `tag` ∈ `indoor-day`, `outdoor-day`, `indoor-night`, `outdoor-night`. `castId` = the child/character doc id |
| `narrationUrl` | string \| null | Storage URL of the page's narration |

#### `books/{bookId}`

A Manuscript drawn in a Style (and, later, laid out with a print Layout).

| Field | Type | Description |
|-------|------|-------------|
| `ownerUid` | string | |
| `manuscriptId`, `storyId`, `childId` | string | `childId` copied for the persona scope |
| `styleId` | string | `imageStyles` id |
| `layoutId` | string \| null | `printLayouts` id the parent chose (`PUT /api/books/{id}/layout`); null for screen only. The pictures stay screen-shaped; print copies are made for it |
| `print` | map \| null | Print copies of the pictures for `layoutId`: `{ layoutId, run, status (preparing \| ready \| partial \| failed), total, done, failed }`, rolled up by `book.preparePrint`. A new run replaces it; `null` without a template or after the pictures are redrawn. Orders need `status: ready` |
| `printProductId` | string \| null | Print slice |
| `status` | `draft` \| `illustrating` \| `ready` \| `partial` \| `failed` \| `locked` | `partial`: some pages failed after retries. `locked`: an order stands on it (set by `POST /api/orders`); cancelling the order restores the status from the art when no other order stands on it. No route locks or unlocks a Book directly |
| `art` | `{ total, done, failed }` | Rollup over pages with art (front cover, story pages, back cover) |
| `checkedAt`, `checkedBy` | timestamp \| null, string \| null | Set once when the parent says "Looks good" (`POST /api/books/{id}/check`); null until then. Opens Share; a finished Book with no `checkedAt` is "Ready to check" on the parent home |
| `share` | `{ id, createdAt }` \| null | The private read-only link `/share/{id}` (`POST /api/books/{id}/share`; `id` is 16 random bytes, base64url). Cleared by `DELETE …/share`, which turns the link off; read by the public `GET /api/shares/{id}` (Admin SDK, `where share.id ==`) |
| `allowance` | map \| null | The `storybook_allowance` unit this Book used: `{ lots: [{ lotId, units }], refunded }`. Given back to those lots (`refunded: true`) when the Book's Manuscript fails, since the child got nothing. Null for Books made before it was recorded; `lots` is empty for Books made before the ledger had lots (old docs carry `source` instead, ignored) and they give nothing back |

Subcollections:

| Path | Fields |
|------|--------|
| `books/{id}/pages/{n}` | `ownerUid`, `pageNumber` (doc id: 1 = cover, 2 = title, 3…n+2 = story pages, n+3 = end, n+4 = back), `kind` (`cover`, `title`, `story`, `dedication`, `end`, `blank`, `back`; Books are made with `cover`, `title`, `story`, `end`, `back`; `title` and `end` are typeset in print and have no art), `manuscriptPage` (story pages), `artUrl`, `artJob { jobId, status }`, `printArt { layoutId, run, url, method (crop \| extend), aspect (width / height), job { jobId, status } }` (the picture's print copy for the Book's template, written by `book.printArt`; null when none) |
| `books/{id}/castSheets/{castId}` | `ownerUid`, `castId`, `ref { kind: child\|character, id }`, `source` (`portrait`, `photos` or `appearance`), `imageUrl`, `job { jobId, status }` |
| `books/{id}/renders/{renderId}` | Immutable (ADR-0010), written last by `book.render`: `ownerUid`, `medium` (`screen`\|`print`), `layoutId`, `files [{ role (`interior`\|`cover`), storagePath, url, sha256, bytes, pageCount }]`, `printProductId`, `interiorPages` (padding included), `trim { widthIn, heightIn }`, `bleedIn`, `spineWidthMm` (null without a spine). Id `rn_<hash(bookId, layoutId, idempotencyKey)>` |

#### `jobs/{jobId}`

One unit of work (pipeline.md, ADR-0003). Id `job_<hash(idempotencyKey)>`.

| Field | Type | Description |
|-------|------|-------------|
| `ownerUid` | string | |
| `jobId`, `kind` | string | Kinds in use: `story.finish`, `character.avatar`, `manuscript.paginate`, `manuscript.narrate`, `book.prepareCast`, `book.castSheet`, `book.illustrate`, `book.pageArt`, `book.preparePrint`, `book.printArt`, `book.render`, `order.submit`, `likeness.describe`, `likeness.portrait`, `likeness.avatar`, `likeness.animate`, `likeness.animate.check`, `personalStyle.check`, `personalStyle.make` (`character.avatar` is its former name, still run for queued jobs) |
| `target` | `{ collection, id, subpath? }` | What the job writes |
| `input` | map | Handler input |
| `status` | `queued` \| `running` \| `succeeded` \| `failed` \| `cancelled` | |
| `attempt`, `maxAttempts` | number | |
| `leaseUntil` | timestamp \| null | Set while running |
| `error` | `{ code, message, retryable }` \| null | |
| `parentJobId` | string \| null | Coordinator (fan-in) |
| `idempotencyKey` | string | |
| `fanInCompletedAt`, `startedAt`, `finishedAt` | timestamp \| null | |

**Storage paths** (per Book / Manuscript and per job attempt, so a retry never overwrites a file in
use): `books/{bookId}/castSheets/{castId}/{jobId}-{attempt}.{ext}`,
`books/{bookId}/pages/{n}/{jobId}-{attempt}.{ext}`,
`manuscripts/{manuscriptId}/narration/{n}/{jobId}-{attempt}.mp3`, and print renders at
`books/{bookId}/renders/{renderId}/{interior,cover}.pdf` (written before the render document, never after it). Download-token URLs, as today.

**Security**: owner reads (`resource.data.ownerUid == request.auth.uid`; lists must filter on
`ownerUid`); only admins and the server write (ADR-0005). Checked by `npm run test:rules`.

---

### `storyBooks` (Legacy)

Compiled storybooks. **Note**: New data uses `stories/{storyId}/storybooks` subcollection.

See `LegacyStoryWithOutput` type for field definitions.

---

### `printStoryBooks` (removed)

Legacy print-ready storybook configurations, deleted with the legacy print code in slice 5.6b. No
route reads or writes it; Firestore rules give clients no access; the trial-data reset still purges
leftover documents.

---

### `printOrders`

**v2 orders (`schemaVersion: 2`, slice 5.5b)** — written only by the order service (Admin SDK); owners read by `ownerUid`.

| Field | Type | Description |
|-------|------|-------------|
| `ownerUid`, `childId` | string | Family and child (credits are spent from the child's own lots first) |
| `schemaVersion` | 2 | |
| `bookId`, `renderId`, `layoutId` | string | The Book, the pinned immutable render (ADR-0010), the template |
| `printProductId`, `productId`, `priceId` | string | Manufacturing spec; catalogue Product and Price |
| `quantity` | number | 1–10 |
| `unitAmountMinor`, `amountMinor`, `currency` | number, number, string | Price per copy and total charged (VAT and UK delivery included) |
| `shippingAddress` | `{ name, line1, line2, city, state, postalCode, country: 'GB' }` | UK only |
| `contactEmail` | string | Order emails |
| `status` | `rendering` \| `awaiting_payment` \| `paid` \| `awaiting_approval` \| `submitting` \| `submitted` \| `in_production` \| `shipped` \| `delivered` \| `cancelled` \| `refunded` | Lifecycle in `src/server/orders/lifecycle.ts` |
| `statusHistory` | `[{ status, at, by, note }]` | Every change; `by` = uid, `system`, `stripe` or `mixam` (approvals and retries are noted too) |
| `payment` | map | `method` (`stripe` \| `credit` \| `admin`), `checkoutSessionId`, `paymentIntentId`, `paidAt`, `credits { quantity, lots: [{ lotId, units }], returned }` (`lots` empty for orders paid before the ledger had lots, which give nothing back), `refundId`, `refundedAt`, `markedPaidBy`, `note` |
| `approval` | `{ required, approvedBy, approvedAt }` \| null | Set when paid |
| `mixam` | map | `orderId`, `jobNumber`, `status` (last reported), `trackingUrl`, `requestStartedAt` (set before the submit request), `submittedAt`, `lastError` |
| `idempotencyKey` | string | Id `po_<hash(ownerUid, idempotencyKey)>` |
| `erasedAt` | ISO string | Set when the family's account was deleted: the order is kept as a payment record, with `childId`, `bookId`, `renderId` (and on old orders `storyId`, `outputId`, `artStatusSnapshot`, `processLog`, `mixamInteractions`, `lastWebhookPayload`) removed |
| `createdAt`, `updatedAt` | timestamp | |

**Legacy orders** (no `schemaVersion`; the collection was emptied by the trial-data reset). Print fulfillment orders.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `parentUid` | string | Yes | Parent's Firebase UID |
| `storyId` | string | Yes | Source story ID |
| `outputId` | string | Yes | Output ID |
| `version` | number | Yes | Order version |
| `printProductId` | string | Yes | Print product ID |
| `productSnapshot` | PrintProduct | Yes | Frozen product config |
| `quantity` | number | Yes | Order quantity |
| `trimSize` | object | Yes | Width, height, label |
| `pageCount` | number | Yes | Total pages |
| `shippingAddress` | PrintOrderAddress | Yes | Shipping address |
| `contactEmail` | string | Yes | Contact email |
| `paymentStatus` | 'unpaid' \| 'paid' \| 'refunded' | Yes | Payment status |
| `fulfillmentStatus` | MixamOrderStatus | Yes | Fulfillment status |
| `approvalStatus` | 'pending' \| 'approved' \| 'rejected' | Yes | Admin approval |
| `mixamOrderId` | string | No | Mixam order ID |
| `mixamJobNumber` | string | No | Mixam job number |
| `mixamStatus` | string | No | Raw Mixam status from webhook |
| `mixamArtworkComplete` | boolean | No | Whether artwork processing is complete |
| `mixamHasErrors` | boolean | No | Whether there are artwork errors |
| `mixamStatusReason` | string | No | Reason for current Mixam status |
| `mixamArtworkErrors` | array | No | Detailed artwork errors [{itemId, filename, page, message}] |
| `mixamTrackingUrl` | string | No | Shipment tracking URL |
| `mixamTrackingNumber` | string | No | Consignment/tracking number |
| `mixamCarrier` | string | No | Shipping carrier name |
| `mixamParcelNumbers` | string[] | No | Array of parcel numbers |
| `mixamShipmentDate` | string | No | Shipment date |
| `mixamShipments` | array | No | Full shipments array from webhook |
| `lastWebhookPayload` | object | No | Last webhook payload (for debugging) |
| `lastWebhookAt` | timestamp | No | Timestamp of last webhook received |
| `statusHistory` | array | Yes | Status change history |
| `processLog` | array | No | Detailed event log (Sprint W2-C adds a `degraded_art_acknowledged` event for degraded orders) |
| `mixamInteractions` | MixamInteraction[] | No | API request/response and webhook log |
| `artStatusSnapshot` | object | No | Sprint W2-C: `{ completeness, pagesTotal, pagesReady, pagesFailed }` at order time (new-model storybooks) |
| `degradedArtAcknowledged` | boolean | No | Sprint W2-C: true when the parent explicitly confirmed ordering a degraded (partial-art) book |
| `adminNextAction` | object \| null | No | Sprint W3-A: next required admin action `{ action, label, urgent, setAt?, source? }`. Persisted by the Mixam webhook on status changes; also derived fresh server-side by `GET /api/admin/print-orders`. Action ids/mapping in `src/lib/mixam/order-state.ts` |
| `needsAdminAttention` | boolean | No | Sprint W3-A: rollup of `adminNextAction.urgent` for cheap "needs attention" badges |
| `failureSummary` | string \| null | No | Sprint W3-A: one-line failure summary (artwork > validation > rejection > Mixam reason). Persisted by the webhook (null clears it); also computed in the admin list API |
| `createdAt` | timestamp | Yes | Creation time |
| `updatedAt` | timestamp | Yes | Last update time |
| `cancelledAt` | timestamp | No | Cancellation timestamp |
| `cancellationReason` | string | No | Reason for cancellation |
| `cancelledBy` | string | No | Admin UID who cancelled |

**MixamInteraction** (embedded object):

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Unique interaction ID (mxi_*) |
| `timestamp` | string | Yes | ISO timestamp |
| `type` | 'api_request' \| 'api_response' \| 'webhook' | Yes | Interaction type |
| `method` | 'GET' \| 'POST' \| 'PUT' \| 'DELETE' | No | HTTP method (for API calls) |
| `endpoint` | string | No | API endpoint path |
| `requestBody` | any | No | Sanitized request payload |
| `statusCode` | number | No | HTTP status code (for responses) |
| `responseBody` | any | No | Sanitized response payload |
| `durationMs` | number | No | Request duration in milliseconds |
| `error` | string | No | Error message if failed |
| `webhookEvent` | string | No | Webhook event type (for webhooks) |
| `webhookPayload` | any | No | Webhook payload |
| `action` | string | No | Human-readable action name |
| `orderId` | string | No | Mixam order ID |

**Security**: Parents can read their own orders; admins have full CRUD.

---

### `products` (commercial catalog)

Customer-facing commercial offers assembled from entitlement components. Distinct from `printProducts`
(which is the manufacturing spec + Mixam cost). Payment-agnostic. See `docs/PRODUCTS.md`.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `name` | string | Yes | Product name |
| `description` | string | No | Description |
| `kind` | 'one_time' \| 'subscription' \| 'free' | Yes | Billing model |
| `set` | 'plans' \| 'top_ups' \| 'prints' \| 'gifts' | Yes (on save) | Catalogue group (`src/lib/catalog/product-sets.ts`). `plans` is exclusive (one per family) and holds the free plan and subscriptions; `prints` = has `printProductId`; `gifts` = scope `gift`. Products saved before sets have none and show under "No set yet" in the admin until edited |
| `scope` | 'family' \| 'child' \| 'gift' | Yes | Who it applies to / gifting |
| `interval` | 'month' \| 'year' \| null | No | Billing cadence (subscriptions only) |
| `grants` | `ProductGrant[]` | Yes | `{ component, quantity, reset }` — entitlement components granted. `component`: `print_credit` \| `story_allowance` \| `storybook_allowance` \| `personal_style_slots` \| `child_slots` (capacities: how many may exist at once, never spent) \| `ai_credit` (consumable, spent per costly AI action; `config/aiCredits`) \| `feature_voice_clone` \| `feature_dancing_avatar` (premium features: on while any live lot exists, never spent); `reset`: `one_time` \| `per_period` \| `lifetime` |
| `printProductId` | string \| null | No | Link to a `printProducts` doc for printed-book products |
| `giftOf` / `months` | string \| null / number \| null | No | Gifts set only: a plan-months gift names the Plans subscription it copies and gives 1–24 months of it, with no grants of its own; a bundle gift leaves both null and has grants |
| `active` | boolean | Yes | Visible in the catalog |
| `sortOrder` | number | No | Display order |
| `stripe` | map | No | `{ test?: { productId, publishedAt, publishedBy }, live?: … }`: the Stripe Product (`sp_{id}`) per mode, written only by Publish to Stripe. A product with this set can't be deleted |
| `createdAt` / `updatedAt` / `updatedBy` | — | No | Metadata |

**Security**: read by authenticated users; write admin-only (via server-validated admin API).

### `prices` (commercial catalog)

Money points attached to a `products` doc. A purchasable SKU = active product + active price.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `productId` | string | Yes | Parent product |
| `currency` | 'GBP' \| 'USD' \| 'EUR' | Yes | Currency |
| `amountMinor` | number | Yes | Amount in minor units (e.g. pence). 0 = free |
| `interval` | 'month' \| 'year' \| null | No | Recurring cadence; null for one-time |
| `active` | boolean | Yes | Whether this price is for sale |
| `stripe` | map | No | `{ test?: { priceId }, live?: { priceId } }`: the Stripe Price per mode, written only by Publish to Stripe (`src/server/stripe/publish.ts`). Once set, only `active` may change and the price can't be deleted |

**Security**: read by authenticated users; write admin-only. Deleting a product deletes its prices (refused when any is on Stripe).

### `entitlementLedgers`

A family's entitlements as dated lots (one doc per family, id = `parentUid`). Server-authoritative:
written only by `src/server/entitlements/ledger.ts` (charges in the transaction that completes a
Story, creates a Book or pays an order with credits) and by admin adjustments. Pure lot logic:
`src/server/entitlements/lots.ts`.

| Field | Type | Description |
|-------|------|-------------|
| `lots` | `EntitlementLot[]` | Every live lot, and finished ones for 60 days (so a late give-back finds its lot) |
| `createdAt` / `updatedAt` | timestamp | Metadata |

`EntitlementLot`: `id` (e.g. `free:<productId>:<component>`, `admin:<grantId>:<component>`),
`component` (`story_allowance` \| `storybook_allowance` \| `print_credit` \| `personal_style_slots` \| `child_slots` \| `ai_credit` \| `feature_voice_clone` \| `feature_dancing_avatar`), `scope` (`family` \| `child`),
`childId` (null for the family), `quantity`, `spent`, `source` (`free` \| `admin` \| `plan` \| `purchase` \| `gift`),
`sourceRef` (the product, admin grant, purchase, subscription or gift it came from), `validFrom`, `validTo` (null: for good),
`endedAt` (ended early, e.g. a refund; null otherwise). Remaining = `quantity - spent`. A spend takes the
child's own live lots first, then the family's, and within them the lot that expires soonest. A capacity
component (`personal_style_slots`, `child_slots`) is never spent: what a family may have is the sum of its live lots'
quantities, and what is in use is counted from the things themselves.

**Free plan**: for each component the active `products` doc of kind `free` grants, a ledger with no
`free` lot of that component is given one when it is read (stored by the first write). So a component
added to the free plan later reaches every family once, and a changed quantity never tops a family up.

**Security**: `read: owner(parentUid) or admin`; **`write: admin-only`** (clients cannot self-grant).

#### `entitlementLedgers/{parentUid}/grants/{grantId}`

History of every change to a family's lots, newest first in `/admin/allowances`. Written with
the lot change in one transaction, by admin adjustments and by the Stripe webhook when a top-up is
paid (`source: 'purchase'`, positive `quantity`) or fully refunded (negative `quantity`: what was
still unspent and is now ended).

| Field | Type | Description |
|-------|------|-------------|
| `source` | `'admin'` \| `'purchase'` \| `'plan'` \| `'gift'` | What made the change |
| `byUid` / `byEmail` | string \| null | The admin who made it; for a purchase the buyer's uid, for a refund `byEmail: 'stripe'` |
| `purchaseId` | string | Purchases only: the `purchases` doc |
| `subscriptionId` | string | Plans only: the `subscriptions` doc |
| `giftId` | string | Gifts only: the `gifts` doc (`byUid` is the family that used the code) |
| `childId` / `childName` | string \| null | The child whose own lots changed; null for the family's |
| `component` | `EntitlementComponentKey` | Which component |
| `mode` | `'add'` \| `'setRemaining'` | Add N (a new lot) or take N away (latest-expiring lots first), or make exactly N left |
| `quantity` | number | N |
| `remainingBefore` / `remainingAfter` | number | What was left before and after |
| `reason` | string | Required free text |
| `at` | timestamp | When |

**Security**: server only (no client rule; the catch-all denies it).

---

### `printProducts`

Print product catalog.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `name` | string | Yes | Product name |
| `description` | string | Yes | Product description |
| `active` | boolean | Yes | Product availability |
| `blankPages` | number | Yes | Fixed blank pages (e.g., endpapers). Default: 0 |
| `spine` | boolean | Yes | Whether cover PDF includes spine page. Default: true |
| `mixamSpec` | object | Yes | Mixam MxJdf specifications |
| `pricingTiers` | array | Yes | Pricing tiers |
| `shippingCost` | object | Yes | Shipping rates |
| `displayOrder` | number | Yes | Display order |
| `createdAt` | timestamp | Yes | Creation time |
| `updatedAt` | timestamp | Yes | Last update time |

**Page Composition**: The `blankPages` and `spine` fields control PDF generation:
- `blankPages`: Number of fixed blank pages (e.g., front/back endpapers). These are counted in the total page count but not included in the interior PDF.
- `spine`: If true, cover PDF includes front cover + spine + back cover. If false, cover PDF is just front + back.
- Total pages = 2 (cover) + blankPages + interior pages. Must be a multiple of 4.

**Security**: Read by authenticated users; write by admins only.

---

### `promptConfigs`

AI prompt templates for story generation.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `phase` | string | Yes | 'warmup' \| 'storyBeat' \| 'ending' |
| `levelBand` | string | Yes | 'low' \| 'mid' \| 'high' |
| `languageCode` | string | Yes | Language code (e.g., 'en-US') |
| `version` | number | Yes | Config version |
| `status` | 'draft' \| 'live' | Yes | Config status |
| `systemPrompt` | string | Yes | System prompt text |
| `modeInstructions` | string | No | Mode-specific instructions |
| `allowedChatMoves` | string[] | No | Allowed chat moves |
| `model` | object | No | Model name, temperature, maxOutputTokens |

**Security**: Read/write by writers and admins.

---

### `storyPhases`

Story workflow phases.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `name` | string | Yes | Phase name |
| `phaseType` | 'warmup' \| 'storyBeat' \| 'ending' | Yes | Phase type |
| `description` | string | Yes | Phase description |
| `choiceCount` | number | Yes | Number of choices |
| `allowMore` | boolean | Yes | Allow "more options" |
| `status` | 'live' \| 'draft' | Yes | Phase status |
| `orderIndex` | number | Yes | Display order |

**Security**: Read/write by writers and admins.

---

### `storyTypes`

Adventure story types. **One definition**: `src/lib/story-type-schema.ts` (zod). The creation engine reads
documents through it (a document that does not parse is left out), the admin page's types are inferred from it,
and every write goes through `src/server/catalog/story-type-authoring.ts`, which checks it. Fields fall in two
parts: **authored** (what a writer sends, whole) and **server-owned** (stamped or generated; a writer cannot set
them and a replace keeps them).

| Field | Type | Part | Description |
|-------|------|------|-------------|
| `name` | string (1–80) | authored | Story type name |
| `shortDescription` | string (1–300) | authored | One line; shown to the child and in prompts |
| `status` | 'live' \| 'draft' | authored | Only `live` types are offered to children |
| `ageFrom`, `ageTo` | number (0–18) \| null | authored | Age band, inclusive; null = no bound; `ageFrom ≤ ageTo` |
| `arcTemplate.steps[]` | `{ id, label, guidance?, suggestsNewCharacter? }` (1–12, unique ids) | authored | The arc the beats follow |
| `promptConfig.roleDefinition` | string | authored | Who the storyteller is |
| `promptConfig.behaviorRules`, `thematicElements` | string[] | authored | Rules and themes |
| `promptConfig.narrativeStyle` | string | authored | Tone and voice |
| `promptConfig.pacing` | 'slow' \| 'moderate' \| 'fast' | authored | |
| `promptConfig.emotionalTone` | 'gentle' \| 'playful' \| 'adventurous' \| 'calm' | authored | |
| `promptConfig.storyBeatInstructions` | string | authored | Each beat |
| `promptConfig.endingInstructions` | string | authored, optional | The three endings |
| `promptConfig.ledger` | object | authored, optional | What the adventure story ledger tracks: `threadKinds` (1–6 of `{ kind, meaning, max?, exactly?, seeds? }`, kinds unique; `max` = most threads of that kind in the whole story, `exactly` = that many, no more or fewer (not both); `seeds` = 1–12 named items the story must use, at most the `max`/`exactly` count) and `maxOpen` (most open at once). Without it the engine uses `question`, `problem`, `promise`, 3 open |
| `promptConfig.model` | `{ temperature?, maxOutputTokens? }` | authored | Generation settings; the model is chosen by purpose (ADR-0008) |
| `characters` | array | authored, default `[]` | The story type's own characters, 0–4 of `{ role, type: Family\|Friend\|Pet\|Toy\|Other, look, name? }` (roles unique). Each is created as a story character (`characters`, `origin: 'story'`) and cast before the first beat, named `name` or the next name from the story's list; `look` is kept word for word as its description. The adventure keeps which cast member plays each role in `stories.modeState.storyTypeCast [{ role, castId, look }]` |
| `backgroundMusic.prompt` | string | authored, optional | What the music service composes the track from |
| `backgroundMusic.audioUrl`, `storagePath`, `durationMs` | string, string, number | server-owned | The generated track (`POST /api/music/generate`); read by `GET /api/stories/{id}/music` |
| `backgroundMusic.generation` | `{ status: 'idle'\|'pending'\|'generating'\|'ready'\|'error', lastRunAt?, lastCompletedAt?, lastErrorMessage? }` | server-owned | Track generation progress |
| `lastWrittenBy` | string | server-owned | `admin:{uid}` or `writer:{uid}`; `internal-secret` on documents last written by the removed secret route, until their next save |
| `createdAt`, `updatedAt` | timestamp | server-owned | `updatedAt` is the optimistic-concurrency guard for `ifUpdatedAt` |

Removed 2026-12-15 (nothing read them): `tags`, `defaultPhaseId`, `endingPhaseId`, `levelBands`, `ageRange`,
`version`, `levelBandOverrides`, `promptConfig.warmupInstructions`, `promptConfig.model.name`. The reader leaves
them out; every production document was rewritten without them on 2026-12-15.

**Subcollection `history`**: the previous version of the document, copied before every replace (admin page, MCP
`update_story_type` and `restore_story_type_version`), plus `replacedAt` and `replacedBy`.

**Security**: read by any signed-in user; no client writes (the server writes through the schema).

---

### `storyGenerators`

Creation mode configurations, read through the CreationMode adapter (`src/server/creation/modes.ts`): `wizard` ← `wizard`, `freeplay` ← `gemini3`, `guided` ← `gemini4`, `friends` ← `friends`, `adventure` ← `beat`. Every client's mode chooser uses `GET /api/creation-modes` (modes with `status='live'` and `enabledForKids=true`), which serves a user-safe presentation: model jargon hidden, internal fields (prompts, model config) stripped, and one mode flagged `recommended`. `capabilities` and `apiEndpoint` are no longer read by any client (the engines own each mode's behaviour). `backgroundMusic.audioUrl` is the track played while a Story in this mode is made, served by `GET /api/stories/{id}/music` (a StoryType's own music wins).

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID (e.g., 'wizard', 'gemini3', 'gemini4', 'beat') |
| `name` | string | Yes | Display name (e.g., 'Story Wizard') |
| `description` | string | Yes | Description for admin UI |
| `status` | 'live' \| 'draft' \| 'archived' | Yes | Generator status |
| `order` | number | No | Display order on story creation pages (lower = first, default: 0) |
| `enabledForKids` | boolean | No | Show this generator in kids story creation flow (default: true) |
| `ageFrom` / `ageTo` | number \| null | No | Ages (whole years, inclusive) the mode is offered to in `GET /api/creation-modes?childId=`; null = no bound; missing = the mode's default (`src/lib/creation-mode-ages.ts`: friends from 6) |
| `listSecond` | boolean | No | Listed straight after the recommended mode wherever offered; missing = the default (adventure true) |
| `recommendFrom` / `recommendTo` | number \| null | No | Ages the mode is recommended for (listed first, `recommended: true`); null = no bound; missing = the default (guided to 4, freeplay from 5) |
| `childGuide.about` | string | No | Shown to the child in the chooser: what this way of making a story is for. Empty = the built-in default. Writers and admins edit it |
| `childGuide.howTo` | string | No | Shown to the child in the chooser: how to get the best story from it. Empty = the built-in default. Writers and admins edit it |
| `capabilities.minChoices` | number | Yes | Minimum choices per question |
| `capabilities.maxChoices` | number | Yes | Maximum choices per question |
| `capabilities.supportsMoreOptions` | boolean | Yes | Can request additional choices |
| `capabilities.supportsCharacterIntroduction` | boolean | Yes | Can introduce new characters |
| `capabilities.supportsFinalStory` | boolean | Yes | Generates final compiled story |
| `capabilities.requiresStoryType` | boolean | Yes | Needs story type selection first |
| `apiEndpoint` | string | Yes | API route path (e.g., '/api/storyWizard') |
| `styling.gradient` | string | Yes | Tailwind gradient classes |
| `styling.darkGradient` | string | No | Dark mode gradient classes |
| `styling.icon` | string | No | Lucide icon name or URL |
| `styling.loadingMessage` | string | Yes | Message shown during generation |
| `backgroundMusic.prompt` | string | No | AI prompt for music generation |
| `backgroundMusic.audioUrl` | string | No | Firebase Storage URL for music |
| `backgroundMusic.storagePath` | string | No | Storage path for file management |
| `backgroundMusic.durationMs` | number | No | Music duration in milliseconds |
| `backgroundMusic.generation.status` | 'idle' \| 'generating' \| 'ready' \| 'error' | No | Music generation status |
| `backgroundMusic.generation.lastRunAt` | timestamp | No | Last generation attempt |
| `backgroundMusic.generation.lastCompletedAt` | timestamp | No | Last successful generation |
| `backgroundMusic.generation.lastErrorMessage` | string | No | Error message if failed |
| `prompts` | Record<string, string> | No | Custom AI prompts (keys vary by generator) |
| `defaultModel` | AIModelName | No | Default AI model for this generator |
| `defaultTemperature` | number | No | Default temperature (0.0-2.0) for this generator |
| `promptConfig` | Record<string, PromptConfig> | No | Per-prompt model and temperature overrides |
| `promptConfig.[key].model` | AIModelName | No | AI model for this specific prompt |
| `promptConfig.[key].temperature` | number | No | Temperature for this specific prompt |
| `kidFriendlyName` | string | No | Optional admin override: user-facing name served by `/api/creation-modes` (takes precedence over built-in jargon-free overrides) |
| `kidFriendlyDescription` | string | No | Optional admin override: user-facing description served by `/api/creation-modes` |
| `recommendedForKids` | boolean | No | Optional admin flag: marks this generator as the "Recommended for first-timers" option in choosers (defaults to the wizard when unset) |
| `createdAt` | timestamp | No | Creation time |
| `updatedAt` | timestamp | No | Last update time |

**AIModelName Values**: `'googleai/gemini-3.8-flash'`, `'googleai/gemini-3.5-flash'`, `'googleai/gemini-3.1-pro-preview'`. Retired names stored in Firestore are mapped to current models on read (`src/lib/retired-models.ts`)

**Prompts Keys by Generator**:
- **wizard**: `questionGeneration`, `storyGeneration`
- **gemini3**: `systemPrompt`
- **gemini4**: `systemPrompt`, `phase_opening`, `phase_setting`, `phase_characters`, `phase_conflict`, `phase_action`, `phase_resolution`, `phase_development`
- **friends**: `characterProposal`, `scenarioGeneration`, `synopsisGeneration`, `storyGeneration`

**Responses**: every mode answers through the creation routes as turns (`expects`, options with `display`); see `turns` above.

**Security**: Read by all authenticated users; write by admins only.

---

### `storyOutputTypes`

Output format definitions (Picture Book, Poem, etc.).

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `name` | string | Yes | Output type name |
| `status` | 'live' \| 'draft' \| 'archived' | Yes | Type status |
| `ageRange` | string | Yes | Target age range |
| `shortDescription` | string | Yes | Brief description |
| `childFacingLabel` | string | Yes | Child-friendly label |
| `category` | 'picture_book' \| 'poem' \| 'coloring_pages' \| 'audio_script' | Yes | Output category |
| `defaultPrintLayoutId` | string | No | Print layout ID - determines image dimensions for storybooks |
| `imageUrl` | string | No | Display image URL shown to children when selecting book type |
| `imagePrompt` | string | No | AI prompt for generating the display image |
| `layoutHints` | object | No | Page count, aspect ratio hints |
| `aiHints` | object | No | AI generation hints |
| `paginationPrompt` | string | No | Pagination prompt |
| `tags` | string[] | Yes | Category tags |

**Security**: Read/write by writers and admins.

---

### `printLayouts`

Print layout templates.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `name` | string | Yes | Layout name |
| `leafWidth` | number | Yes | Leaf width in inches |
| `leafHeight` | number | Yes | Leaf height in inches |
| `leavesPerSpread` | 1 \| 2 | Yes | Printed leaves per story page: 2 = a spread template (words and picture on facing pages). Drives the interior page count: title + end + story pages × this, padded to the product's page multiple and minimum |
| `font` | string | No | Font family |
| `fontSize` | number | No | Font size in points |
| `coverLayout` | PageLayoutConfig | No | Front cover config |
| `backCoverLayout` | PageLayoutConfig | No | Back cover config |
| `insideLayout` | PageLayoutConfig | No | Interior pages config |
| `titlePageLayout` | PageLayoutConfig | No | Title page config |
| `printProductId` | string | No | Link to PrintProduct for trim size and default constraints |
| `pageConstraints` | PrintLayoutPageConstraints | No | Page count constraints (overrides product defaults) |
| `createdAt` | timestamp | No | Creation time |
| `updatedAt` | timestamp | No | Last update time |

**PageLayoutConfig** (embedded object for coverLayout, backCoverLayout, insideLayout, titlePageLayout):

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `textBoxEnabled` | boolean | No | Whether to show text box on this page type (default: true) |
| `imageBoxEnabled` | boolean | No | Whether to show image box on this page type (default: true) |
| `textBox` | TextLayoutBox | No | Text box configuration |
| `imageBox` | PageLayoutBox | No | Image box configuration |

**PageLayoutBox** (embedded object):

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `leaf` | 1 \| 2 | No | Which leaf in a spread (1=left/first, 2=right/second). Only used for insideLayout with leavesPerSpread=2 |
| `x` | number | No | X position in inches from left edge of leaf |
| `y` | number | No | Y position in inches from top edge of leaf |
| `width` | number | No | Width in inches |
| `height` | number | No | Height in inches |

**TextLayoutBox** (extends PageLayoutBox):

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `backgroundColor` | string | No | Hex color for background (e.g., '#F5F5DC') |
| `textColor` | string | No | Hex color for text |
| `borderRadius` | number | No | Corner radius in inches |

**PrintLayoutPageConstraints** (embedded object):

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `minPages` | number | No | Minimum content pages (excluding covers) |
| `maxPages` | number | No | Maximum content pages |
| `pageMultiple` | 1 \| 2 \| 4 | No | Pages must be divisible by this (1=any, 2=even, 4=multiple of 4) |

**Security**: Read/write by writers and admins.

---

### `imageStyles`

Art style configurations for image generation.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `title` | string | Yes | Style title |
| `description` | string | Yes | Style description |
| `ageRange` | string | Yes | Target age range |
| `ageFrom` | number | No | Minimum age |
| `ageTo` | number | No | Maximum age |
| `stylePrompt` | string | Yes | Image generation prompt |
| `sampleImageUrl` | string | No | Sample (selection) image URL. Every sample shows the same scene, `STYLE_SAMPLE_SCENE` in `image-style-sample-flow.ts` |
| `exampleImages` | array | No | Example images for AI style reference |
| `sceneExemplars` | object | No | Scene-contextual style reference images, keyed by tag (indoor-day, outdoor-day, indoor-night, outdoor-night) |
| `preferred` | boolean | No | If true, shown first in child-facing selection (sorted alphabetically within preferred/non-preferred groups) |
| `createdAt` | timestamp | Yes | Creation time |
| `updatedAt` | timestamp | Yes | Last update time |

**exampleImages array item structure:**
| Field | Type | Description |
|-------|------|-------------|
| `id` | string | UUID for deletion |
| `url` | string | Firebase Storage URL |
| `storagePath` | string | Storage path for deletion |
| `uploadedAt` | timestamp | Upload time |
| `source` | object \| absent | Where the image came from (absent on images uploaded before 2026-12-12; counts as `missing`) |

**exampleImages[].source structure** (written by the upload and `updateExampleImageSource` routes; status rules in `src/lib/image-provenance.ts`):
| Field | Type | Description |
|-------|------|-------------|
| `sourceUrl` | string \| null | Page the image was found on, or the image URL it was fetched from (http/https only) |
| `licence` | string | `unknown`, `public-domain`, `cc0`, `cc-by`, `cc-by-sa`, `cc-by-nc`, `licensed`, `own-work`, `all-rights-reserved` |
| `rightsHolder` | string \| null | Artist, museum or library that owns the rights |
| `attribution` | string \| null | Credit line the licence requires |
| `notes` | string \| null | Free text, e.g. a permission email reference |
| `recordedAt` | timestamp | When the source was last written |
| `recordedBy` | string | uid of the admin who wrote it |

**sceneExemplars map structure** (each key is a sceneTag: `indoor-day`, `outdoor-day`, `indoor-night`, `outdoor-night`):
| Field | Type | Description |
|-------|------|-------------|
| `imageUrl` | string | Firebase Storage URL of generated exemplar |
| `storagePath` | string | Storage path (`sceneExemplars/{styleId}/{tag}/image.{ext}`) |
| `generatedAt` | timestamp | Generation time |
| `status` | string | `generating` \| `ready` \| `error` |
| `errorMessage` | string | Error detail if status=error |

**systemConfig/sceneExemplars** (Firestore document, admin-editable overrides):
Stores per-tag overrides for `SceneExemplarDefinition`. Keys are scene tags. Each entry can override `label`, `description`, and/or `generationPrompt`. Missing keys use hardcoded defaults from `src/lib/scene-exemplar-config.ts`.

**Security**: Admin only for writes; authenticated users can read.

---

### `personalStyles`

A family's own picture Style, made from up to five pictures they upload (plan:
`docs/sprints/personal-styles/PLAN.md`). Kept out of `imageStyles`, which every signed-in user can
read. Document ids start with `ps_`; a Book's `styleId` with that prefix is read from here, and only
for the Book's own family (`src/server/catalog/personal-styles.ts`). Behind the `personal_styles`
flag; written by `/api/personal-styles/**` (`src/server/personal-styles/service.ts`), the
`personalStyle.check` and `personalStyle.make` jobs (`./jobs.ts`) and the admin review (`./review.ts`).

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `ownerUid` | string | Yes | The family (parent uid) that made it |
| `name` | string | Yes | The parent's name for it |
| `status` | string | Yes | `draft`, `checking`, `ready`, `held`, `rejected`, `suspended`, `deleted`. Only `ready` is usable for Books |
| `statusReason` | string \| null | No | Why it is held, rejected or suspended |
| `stylePrompt` | string \| null | No | Written by `personalStyle.make` from the passed pictures; never names an artist, studio or franchise. A `ready` Style without one is treated as not ready |
| `sampleImageUrl` | string \| null | No | `gs://` URL of the sample picture drawn in the Style (no download token) |
| `sampleStoragePath` | string \| null | No | Storage path of the sample, `users/{uid}/styles/{styleId}/sample-{jobId}-{attempt}.{ext}`; one kept at a time |
| `sampleCheck` | object \| null | No | The check of the sample, same shape as `images[].check` |
| `submission` | number | Yes | Counts submits (0 until the first). Each check or make job carries the number it was started for and writes nothing once it has moved on |
| `submittedAt` | timestamp | No | Last submit, for the admin queue's order |
| `holdStage` | string \| null | No | When `held`: `pictures` (uploads uncertain) or `sample` (the sample uncertain) |
| `readyAt` | timestamp | No | When it became `ready` |
| `reviews` | array | No | Admin decisions: `{ stage, decision: approve \| reject, images?: [{ imageId, decision }], reason, reviewedBy, reviewedAt }` |
| `ageFrom` / `ageTo` | number \| null | No | Ages the parent chose |
| `images` | array | Yes | Up to 5 reference pictures, see below |
| `createdAt` / `updatedAt` | timestamp | Yes | |
| `deletedAt` | timestamp | No | Set when it is deleted (by the family, an admin's removal or a family purge) |
| `suspendedFrom` | string \| null | No | The status it had when an admin suspended it; unsuspending restores `ready`, anything else becomes `draft` |
| `audit` | array | No | Append-only: `{ action: suspend \| unsuspend \| remove \| delete \| purge, by, role: admin \| parent, at, reason, reportId }`. Kept after the files are gone |

**images array item structure:**
| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Image id |
| `url` | string | `gs://{bucket}/users/{uid}/styles/{styleId}/{id}.{ext}`: no download token; only the server reads it |
| `storagePath` | string | Storage path for deletion |
| `uploadedAt` | timestamp | |
| `source` | object | Same shape as `imageStyles.exampleImages[].source`; `licence` is `own-work`, `licensed` or `public-domain`, from the parent's answer |
| `attestation` | object | `{ textVersion, origin, uid, acceptedAt }`: which upload statement the parent ticked (`docs/legal/personal-styles/DRAFT-TEXTS.md`), and their answer to "Where is this picture from?" (`made-it`, `permission`, `bought-licence`, `out-of-copyright`) |
| `check` | object \| null | `{ verdict: pass \| hold \| reject, reasons[], model, checkedAt, summary, reviewedBy?, reviewedAt? }` from `personalStyle.check`; `reasons` are plain words for the parent, `summary` the model's one line for the admin; `reviewedBy` is set when an admin decided a held picture. A picture passed once is not checked again |

A picture without both `source` and `attestation` is never sent to a model, and nor is one whose
check is `hold` or `reject`. When the family deletes the Style, its files are deleted and each image
keeps only `id`, `source`, `attestation` and `uploadedAt`, with `url` and `storagePath` null: the record
of what the parent said, kept as evidence. A family may have 3 Styles that are not deleted or rejected.

Suspending (admin, `src/server/personal-styles/moderation.ts`) sets `status: suspended`, a
parent-facing `statusReason`, and bumps `submission` so any running job stops; the files stay while
it is looked into. Removal by an admin and a family purge delete the files like the family's own
delete. Every one of these appends to `audit`.

**Storage**: `users/{uid}/styles/{styleId}/{imageId}.{ext}`, owner and admin read, no client write.

---

### MCP connections (`mcpGrants`, `mcpTokens`, `mcpAuthCodes`, `mcpConfirms`, `mcpUsage`)

The MCP server for writers and admins (`src/server/mcp/`, `/api/mcp`). No client access to any of
them, admins included: the admin page reads connections through `/api/admin/mcp/grants`. Secrets
(codes, tokens, confirm tokens) are never stored; their SHA-256 is the document id.

**`mcpGrants/{grantId}`**: one connection, made when a writer or admin allows an app on the consent page.

| Field | Type | Description |
|-------|------|-------------|
| `uid` / `email` | string / string \| null | The account the connection acts as |
| `clientId` | string | The app's Client ID Metadata Document URL (claude.ai or Claude Code) |
| `scopes` | string[] | `content` |
| `resource` | string | `<base>/api/mcp` |
| `active` | boolean | False once revoked |
| `createdAt` / `lastUsedAt` | timestamp | `lastUsedAt` is written at most every 5 minutes |
| `revokedAt` / `revokedBy` / `revokeReason` | timestamp / string / string | Set on revoke. `revokedBy`: `admin:<uid>`, `client` or `system` (refresh token reused, role removed) |

**`mcpTokens/{sha256(token)}`**: access tokens (1 hour) and refresh tokens (30 days).

| Field | Type | Description |
|-------|------|-------------|
| `grantId` / `uid` | string | The connection and account |
| `kind` | string | `access` or `refresh` |
| `createdAt` / `expireAt` | timestamp | TTL deletes the document after `expireAt` |
| `usedAt` | timestamp | Refresh tokens only: set when rotated; a second use revokes the grant |

**`mcpAuthCodes/{sha256(code)}`**: one-time authorization codes (5 minutes): `uid`, `clientId`,
`redirectUri`, `codeChallenge` (S256), `scopes`, `resource`, `createdAt`, `expireAt`. Deleted on first use.

**`mcpConfirms/{sha256(confirmToken)}`**: confirmations for gated tools (5 minutes): `uid`, `tool`,
`argsHash` (SHA-256 of the arguments in stable key order, without `confirmToken`), `createdAt`,
`expireAt`. Deleted on first use.

**`mcpUsage/{uid}`**: per-account limits: `minuteStart` / `minuteCalls` (60 calls a minute), `day`
(UTC `YYYY-MM-DD`) / `daySpendUsd` (estimated AI spend today, capped at $6 for writers and $25 for
admins), `aiRunning[] { id, startedAt }` (AI calls in progress, at most 2; entries older than
6 minutes are treated as dead).

### `storyTests`

Story tests played over MCP (`src/server/creation/eval/story-tests.ts`): a writer plays a test child
through a story type on the live adventure configuration, then a judge reads the story. Server only;
TTL deletes a test 30 days after it starts.

| Field | Type | Description |
|-------|------|-------------|
| `ownerUid` | string | Who started it; only they can answer or judge it |
| `storyTypeId` | string | The story type tested (an inline draft's own id, or `draft`) |
| `storyTypeVersion` | string \| null | The type's `updatedAt` when the test started; null for an inline draft |
| `storyTypeHash` | string \| null | Hash of what the tested document says (authored fields without status and music); a draft tested inline with the same hash counts as a test of the saved type. Absent on tests before 2026-12-15 |
| `draft` | boolean | Tested from an inline draft, not the saved type |
| `personaId` / `personaName` / `personaAge` | string \| null / string / number | The test child |
| `status` | string | `creating` or `done` |
| `steps` | number | Answers taken so far (guards against two answers at once) |
| `sessionJson` | string | The evaluation session as JSON |
| `judged` / `verdictJson` / `judgeModel` / `judgedAt` | boolean / string / string \| null / timestamp | The verdict once judged |
| `createdAt` / `updatedAt` / `expireAt` | timestamp | TTL on `expireAt` |

**`storyTests/{testId}/steps/{nnn}`**: `index`, `callsJson` (the model calls of that step, full
prompts, cut at 900,000 characters).

A story type can go live over MCP only when a judged, non-draft test exists at its current version.

### `adminActions`

Audit log of changes and AI spending made outside the admin pages, one document per call. Written by
the MCP server for every `write` or `confirm` tool call and every metered (AI-billed) call (`src/server/mcp/guard.ts`). Domain
histories (story type history, allowance grants) stay where they are; this log points at them.

| Field | Type | Description |
|-------|------|-------------|
| `via` | string | `mcp` |
| `uid` / `email` | string | Who |
| `tool` / `gate` | string | The tool and its gate (`read`, `write`, `confirm`; `read` only when metered) |
| `args` | string | The arguments as JSON, cut at 2,000 characters, without the confirm token |
| `outcome` / `errorCode` | string | `ok` or `error`, and the error code |
| `estimateUsd` | number | AI-billed tools: the estimate counted against the cap |
| `clientId` / `grantId` | string | The app and connection |
| `at` / `expireAt` | timestamp | TTL deletes the record 400 days after `at` |

**Security**: no client access at all, admins included.

### `contentReports`

Takedown reports from the public page `/report-content` (`POST /api/content-reports`,
`src/server/personal-styles/reports.ts`). Anyone may file one, signed in or not.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `status` | string | Yes | `open` or `closed` |
| `name` / `email` | string | Yes | The reporter, for the reply |
| `emailKey` | string | Yes | Hash of the lower-cased email: at most 5 reports per address in 24 hours are stored |
| `work` / `whereSeen` | string | Yes | The work they own; where they saw it on Storypic |
| `link` | string \| null | No | A link to their work |
| `statement` | boolean | Yes | The ticked good-faith statement (always true) |
| `textVersion` | string | Yes | The page text they saw (`ps-takedown-v1`) |
| `styleIds` | array | Yes | Styles an admin suspended, unsuspended or removed citing this report |
| `outcome` / `closedBy` / `closedAt` | string / string / timestamp | No | Set when an admin closes it |
| `createdAt` | timestamp | Yes | |

**Security**: no client access at all, admins included: the reporter's details are read only through
the admin routes.

**Security**: The owner and admins read; no client writes, admins included (all changes go through
the routes).

---

### `exemplars`

Actor reference sheets for consistent character depiction in storybook images. Each exemplar shows front/side/back views of a character in a specific art style.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `actorId` | string | Yes | Child or character document ID |
| `actorType` | 'child' \| 'character' | Yes | Type of actor |
| `imageStyleId` | string | Yes | Style this exemplar was generated for |
| `imageUrl` | string | No | Firebase Storage URL (set when ready) |
| `storagePath` | string | No | Storage path for cleanup |
| `status` | 'pending' \| 'generating' \| 'ready' \| 'error' | Yes | Generation status |
| `lastErrorMessage` | string | No | Error message if status is 'error' |
| `ownerParentUid` | string | Yes | Parent's Firebase UID (for cleanup queries) |
| `usedByStorybookIds` | string[] | No | Storybook IDs that reference this exemplar |
| `createdAt` | timestamp | Yes | Creation time |
| `updatedAt` | timestamp | Yes | Last update time |

**Usage**: Exemplars are generated before storybook images and provide consistent character appearance. They are keyed by actorId + imageStyleId combination.

**Cleanup**: Admin processes can query by `ownerParentUid` or `createdAt` to delete old exemplars.

**Security**: Created by system during storybook generation; readable by owner; admin full access.

---

### `stripeEvents`

`stripeEvents/{eventId}`: each Stripe webhook event, written in the same transaction as the change it made so an event is applied once (`src/server/stripe/webhook.ts`). Fields: `type`, `kind` (`order` \| `purchase` \| `subscription` \| `gift` \| null: which handler took it; null when none did), `targetId` (the `printOrders` or `purchases` id, or null), `outcome` (what the event did: `paid`, `refunded`, `unpaid`, `partial_refund`, `refund_after_cancel`, `granted`, `synced`, `ended`, `ignored`, `ignored_…`), `createdAt`, `updatedAt`. Server only (no client access).

### `purchases`

`purchases/{purchaseId}` (`pu_…`, purchasing phase 2): a family buying a top-up through Stripe Checkout. Written only by `src/server/purchases/service.ts`: made `pending` when Checkout starts, marked `paid` by the webhook (which adds the lots, `source: 'purchase'`, `sourceRef` = this id, id `purchase:{id}:{component}`, no expiry), or `refunded` after a full refund (the lots are ended; units already spent stay spent).

| Field | Type | Description |
|-------|------|-------------|
| `ownerUid` | string | The family |
| `productId` / `priceId` | string | What was bought |
| `productName` | string | The product's name when Checkout started |
| `grants` | `{ component, quantity, reset }[]` | The product's grants when Checkout started (per unit) |
| `quantity` | number | How many (1–10); the lots get `grants × quantity` |
| `unitAmountMinor` / `currency` | number / string | The price when Checkout started |
| `status` | `'pending'` \| `'paid'` \| `'refunded'` | |
| `mode` | `'test'` \| `'live'` | The Stripe mode Checkout ran in |
| `checkoutSessionId` / `paymentIntentId` | string \| null | Stripe ids (the payment intent links a refund back) |
| `amountPaidMinor` | number \| null | What Stripe charged, after any promotion code |
| `paidAt` / `refundedAt` | ISO string \| null | |
| `createdAt` / `updatedAt` | timestamp | |

**Security**: server only; the family reads its own through `GET /api/purchases`.

### `subscriptions`

`subscriptions/{stripeSubscriptionId}` (purchasing phase 3): a family's plan. A copy of the Stripe Subscription, written only by the webhook (`src/server/plans/service.ts`) from Stripe's own state, so the Customer Portal and Stripe's payment retries are reflected here. While the plan is live (`active`, `past_due`) the family's ledger holds its lots (a `trialing` plan, chosen during a gift plan and waiting for it to end, has none yet): for each `per_period` grant a lot per billing month (`plan:{id}:{periodStart seconds}:{component}`, valid for that month), and for each other grant one lot for the life of the plan (`plan:{id}:once:{component}`, no expiry). When the subscription ends (`canceled`, `unpaid`, `incomplete_expired`) its live lots are ended.

| Field | Type | Description |
|-------|------|-------------|
| `ownerUid` | string | The family (from the subscription's `metadata.ownerUid`) |
| `productId` / `priceId` / `productName` | string | The plan (our price id from the Stripe Price's lookup key `sp_{priceId}`) |
| `status` | string | Stripe's status |
| `cancelAtPeriodEnd` | boolean | Cancelled on the portal, ends at `currentPeriodEnd` |
| `currentPeriodStart` / `currentPeriodEnd` | ISO string | The billing month |
| `mode` | `'test'` \| `'live'` | |
| `addOns` | array | Monthly add-ons on the same subscription (e.g. Extra child): `{ productId, priceId, productName, quantity }`. Their lots are `plan:{id}:addon:{productId}:…`, per quantity |
| `pendingChange` | object \| null | A cheaper plan waiting for the renewal (D6), read from the Stripe subscription schedule's next phase: `{ priceId, productName, at }` |
| `endedAt` | ISO string \| null | When the plan ended and its lots were ended |
| `createdAt` / `updatedAt` | timestamp | |

**Security**: server only; the family reads its plan through `GET /api/plans`.

### `gifts`

`gifts/{giftId}` (`gf_…`, purchasing phase 4): a gift bought through a guest Stripe Checkout. Written only by `src/server/gifts/service.ts`: made `pending` when Checkout starts, `paid` by the webhook (which makes its code), `redeemed` by `src/server/gifts/redeem.ts` when a family uses the code, `void` after a full refund, a dispute or an admin void, used or not (`src/server/gifts/undo.ts`).

| Field | Type | Description |
|-------|------|-------------|
| `productId` / `priceId` / `productName` | string | What was bought |
| `kind` | `'plan_months'` \| `'bundle'` | |
| `giftOf` / `planName` / `months` | string \| null / string \| null / number \| null | Plan months only: the plan it copies, its name and how many months |
| `grants` | `{ component, quantity, reset }[]` | A bundle's grants, or the plan's grants at sale (shown to the buyer) |
| `unitAmountMinor` / `currency` / `mode` | number / string / string | Price at sale; Stripe mode (`test` \| `live`) |
| `status` | `'pending'` \| `'paid'` \| `'redeemed'` \| `'void'` | |
| `code` | string \| null | `STORY-XXXX-XXXX`, set when paid |
| `buyerUid` / `buyerEmail` | string \| null | The buyer's account if signed in; their email from Stripe |
| `checkoutSessionId` / `paymentIntentId` / `amountPaidMinor` | string \| null / string \| null / number \| null | From Stripe; the session id is what lets the thank-you page show the code |
| `createdAt` / `paidAt` / `expiresAt` / `voidedAt` | ISO string \| null | `expiresAt` = 24 months after payment (an unredeemed code stops working) |
| `redeemedBy` / `redeemedAt` | string \| null | The family (uid) that used the code, and when |
| `redeemedAs` | `'lots'` \| `'credit'` \| null | Lots on that family's ledger, or a credit on their Stripe balance (plan months for a family already paying, G3) |
| `planStartsAt` / `planEndsAt` | ISO string \| null | Plan months given as lots: the span they cover (after any gift plan already running) |
| `creditId` | string \| null | The Stripe customer balance transaction of a credit |
| `voidReason` | `'refund'` \| `'dispute'` \| `'admin'` \| null | Why it was voided (a used gift's lots were ended, or its credit taken back) |
| `creditTakeBack` | `'done'` \| `'failed'` \| null | A voided credit gift: whether the credit was taken back off the family's Stripe balance |
| `audit` | `{ at, byEmail, action: 'void' \| 'reissue', reason }[]` | Admin voids and new codes |

**Security**: server only (no client access).

### `giftCodes`

`giftCodes/{code}` → `{ giftId }`: one per code, written with the code in the webhook's transaction, so a code is unique and found without a query. A reissued gift's old code document is deleted. Server only.

### `giftRedeemTries`

`giftRedeemTries/{uid}` → `{ tries: ISO string[] }`: when this account's refused gift codes were tried, kept for the last hour; a tenth within the hour stops further tries until one is an hour old. Server only.

### `billingAccounts`

`billingAccounts/{ownerUid}`: the family's Stripe Customer per mode, `stripe.{test|live}.customerId`, made on the first Checkout (print order or top-up) by `src/server/stripe/customers.ts`, so every payment of a family is under one Stripe customer. Fields: `ownerUid`, `stripe`, `updatedAt`. Server only.

### `systemConfig`

#### `systemConfig/orders`

Print orders (slice 5.5b): `requireAdminApproval` (boolean, default true: paid orders wait for an admin before going to Mixam), `notifyEmails` (string[]: emailed when an order waits for approval).

System-wide configuration documents.

#### `systemConfig/diagnostics`
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `showDiagnosticsPanel` | boolean | Yes | Show diagnostic cards |
| `enableClientLogging` | boolean | Yes | Enable browser console logs |
| `enableServerLogging` | boolean | Yes | Enable server-side logs |
| `enableAIFlowLogging` | boolean | Yes | Enable AI flow logging |
| `showApiDocumentation` | boolean | Yes | Expose API docs at /api-documentation |
| `enableMixamWebhookLogging` | boolean | Yes | Enable Mixam webhook debug logging |
| `showReportIssueButton` | boolean | Yes | Show "Report Issue" button in header for all users |
| `enableAnalytics` | boolean | Yes | Master kill-switch for PostHog product analytics, session replay & error tracking. Default: false (off until DPA/consent — children's data) |
| `updatedAt` | timestamp | No | Last update time |
| `updatedBy` | string | No | Email of last updater |

#### `systemConfig/prompts`
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `globalPrefix` | string | Yes | Global prompt prefix |
| `enabled` | boolean | Yes | Enable global prefix |
| `updatedAt` | timestamp | No | Last update time |
| `updatedBy` | string | No | Email of last updater |

#### `systemConfig/compile-prompt`
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `compilePrompt` | string | Yes | Compile prompt text |
| `enabled` | boolean | Yes | Enable compile prompt |
| `updatedAt` | timestamp | No | Last update time |
| `updatedBy` | string | No | Email of last updater |

#### `systemConfig/paginationPrompt`
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `paginationPrompt` | string | Yes | Default pagination prompt for dividing stories into pages |
| `enabled` | boolean | Yes | When true, use custom prompt; when false, use hardcoded default |
| `updatedAt` | timestamp | No | Last update time |
| `updatedBy` | string | No | Email of last updater |

#### `systemConfig/imagePrompt`
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `imagePrompt` | string | Yes | Global prompt prepended to all image generation requests |
| `enabled` | boolean | Yes | When true, use custom prompt; when false, no global prefix |
| `updatedAt` | timestamp | No | Last update time |
| `updatedBy` | string | No | Email of last updater |

#### `systemConfig/email`
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `senderEmail` | string | Yes | From email address (must be valid in M365 tenant) |
| `senderName` | string | No | Display name for sender |
| `footerText` | string | Yes | Footer text for all emails |
| `brandColor` | string | No | Hex color for buttons/accents (e.g., '#2563eb') |
| `templates` | object | Yes | Per-template configuration (see EmailTemplate) |
| `updatedAt` | timestamp | No | Last update time |
| `updatedBy` | string | No | Email of last updater |

**EmailTemplate structure** (one per template type):
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `enabled` | boolean | Yes | Whether this email type is active |
| `subject` | string | Yes | Subject line (supports {{orderId}}, {{status}} placeholders) |
| `heading` | string | Yes | Main heading in email body |
| `bodyText` | string | Yes | Intro paragraph text |
| `buttonText` | string | Yes | Call-to-action button text |
| `buttonUrl` | string | No | Custom button URL (defaults to admin order page) |

Template types: `orderSubmitted`, `orderStatusChanged`, `orderApproved`, `orderRejected`, `orderCancelled`, `testEmail`, `maintenanceError`

**maintenanceError placeholders**: `{{flowName}}`, `{{errorType}}`, `{{errorMessage}}`, `{{errorMessageSnippet}}`

- `{{errorMessage}}` - The full error message
- `{{errorMessageSnippet}}` - First 5 words of the error message followed by ellipsis (e.g., "Failed to generate image for...")

**Security**: Admin only.

#### `systemConfig/voice`
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `voiceRecordingText` | string | Yes | Script text displayed to parents when recording a family voice clone |
| `updatedAt` | timestamp | No | Last update time |
| `updatedBy` | string | No | Email of last updater |

**Security**: Read by authenticated users; write by admin only.

#### `config/aiPricing`

The AI price table (purchasing phase 1a): what each model costs, in US dollars, used by
`/admin/ai-costs` to price `aiFlowLogs` when the report is read. Written by `PUT /api/admin/ai-costs/pricing`.

| Field | Type | Description |
|-------|------|-------------|
| `models` | `Record<modelId, { inputPerMTokUsd?, outputPerMTokUsd?, perImageUsd?, perThousandCharsUsd?, perClipUsd? }>` | Price per model id as the harness logs it (e.g. `googleai/gemini-3.8-flash`); a missing price means unpriced |
| `usdToGbp` | number \| null | Pounds per dollar for display |
| `updatedBy`, `updatedAt` | string, timestamp | Last admin save |

**Security**: server only (no client rule for `config/*`). Missing document: the code defaults in `src/server/ai/pricing.ts`.

#### `config/aiCredits`

AI credit prices and the per-family safety cap (purchasing 1c-3; `src/lib/ai-credits.ts`,
`src/server/entitlements/ai-meter.ts`). Written by `PUT /api/admin/ai-credits` (Admin → AI costs).

| Field | Type | Description |
|-------|------|-------------|
| `prices` | `{ photo_change, likeness_refresh, avatar_redraw, dance, character_create, read_aloud, voice_clone }` (whole credits) | What each action costs a family in `ai_credit`; `read_aloud` is per 1,000 characters; 0 is free |
| `safetyCap` | `{ perHour, perDay }` | Most AI actions one family may start per UTC hour and per UTC day |
| `updatedBy`, `updatedAt` | string, timestamp | Last admin save |

**Security**: server only. Missing document: the code defaults (`DEFAULT_AI_CREDITS`).

#### `systemConfig/aiModels`
Centralized configuration for AI model selections across the application.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `imageGenerationModel` | string | Yes | Model for image generation (e.g., 'googleai/gemini-3.1-flash-image') |
| `primaryTextModel` | string | Yes | Primary text model for complex tasks (e.g., 'googleai/gemini-3.8-flash') |
| `lightweightTextModel` | string | Yes | Lightweight text model for simple tasks (e.g., 'googleai/gemini-3.8-flash') |
| `legacyTextModel` | string | Yes | Legacy model for specific use cases (e.g., 'googleai/gemini-3.8-flash') |
| `availabilityCheck` | object | No | Last model availability check result |
| `availabilityCheck.lastCheckedAt` | timestamp | No | When availability was last checked |
| `availabilityCheck.status` | 'ok' \| 'warning' \| 'error' | No | Overall availability status |
| `availabilityCheck.issues` | array | No | List of issues found during check |
| `updatedAt` | timestamp | No | Last update time |
| `updatedBy` | string | No | Email of last updater |

**Defaults** (if document doesn't exist):
- `imageGenerationModel`: 'googleai/gemini-3.1-flash-image'
- `primaryTextModel`: 'googleai/gemini-3.8-flash'
- `lightweightTextModel`: 'googleai/gemini-3.8-flash'
- `legacyTextModel`: 'googleai/gemini-3.8-flash'

**Security**: Admin only.

#### `systemConfig/circuitBreakers`
Cross-instance circuit-breaker state for AI providers (written ONLY by the Admin SDK from
`src/lib/ai-circuit-breaker.server.ts`; each serverless instance caches reads for ~5s).
A provider's circuit opens after a threshold of consecutive transient/rate-limit failures
(any instance) and all instances then fast-fail to graceful degradation instead of retrying.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `providers` | map | Yes | Keyed by provider id (`gemini-text`, `gemini-image`, `elevenlabs-tts`) |
| `providers.{key}.state` | 'closed' \| 'open' \| 'half_open' | Yes | Circuit state |
| `providers.{key}.consecutiveFailures` | number | Yes | Shared failure counter across instances |
| `providers.{key}.openedAtMs` | number | Yes | Epoch ms when the circuit last opened (0 = never) |
| `providers.{key}.updatedAtMs` | number | Yes | Epoch ms of last update (diagnostics) |

**Security**: Admin only (server writes via Admin SDK bypass rules).

#### `systemConfig/featureFlags`
Optional fallback layer for feature flags (Sprint W3-B). Read server-side only
(`src/lib/feature-flags.server.ts`, ~30s per-instance cache). Sits BELOW Firebase Remote
Config in precedence (env override → Remote Config → this doc → in-code default in
`src/lib/feature-flags.ts`); useful before Remote Config is configured, or as a console-editable
kill switch. The document may be absent — in-code defaults then apply.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `{flagKey}` | boolean | No | One field per flag key from `FLAG_DEFAULTS` (e.g. `health_verbose`). Non-boolean values are ignored |

**Security**: Admin only (read server-side via Admin SDK).

#### `systemConfig/addresses`
System addresses for Mixam billing configuration.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `addresses` | SavedAddress[] | Yes | Array of system addresses |
| `mixamBillToAddressId` | string | No | ID of address to use for Mixam billing |
| `updatedAt` | timestamp | No | Last update time |
| `updatedBy` | string | No | Email of last updater |

**Usage**: When submitting orders to Mixam, the selected `mixamBillToAddressId` address is used for `billingAddress` and `invoiceAddress` fields. The parent's shipping address is used for delivery.

**Security**: Admin only.

#### `systemConfig/mixam`
Mixam API configuration settings.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `paymentMethod` | 'TEST_ORDER' \| 'ACCOUNT' \| 'CARD_ON_FILE' | Yes | Payment method for Mixam orders |
| `updatedAt` | timestamp | No | Last update time |
| `updatedBy` | string | No | UID of last updater |

**Payment Method Values**:
- `TEST_ORDER`: For testing only - orders will not be processed/fulfilled by Mixam
- `ACCOUNT`: Bill to Mixam account (production mode)
- `CARD_ON_FILE`: Use card on file with Mixam

**Default**: `ACCOUNT` (production mode)

**Security**: Admin only.

#### `systemConfig/opsHealth`
Operational health-check configuration and run state (Sprint W3-A). Written by
`POST /api/admin/ops/health-check`; thresholds are admin-editable. Defaults live in
`src/lib/ops/health-checks.ts` (`DEFAULT_OPS_HEALTH_THRESHOLDS`).

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `thresholds.artPendingHours` | number | No | Art generation stuck if running/rate-limited > N hours (default 4) |
| `thresholds.ordersUnreviewedHours` | number | No | Orders awaiting approval older than N hours are un-reviewed (default 24) |
| `thresholds.errorRateWindowMinutes` | number | No | Window for the generation error-rate check (default 60) |
| `thresholds.errorRateThreshold` | number | No | Error rate (0..1) above which the spike check breaches (default 0.3) |
| `thresholds.errorRateMinSamples` | number | No | Minimum flow runs in the window before the rate is meaningful (default 5) |
| `lastAlertedAt.ai_provider_billing`, `…_key`, `…_outage` | number (ms) | No | When the AI provider alert (`src/server/ai/provider-alert.ts`) last emailed for that kind; claimed in a transaction, one alert per hour |
| `thresholds.alertCooldownHours` | number | No | Hours before re-alerting on a still-breached check (default 6) |
| `lastAlertedAt` | map<checkId, number> | No | Per-check ms-epoch of the last maintenance alert (dedup: a persistent breach alerts once per cooldown) |
| `lastRunAt` | timestamp | No | When the checks last ran |
| `lastRunBy` | string | No | Admin UID or `internal` (cron/system-test via X-Internal-Secret) |
| `lastResults` | array | No | Last run's results `[{ id, breached, summary, details? }]` (shown on /admin/ops) |
| `updatedAt` | timestamp | No | Last update time |

**Check ids**: `art_pending`, `orders_unreviewed`, `error_rate_spike`.

**Security**: Admin only (systemConfig rules).
#### `systemConfig/orderTransparency`
Parent-facing turnaround estimate shown on order surfaces (Sprint W3-C). Read via
`getOrderTransparencyConfig` (60s cache, code defaults when the doc is missing); the API
formats it with honest "estimate" labelling (`formatEstimatedTurnaround`).

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `turnaroundMinBusinessDays` | number | Yes | Lower bound of order→delivery estimate (default 10) |
| `turnaroundMaxBusinessDays` | number | Yes | Upper bound of order→delivery estimate (default 15) |
| `updatedAt` | timestamp | No | Last update time |
| `updatedBy` | string | No | Email/UID of last updater |

**Security**: Authenticated read; Admin write (standard systemConfig rules).

---

### `asks`

`asks/{ownerUid}_{childId}_{kind}`: a child's "Ask a grown-up" for more stories or books, one per child and
kind, written only by the server (`src/server/asks/asks.ts`). The parent home shows an open ask while that
child is still out of what they asked for; a top-up answers it without a write.

| Field | Type | Description |
|-------|------|-------------|
| `ownerUid`, `childId` | string | The family and the child who asked |
| `kind` | `stories` \| `books` | What they asked for |
| `status` | `open` \| `declined` | `declined`: the parent said "Not now"; asking again within a day keeps it, after that it opens again |
| `askedAt` | timestamp | When it was last opened |
| `answeredAt`, `answeredBy` | timestamp \| null, string \| null | "Not now": when and by whom |

**Security**: no client access (rules deny all; server only).

### `aiUsage`

`aiUsage/{uid}`: one family's AI meter state (purchasing 1c-3), written only by the server
(`src/server/entitlements/ai-meter.ts`) while the `purchasing` flag is on for the family.

| Field | Type | Description |
|-------|------|-------------|
| `ownerUid` | string | The family |
| `hour`, `hourCount` | string (`2026-12-15T14`), number | AI actions started in this UTC hour (safety cap) |
| `day`, `dayCount` | string (`2026-12-15`), number | AI actions started this UTC day |
| `readAloudChars` | number | Read-aloud characters not yet charged (under 1,000) |
| `capAlertedFor` | string \| null | The hour or day the maintenance users were last told this family hit the cap |
| `updatedAt` | timestamp | Last write |

**Security**: no client access (rules deny all; server only).

### `aiFlowLogs`

AI generation audit logs.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `flowName` | string | Yes | AI flow name |
| `status` | 'success' \| 'error' | Yes | Execution status |
| `sessionId` | string | No | Session ID |
| `parentId` | string | No | Parent UID |
| `prompt` | string | Yes | Input prompt (harness calls: `[system] …` then the prompt text) |
| `messages` | `{ role, content }[]` | No | The conversation sent with the prompt (multi-turn flows such as freeplay and guided), as text; media as `[media]`; each message capped at 20,000 characters |
| `generationConfig` | object | No | Settings the flow chose, e.g. `{ temperature, maxOutputTokens }` |
| `response` | object | No | Response text (first 500 characters), finishReason, model |
| `usage` | object | No | Token usage |
| `latencyMs` | number | No | Execution time |
| `errorMessage` | string | No | Error message if failed |
| `purpose` | string | No | AI harness purpose (`creation.text`, `book.pageArt`, …); calls through `src/server/ai` |
| `storyId` | string | No | Story the call worked for |
| `manuscriptId` | string | No | Manuscript the call worked for |
| `bookId` | string | No | Book the call worked for |
| `jobId` | string | No | Job the call ran in |
| `jobKind` | string | No | That job's kind |
| `kind` | 'text' \| 'image' \| 'tts' \| 'video' | No | What a harness call made (since phase 1a of purchasing) |
| `units` | `{ images?, characters?, clips? }` | No | Billable units the token usage does not show: 1 image or clip when the call succeeded, characters read for speech. Priced by `/admin/ai-costs` |
| `createdAt` | timestamp | Yes | Creation time |
| `expireAt` | timestamp | Yes (since #117) | When Firestore TTL deletes the log: `createdAt` + `LEGAL.aiLogRetentionDays` (90, `src/lib/legal.ts`), as the privacy notice says. TTL policy on this field set once per project (docs/DEPLOYMENT.md) |

Calls through the AI harness (`src/server/ai`) are always logged and tagged with the
Story / Manuscript / Book / job they worked for (`src/server/ai/trace-context.ts`);
`GET /api/admin/trace` finds them by those ids. Legacy flows log only while
`systemConfig/diagnostics.enableAIFlowLogging` is on.

**Security**: Admin read/write only.

---

### `authEmailThrottle`

One document per email address (id: SHA-256 of the lower-cased address), written by
`POST /api/auth/password-reset` to send at most one reset email per address per minute.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `lastSentMs` | number | Yes | When the last email was claimed (epoch ms) |
| `kind` | `'passwordReset'` | Yes | Which email |

**Security**: server only (no client rule; the catch-all denies it).

---

### `aiRunTraces`

Detailed AI call traces per session.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `sessionId` | string | Yes | Session ID |
| `parentUid` | string | Yes | Parent UID |
| `childId` | string | No | Child ID |
| `storyTypeId` | string | No | Story type ID |
| `storyTypeName` | string | No | Story type name |
| `startedAt` | timestamp | Yes | Trace start time |
| `lastUpdatedAt` | timestamp | Yes | Last update time |
| `status` | 'in_progress' \| 'completed' \| 'error' | Yes | Trace status |
| `calls` | AICallTrace[] | Yes | Individual call traces |
| `summary` | object | Yes | Aggregated statistics |

**Security**: Admin only.

---

### `helpWizards`

In-app help wizard configurations.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `title` | string | Yes | Wizard title |
| `pages` | HelpWizardPage[] | Yes | Wizard pages |
| `status` | 'draft' \| 'live' | Yes | Wizard status |
| `role` | 'parent' \| 'writer' \| 'admin' | Yes | Target audience (parents see parent, writers see parent+writer, admins see all) |
| `order` | number | Yes | Display order |
| `createdAt` | timestamp | Yes | Creation time |
| `updatedAt` | timestamp | Yes | Last update time |

**Security**: Read/write by writers and admins; help-* docs readable by authenticated users.

---

### `waitingAnimations`

`waitingAnimations/{id}`: ready-made animations a child sees while the storyteller writes the next question (`src/server/waiting-animations`, edited at `/admin/waiting-animations`). Parents pick one per child (`children.waitingAnimationId`); a child on a paid plan can also have their own dance. Server only (rules deny all); read through `GET /api/children/{id}/waiting-animations`.

| Field | Type | Description |
|-------|------|-------------|
| `name` | string | Shown to parents |
| `status` | `'ready'` \| `'generating'` \| `'failed'` | Uploads are `ready`. A generated one is `generating` until its video is stored. Only `ready` ones with a `url` are offered to parents |
| `url` / `storagePath` / `contentType` | string \| null | The file in Storage: an upload at `waitingAnimations/{id}.{ext}` (MP4, WebM, GIF, WebP or PNG, at most 10 MB), a generated video at `waitingAnimations/{id}/video-{jobId}-{attempt}.mp4`. Null while generating |
| `prompt` | string | Generated only: the admin's description of the character |
| `stillUrl` / `stillPath` | string | Generated only: the drawn character the video starts from (`waitingAnimations/{id}/still-…`) |
| `error` | string \| null | Why a generated one failed |
| `isDefault` | boolean | The one that plays when nothing else is picked (exactly one; the first added) |
| `active` | boolean | Offered to parents (the default is always on) |
| `order` | number | Order in the picker |
| `source` | `'upload'` \| `'generated'` | Uploaded, or generated in Admin (`waitingAnimation.make` / `.check` jobs) |
| `createdBy` / `createdAt` / `updatedAt` | | |

### `answerAnimations`

CSS animations and sound effects for Q&A answer cards. Used during story creation to animate non-selected answers off screen and celebrate the selected answer. The play view reads the active ones through `GET /api/answer-animations`.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID (e.g., 'exit-slide-left', 'selection-celebrate') |
| `name` | string | Yes | Display name (e.g., 'Slide Left') |
| `type` | 'exit' \| 'selection' | Yes | Animation purpose ('exit' for non-selected, 'selection' for chosen) |
| `cssKeyframes` | string | Yes | CSS @keyframes definition |
| `cssAnimationName` | string | Yes | Name of the animation in @keyframes |
| `durationMs` | number | Yes | Animation duration in milliseconds (default: 500) |
| `easing` | string | Yes | CSS easing function (default: 'ease-out') |
| `isActive` | boolean | Yes | Whether this animation is available for use |
| `order` | number | Yes | Display order in admin |
| `soundEffect.prompt` | string | No | ElevenLabs SFX prompt |
| `soundEffect.durationSeconds` | number | No | Sound duration (0.5-30 seconds) |
| `soundEffect.promptInfluence` | number | No | ElevenLabs prompt influence (0-1) |
| `soundEffect.audioUrl` | string | No | Firebase Storage URL for generated audio |
| `soundEffect.storagePath` | string | No | Storage path for cleanup |
| `soundEffect.generation.status` | 'idle' \| 'generating' \| 'ready' \| 'error' | No | Generation status |
| `soundEffect.generation.lastRunAt` | timestamp | No | Last generation attempt |
| `soundEffect.generation.lastCompletedAt` | timestamp | No | Last successful generation |
| `soundEffect.generation.lastErrorMessage` | string | No | Error message if failed |
| `createdAt` | timestamp | Yes | Creation time |
| `updatedAt` | timestamp | Yes | Last update time |

**Animation Types**:
- **exit**: For non-selected answer cards - randomly chosen to animate cards off screen
- **selection**: For the chosen answer - celebrates then exits to the right

**Security**: Read by authenticated users; write by writers and admins.

---

### `feedback`

Parent satisfaction signals (Sprint W3-C): post-moment ratings, NPS and consented
testimonials. One document per parent+trigger+subject — a dismissal is stored too, which is
what suppresses the prompt from ever being shown again (cross-device). Created server-side by
`POST /api/feedback`; testimonials attached by `POST /api/feedback/testimonial`.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `parentUid` | string | Yes | Owning parent |
| `trigger` | 'book_first_view' \| 'order_placed' | Yes | The moment the prompt was offered |
| `subjectId` | string | Yes | Storybook id (book_first_view) or print order id (order_placed) |
| `action` | 'submitted' \| 'dismissed' | Yes | Dismissals carry no rating |
| `rating` | number \| null | No | 1–5 stars (when submitted) |
| `nps` | number \| null | No | NPS 0–10 (optional) |
| `comment` | string \| null | No | Free-text comment (≤2000 chars; never sent to analytics) |
| `testimonial` | FeedbackTestimonial \| null | No | Consented marketing quote, see below |
| `pagePath` | string \| null | No | Page the prompt was shown on |
| `source` | 'web' | Yes | Capture surface |
| `createdAt` | timestamp | Yes | Creation time |
| `updatedAt` | timestamp | Yes | Last update (testimonial attachment) |

**`FeedbackTestimonial`** (embedded):

| Field | Type | Description |
|-------|------|-------------|
| `consent` | boolean | Explicit checkbox consent for marketing use — always `true` when stored |
| `quote` | string | Parent's quote (≤1000 chars) |
| `photoUrl` | string \| null | Tokenised download URL of optional photo (`users/{uid}/feedback/{feedbackId}/…`) |
| `photoPath` | string \| null | Storage object path |
| `consentedAt` | string \| null | ISO timestamp consent was recorded |

**Security**: Owner read; owner append-only create (defence in depth — writes normally go via
the API/Admin SDK); update/delete admin only (ratings and consent flags are immutable to clients).

---

### `tickets`

Tracked support tickets (Sprint W3-C). Created server-side by `POST /api/report-issue`
(alongside the maintenance email); parents follow status via `GET /api/tickets`
(Support Tickets section on `/parent/orders`). Status transitions are admin-side.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | Yes | Document ID |
| `parentUid` | string | Yes | Reporting parent |
| `contactEmail` | string \| null | No | Reporter's email at creation time |
| `message` | string | Yes | Issue description (≤5000 chars) |
| `pagePath` | string | Yes | Page the issue was reported from |
| `status` | 'open' \| 'in_progress' \| 'resolved' | Yes | Ticket lifecycle (starts 'open') |
| `statusHistory` | array | Yes | `{ status, timestamp (ISO), note?, source: 'parent'\|'admin'\|'system' }` |
| `resolutionNote` | string \| null | No | Admin note shown to the parent when resolved |
| `diagnostics` | map \| null | No | Sanitised client diagnostics (scalar values, capped) |
| `createdAt` | timestamp | Yes | Creation time |
| `updatedAt` | timestamp | Yes | Last update time |

**Security**: Owner read; create/update/delete admin only (creation happens via the
report-issue API using the Admin SDK).

---

## Common Types

### `PrintOrderAddress`
```typescript
{
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}
```

### `SavedAddress`
Extends `PrintOrderAddress` with metadata for address book management.
```typescript
{
  id: string;
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  label?: string;        // "Home", "Work", "Grandma's"
  isDefault?: boolean;
  createdAt: timestamp;
  updatedAt: timestamp;
}
```

### `Pronouns`
```typescript
'he/him' | 'she/her' | 'they/them'
```

### `ChatMessage` (retired with `storySessions`; kept in `src/lib/types.ts` for old type references)
```typescript
{
  id: string;
  sender: 'child' | 'assistant' | 'system';
  text: string;        // Raw AI output — $$id$$ placeholders intact; used by compile/TTS/AI history
  displayText?: string; // Resolved display text — populated server-side at write time; used by all UI
  createdAt: any;
  kind?: string;       // Message type
  options?: Choice[];  // Beat choices — each has text (raw) and displayText (resolved)
  selectedOptionId?: string;
  // World state snapshot for this beat — authoritative actor list for image generation
  scene?: {
    presentActors: string[];  // $$id$$ values of ALL characters present (explicit, collapsed, implied)
    location?: string;        // Where the scene takes place
  };
}
```

### `Choice`
```typescript
{
  id: string;
  text: string;         // Raw AI output — $$id$$ placeholders intact
  displayText?: string; // Resolved display text — populated server-side at write time
  value?: string;
  introducesCharacter?: boolean;
  newCharacterName?: string;
  newCharacterLabel?: string;
  newCharacterKind?: 'toy' | 'pet' | 'friend' | 'family';
  newCharacterType?: 'Family' | 'Friend' | 'Pet' | 'Toy' | 'Other';
  existingCharacterId?: string;
  avatarUrl?: string;
}
```

### `HelpWizardPage`
```typescript
{
  title: string;
  description: string;
  route: string;
  highlightSelector?: string;   // CSS selector for element to highlight
  wizardTargetId?: string;      // data-wiz-target attribute value (preferred)
  position?: HelpWizardPosition; // Card position on screen
  action?: 'click';             // Action to perform when advancing (clicks the highlighted element)
}
```

### `HelpWizardPosition`
```typescript
'top-left' | 'top-center' | 'top-right' |
'center-left' | 'center-center' | 'center-right' |
'bottom-left' | 'bottom-center' | 'bottom-right'
```

### `FriendsPhase`
```typescript
'character_selection' | 'scenario_selection' | 'synopsis_selection' | 'story_generation' | 'complete'
```

### `FriendsCharacterOption`
```typescript
{
  id: string;
  displayName: string;
  type: 'child' | 'sibling' | 'Family' | 'Friend' | 'Pet' | 'Toy' | 'Other';
  avatarUrl?: string;
  isSelected: boolean;
}
```

### `FriendsScenario`
```typescript
{
  id: string;
  title: string;
  description: string;
}
```

### `FriendsSynopsis`
```typescript
{
  id: string;
  title: string;
  summary: string;
}
```

---

## Security Rules Summary

| Collection | Read | Write | Notes |
|------------|------|-------|-------|
| `users` | Owner, Admin | Owner, Admin | Owner cannot write `roles`, the flat role fields (`isAdmin`, `isWriter`, `canShowWizardTargets`), or PIN fields (`pinHash`, `pinSalt`, `pinUpdatedAt`, `pinFailedAttempts`, `pinLockedUntil`), on create or update. Roles are custom claims only (set by `PUT /api/admin/users/{uid}/roles` or `scripts/set-admin.mjs`); no doc field holds one |
| `children` | Owner (`ownerUid`), Admin | Admin (server) only | Soft-delete hidden from non-admins; written by the `/api/children/**` routes and likeness jobs; `help-*` docs readable by any signed-in user |
| `characters` | Owner (`ownerUid`), Admin | Admin (server) only | Soft-delete hidden from non-admins; written by the `/api/characters/**` routes and likeness jobs; `help-*` docs readable by any signed-in user |
| `stories` | Owner (`ownerUid`), Admin | Admin (server) only | `turns`: owner reads (lists filter on `ownerUid`), server writes. No other subcollection is readable or writable by a client; `storySessions` and `children/*/sessions` have no rules (deny) |
| `printOrders` | Owner (`ownerUid` on v2; legacy `parentUid`/`ownerUserId`), Admin | Admin | Created and updated by server routes (Admin SDK) only |
| `stripeEvents` | None | None | Server only (Stripe webhook idempotency) |
| `purchases` | None | None | Server only; read through `/api/purchases` |
| `billingAccounts` | None | None | Server only (Stripe Customer ids) |
| `subscriptions` | None | None | Server only; read through `/api/plans` |
| `printStoryBooks` | None | None | Removed (5.6b); rules deny all client access |
| `printProducts` | Authenticated | Admin | Changed through `/api/admin/catalog/printProducts/**` (admin) |
| `promptConfigs` | Authenticated | Admin | Writers and admins change it through `/api/admin/catalog/**` (slice 6.4a); browser writes admin only, for the database and rules-test tools |
| `storyPhases` | Authenticated | Admin | As `promptConfigs` |
| `storyTypes` | Authenticated | None (server only) | Written through `src/server/catalog/story-type-authoring.ts` |
| `storyOutputTypes` | Authenticated | Admin | As `promptConfigs` |
| `printLayouts` | Authenticated | Admin | As `promptConfigs` |
| `storyGenerators` | Authenticated | Admin | Changed through `/api/admin/catalog/storyGenerators/**` (admin; writers may patch `childGuide` only) |
| `imageStyles` | Authenticated | Admin | |
| `personalStyles` | Owner, Admin | None (server only) | A family's own Style; never in `imageStyles` |
| `contentReports` | None (server only) | None (server only) | Takedown reports; hold a stranger's contact details |
| `mcpGrants`, `mcpTokens`, `mcpAuthCodes`, `mcpConfirms`, `mcpUsage` | None (server only) | None (server only) | MCP connections, token hashes and limits |
| `adminActions` | None (server only) | None (server only) | Audit log of MCP writes and AI spending |
| `storyTests` (and `steps`) | None (server only) | None (server only) | Story tests played over MCP |
| `systemConfig` | Admin (all signed-in users: `diagnostics` only) | Admin | |
| `aiFlowLogs` | Admin | Admin | |
| `aiRunTraces` | Admin | Admin | |
| `helpWizards` | Writer, Admin | Writer, Admin | help-* readable by authenticated |
| `answerAnimations` | Authenticated | Writer, Admin | Q&A card animations |
| `feedback` | Owner, Admin | Owner (append-only create), Admin (update/delete) | Ratings/NPS/testimonials — written via API |
| `tickets` | Owner, Admin | Admin | Support tickets — created via report-issue API |
| `manuscripts` (+ `pages`) | Owner (`ownerUid`), Admin | Admin | Server-written (Book pipeline); lists must filter on `ownerUid` |
| `books` (+ `pages`, `castSheets`, `renders`) | Owner (`ownerUid`), Admin | Admin | Server-written (Book pipeline) |
| `jobs` | Owner (`ownerUid`), Admin | Admin | Server-written (job runner) |

---

## Version History

| Date | Changes |
|------|---------|
| 2026-12-18 | `gifts` gains `voidReason`, `creditTakeBack`, `audit` |
| 2026-12-18 | `gifts` gains `redeemedAs`, `planStartsAt`, `planEndsAt`, `creditId`; new server-only `giftRedeemTries`; gift lots; history `source: 'gift'` |
| 2026-12-17 | New server-only `gifts` and `giftCodes`; `products.giftOf`, `months`; `stripeEvents.kind` adds `gift` |
| 2026-12-16 | New server-only `subscriptions` (plans); `stripeEvents.kind` adds `subscription`; history `source: 'plan'` |
| 2026-12-16 | New server-only `purchases` and `billingAccounts`; `stripeEvents.orderId` → `kind`, `targetId`; ledger history `source: 'purchase'` |
| 2026-12-15 | Removed `devTodos` (follow-up work is GitHub Issues) |
| 2026-12-15 | `storyTypes.promptConfig.ledger.threadKinds[]`: `exactly`, `seeds` |
| 2026-12-15 | New server-only collection `storyTests` (with `steps`); TTL on `expireAt` |
| 2026-12-15 | New server-only collections `mcpGrants`, `mcpTokens`, `mcpAuthCodes`, `mcpConfirms`, `mcpUsage`, `adminActions`; no client access (rules); TTL on `expireAt` |
| 2026-12-15 | `storyTypes`: no client writes (server only, through the story type schema); was admin-writable |
| 2026-12-13 | `personalStyles.suspendedFrom`, `personalStyles.audit[]`; new `contentReports` collection, no client access (rules) |
| 2026-12-13 | `personalStyles` checked and made: `submission`, `holdStage`, `sample*`, `readyAt`, `reviews`; job kinds `personalStyle.check`, `personalStyle.make`; no rules change |
| 2026-12-13 | `personalStyles` written by the personal-style routes; `deletedAt`; deleted Styles keep rights records without files; no rules change |
| 2026-12-13 | New `personalStyles` collection (owner-read, server-written) and Storage path `users/{uid}/styles/**` (owner-read, no client write) |
| 2026-12-13 | `scene.continuity.viewpoint`; no rules change |
| 2026-12-13 | Outfits (`scene.castActions[].outfit`, `manuscripts.outfits`) written by the continuity pass instead of pagination; same fields, no rules change |
| 2026-12-13 | `manuscripts.setting` and `scene.continuity` (scene continuity pass after pagination; also on `manuscripts.cover` / `backCover`); no rules change |
| 2026-12-12 | `manuscripts.outfits` and `scene.castActions[].outfit` (clothes kept from a character's first page); no rules change |
| 2026-11-06 | Slice 6.3: the old `children`/`characters` fields removed — `ownerParentUid`, `imageDescription`, `canonicalImageUrl`, `avatarUrl`, `avatarAnimationUrl` and their `*Generation` companions migrated into `ownerUid` + `likeness.*` and dropped by `scripts/drop-legacy-likeness.mjs`; rules, `listOwnedPeople` and the roster/voice reads match `ownerUid` only; `photos` kept (mirrors `likeness.photos`) |
| 2026-11-05 | Slice 6.4a: `promptConfigs`, `storyPhases`, `storyTypes`, `storyOutputTypes`, `printLayouts` are no longer browser-writable by writers (admin only); writers and admins change them, `printProducts` and `storyGenerators` through `/api/admin/catalog/**`, which stamps `createdAt`/`updatedAt` |
| 2026-11-05 | Slice 5.7b: rules make `children`/`characters` server-written (owner reads by `ownerUid` or `ownerParentUid`; admins still write); Storage: photos under `users/{uid}/{children,characters}/{id}/photos/` are written by the routes only (owner reads); `src/storage.rules` duplicate removed |
| 2026-11-05 | Slice 5.7a: `children`/`characters` `ownerUid` and `likeness.*` written by the new routes and likeness jobs (old fields mirrored until the 5.7b migration); no rules change yet |
| 2026-11-05 | Slice 5.6b: legacy `printStoryBooks` removed (rules deny client access; leftover documents purged by the reset and cleanup) |
| 2026-11-05 | Print orders (5.5b): `printOrders` v2 (`schemaVersion: 2`, `ownerUid`), new `stripeEvents`, `systemConfig/orders`; rules: owners read v2 orders by `ownerUid`, writes stay admin/server only |
| 2026-11-04 | Print render (5.5a): `manuscripts.backCover`; Book pages `title`, `end`, `back`; `books/*/renders` written by `book.render`; no rules change (server-written, owner-read as before) |
| 2026-10-29 | Phase 5.3: target-shaped Stories (`schemaVersion: 2`) and `stories/{id}/turns`, written by the creation routes and `story.finish`, present but not yet used by the UI; `characters.origin` / `originStoryId`; rules: owner-read and no client writes for target Stories and turns (legacy owner updates unchanged) |
| 2026-10-29 | Phase 5.2: `books`, `manuscripts` (+ pages) read by the web app and kids PWA; `stories/*/storybooks` marked legacy read-only (no generation writes); no rules change |
| 2026-10-29 | Phase 5.1: new `manuscripts` (+ `pages`), `books` (+ `pages`, `castSheets`, `renders`) and `jobs` collections for the server-side Book pipeline, present but not yet used by the UI; rules owner-read, admin-write |
| 2026-10-29 | Phase 3 security rules: owner cannot write roles/PIN state, session allowance and compile-lock fields, story content, storybook lock/finalization/art/generation state, storybook pages or share tokens; owner fields immutable on update; `help-*` documents admin-only; `systemConfig` admin-only except `diagnostics`. Checked by `npm run test:rules` |
| 2026-10-29 | Security rules: `printOrders` create/update/delete admin-only (server routes write orders); `printStoryBooks` owner create restricted to `pdfStatus: 'draft'` without PDF fields, owner update removed |
| 2026-06-11 | Sprint W3-A: `adminNextAction`/`needsAdminAttention`/`failureSummary` on printOrders (Mixam webhook + admin list API); Added `systemConfig/opsHealth` (health-check thresholds, per-check `lastAlertedAt` dedup, last run results) |
| 2026-06-11 | Sprint W3-B: Added `systemConfig/featureFlags` (optional boolean-per-flag fallback layer below Firebase Remote Config; see `docs/DEPLOYMENT.md`) |
| 2026-06-11 | Sprint W3-C: new `feedback` collection (ratings/NPS + consented testimonials; one doc per parent+trigger+subject, dismissals included for prompt suppression); new `tickets` collection (tracked issue reports, status open/in_progress/resolved); new `systemConfig/orderTransparency` (turnaround estimate); security rules for feedback (owner read, append-only create) and tickets (owner read, server-only create) |
| 2026-06-11 | Sprint W2-C: `lastEditedAt`/`lastEditedBy` on storybook pages + audio-reset semantics for parent page edits via `/api/storybookV2/pageEdit`; `artStatusSnapshot` + `degradedArtAcknowledged` on printOrders (degraded-order audit); checkout `saveAddress` write path into `users/{uid}/addresses` |
| 2026-06-11 | Added `artStatus` (StoryBookArtStatus degraded-book rollup + recovery fields) to storybook subcollection docs; Added `systemConfig/circuitBreakers` (cross-instance AI provider breaker state); `*.lastErrorMessage` fields now always contain user-safe copy (raw errors stay in `aiFlowLogs`); storybook pages no longer store `imageMetadata.errorStack`; wizard StoryGeneratorResponse gains `questionNumber`/`totalQuestions` |
| 2026-01-17 | Added `devTodos` collection for development work tracking |
| 2026-01-14 | Added `textBoxEnabled`/`imageBoxEnabled` flags and `leaf` field to PageLayoutConfig for print layouts; Documented PageLayoutBox and TextLayoutBox types |
| 2026-01-13 | Added `users/{uid}/addresses` subcollection for saved shipping addresses; Added `systemConfig/addresses` for Mixam billing; Added `SavedAddress` common type |
| 2026-01-04 | Added "Fun with my friends" generator: FriendsPhase, FriendsScenario, FriendsSynopsis types, session fields, friends prompts, friendsEnabled config |
| 2026-01-02 | Removed deprecated fields: ChildProfile.speechModeEnabled, StorySession.finalStoryText, StorySession.storyTypeName, ChatMessage.textResolved/optionsResolved |
| 2025-12-29 | Initial documentation created |
