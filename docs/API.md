# API Documentation

> **Last Updated**: 2026-12-30 (story type documents take `characters`, the type's own characters, on `PUT /api/admin/story-types/{id}` and MCP `create_story_type`/`update_story_type`; creation-eval turns and finished stories cast every character a storyteller brings in). 2026-12-24 (closing an account: new `POST`/`DELETE /api/parent/account/close` and internal `POST /api/internal/account-closures/run`; `GET /api/parent/account` gains `closure`; api-client `parent.closeAccount`, `parent.keepAccount`). 2026-12-23 (`POST /api/parent/set-pin` replaces an existing PIN only with the current PIN or a fresh password sign-in ("Forgot your PIN?", Settings), and answers in the `{ ok, data | error }` shape; new public `GET /api/free-plan` (the landing page's free offer)). 2026-12-23 (new `GET /api/parent/books`, the Books tab's shelves; `OrderView.book` and `ParentHomeBook.coverUrl`; `GET`/`PUT /api/user/shipping-address` removed, unused since saved addresses moved to `/api/user/addresses`). 2026-12-23 (`StoryView.pages`, a Story split into reader pages on the server; `BookListItem.coverUrl`). 2026-12-23 (new `GET /api/parent/account`, the Account page's plan line; `GET /api/parent/home` `plan` gains `refillsOn` and `planName`, and its `text` says when more come; api-client `parent.account`). 2026-12-23 (removed `GET`/`POST`/`DELETE /api/admin/cleanup` with the admin Cleanup page). 2026-12-23 (hidden Stories: `POST /api/stories/{id}/hide` replaces `/abandon`; new `POST …/unhide`, `DELETE /api/stories/{id}`, `GET /api/stories/hidden`; library counts gain `hidden`). 2026-12-22 (Story turns gain `options[].picture` and `narration`: a picture per choice and the turn read aloud in the child's voice while the child's spoken story choices are on (`children.spokenTurns`, off by default), on `POST /api/stories`, `POST /api/stories/{id}/turns` and `GET /api/stories/{id}`). 2026-12-18 (plans during a gift plan: `POST /api/plans` starts the plan as a Stripe trial ending when the gift plan ends (409 `GIFT_PLAN_LIVE` removed); `PlanView` gains `startsAt`; `POST /api/plans/change` and `PUT /api/plans/add-ons` add 409 `PLAN_NOT_STARTED` until then). 2026-12-18 (undoing gifts: new admin `POST /api/admin/gifts/{giftId}/void` and `…/reissue`; `GiftAdminView` gains `expired`, `voidedAt`, `voidReason`, `creditTakeBack`, `audit`, `canVoid`, `canReissue`; the Stripe webhook voids a gift on a full refund or `charge.dispute.created`, used or not; api-client `gifts.adminVoid`, `gifts.adminReissue`). 2026-12-18 (redeeming gifts, behind `purchasing`: new `POST /api/gifts/redeem`; `GET /api/plans` gains `giftPlan`; `POST /api/plans` adds 409 `GIFT_PLAN_LIVE`; `GiftAdminView` gains `redeemedAs`; api-client `gifts.redeem`). 2026-12-17 (gifts, behind `purchasing`: new public `GET /api/gifts/offers`, `POST /api/gifts`, `GET /api/gifts/{giftId}?session=`, admin `GET /api/admin/gifts`; the Stripe webhook handles `metadata.kind: gift`; `/api/admin/products` takes `giftOf` and `months` for plan-months gifts; api-client `gifts`). 2026-12-17 (new `POST /api/admin/waiting-animations/generate`; admin view gains `status`, `prompt`, `stillUrl`, `error`; waiting animations: new `GET`/`PUT /api/children/{id}/waiting-animations` and admin `GET`/`POST /api/admin/waiting-animations`, `PATCH`/`DELETE …/{id}`; api-client `people.waitingAnimations`, `setWaitingAnimation`, `waitingAnimationLibrary`; premium features, behind `purchasing`: `POST /api/voices/clone` and the dance (`POST /api/children/{id}/likeness/animate`) add 402 `PLAN_FEATURE` when the family's plan lacks `feature_voice_clone` / `feature_dancing_avatar`). 2026-12-17 (plans: new `POST /api/plans/change` and `PUT /api/plans/add-ons`; `GET /api/plans` gains `addOnOffers`, `current.priceId`, `current.addOns` and `current.pendingChange`; api-client `plans.change`, `plans.setAddOn`). 2026-12-17 (parent emails: new `GET`/`PUT /api/user/email-prefs` (the family's switches: asks on, the daily books email and the weekly summary off by default; 400 `UNKNOWN_EMAIL_PREF`) and internal `POST /api/internal/parent-emails/digest` (Cloud Scheduler, job invoker OIDC); `POST /api/asks` emails the parent when an ask opens; admin cancel and a Stripe refund email the order's contact; personal Style review and checks email the family when a Style is ready or needs a change; api-client `emailPrefs`, `setEmailPrefs`). 2026-12-17 (asks and print: new `POST /api/asks` and `POST /api/asks/{askId}/decline` ("Ask a grown-up" replaces the child's "Get more"); `GET /api/parent/home` `waiting[]` gains `child_ask`; `POST /api/orders` adds 409 `BOOK_NOT_CHECKED`; removed `POST /api/books/{id}/lock` and `/unlock` (ordering locks the Book; cancelling the order frees it); api-client `asks.create`, `asks.decline`, `books.lock`/`unlock` removed). 2026-12-17 (check and share: new `PUT /api/books/{id}/pages/{n}/words` (the parent changes a page's words; its narration is made again), `POST /api/books/{id}/check` ("Looks good"), `POST`/`DELETE /api/books/{id}/share` (a private link, on and off) and public `GET /api/shares/{shareId}`; `GET /api/books[/{id}]` gain `checked`; `GET /api/parent/home` Books gain status `to_check` and action `check`; removed `GET`/`POST /api/storyBook/share` with the old share page; api-client `books.changeWords`, `check`, `share`, `unshare`, `shared`). 2026-12-17 (new `POST /api/characters/{id}/keep`: the child keeps a story-made character, in child mode; `GET /api/stories/{id}` `story.newFriends`; `GET /api/characters` lists story-made characters only once kept; character views gain `keep`; api-client `people.keepFriend`). 2026-12-17 (removed `GET`/`POST /api/user/onboarding` with the first-book checklist; new `POST /api/user/tips/{tipId}`: an in-context tip shows once per account, recorded in `users.tipsSeen`; api-client `claimTip`). 2026-12-17 (a child's age is required: `POST /api/children` and `PATCH /api/children/{id}` answer 400 `AGE_REQUIRED` without `dateOfBirth` and `INVALID_AGE` for a future date or over 18; `POST /api/characters/{id}/photos` needs `consent: true`, 400 `CONSENT_REQUIRED`, recorded in `photoConsent`; api-client `people.addPhoto(kind, id, dataUrl, consent?)`, and `speak` answers a `data:` URL from the route's base64 audio). 2026-12-17 (new `GET /api/parent/home` and `POST /api/parent/home/dismiss`: the parent home decided on the server; api-client `parent.home`, `parent.dismissSuggestion`). 2026-12-16 (plans, behind `purchasing`: new `GET /api/plans`, `POST /api/plans`, `POST /api/plans/portal`; `POST /api/webhooks/stripe` also handles `invoice.paid`, `customer.subscription.updated` and `.deleted`; api-client `plans`). 2026-12-16 (new `GET /api/admin/users/roles` and `PUT /api/admin/users/{uid}/roles`: admin and writer roles read from and set on the custom claim; parent-or-admin routes now need only a signed-in account (there is no parent role); `POST /api/parent/set-pin` and `/verify-pin` take the ID token from the `Authorization` header only and answer a 500 with `{ ok: false, code: 'INTERNAL', message }`, no stack or error detail; `POST /api/persona` 503 when `PERSONA_COOKIE_SECRET` is unset, no fallback). 2026-12-16 (top-ups, behind `purchasing`: new `GET /api/purchases/offers`, `POST /api/purchases`, `GET /api/purchases`, `GET /api/purchases/{purchaseId}`; `POST /api/webhooks/stripe` also handles top-ups (`metadata.kind`); print order Checkout uses the family's Stripe Customer and accepts promotion codes; api-client `purchases`). 2026-12-16 (`GET /api/books/{bookId}/preview`: pictures scaled down for the screen, so a whole Book's PDF fits in one response). 2026-12-15 (every write that leaves a story type live needs a judged test of that exact content: MCP `update_story_type`, `restore_story_type_version`, `set_story_type_status` and admin `PUT`/`PATCH /api/admin/story-types/{id}` answer `NOT_TESTED` (409) otherwise; `untested` is gone; story type summaries gain `warnings`; test child preset `zara-12`). 2026-12-15 (MCP `list_story_types` gains `judgedTests` and `untested`; `update_story_type` and `restore_story_type_version` previews list `judgedTestsOfThisContent`; a draft tested inline with the same content counts for going live). 2026-12-15 (`POST /api/internal/creation-eval/judge` and MCP `judge_story_test`: adventure verdicts gain `scores.storyTypeFit` and `arcSteps`, judged against the story type played). 2026-12-15 (Stripe ids per mode: new `POST /api/admin/products/{productId}/stripe` publishes a product and its prices to Stripe; `/api/admin/prices` loses `externalPriceId`, refuses changing or deleting a published price, `/api/admin/products` `DELETE` refuses a published product; `POST /api/orders/{id}/checkout` uses the published Stripe Price, 503 `PRICE_NOT_PUBLISHED`). 2026-12-15 (`POST /api/internal/creation-eval/judge`: the verdict lists each typed idea (`ideas`) and stand-in look-alike (`lookalikes`), and its scores are capped by them). 2026-12-15 (removed `GET/POST/PUT/DELETE /api/admin/dev-todos` and `POST /api/internal/dev-todos`: the dev todo list is retired, follow-up work is GitHub Issues). 2026-12-15 (AI credits and the safety cap, behind `purchasing`: photo add/remove, likeness refresh, new avatar, dance, new character, `POST /api/tts`, `POST /api/voices/preview` and `POST /api/voices/clone` add 402 `ENTITLEMENT_LIMIT` (`ai_credit`) and 429 `AI_SAFETY_CAP`; `POST /api/stories`, `…/turns`, `POST /api/books` and page retry add 429 `AI_SAFETY_CAP`; new `GET/PUT /api/admin/ai-credits`; `GET /api/entitlements/summary` gains `aiCredits`; `/api/tts` and `/api/voices/preview` documented as they answer (base64 audio), run on the AI harness with the `narration` model). 2026-12-15 (story type documents: ledger thread kinds take `exactly` and `seeds`). 2026-12-15 (MCP: `preview_story_type_prompt`; story type fields carry descriptions in the tool schemas; server instructions describe the authoring workflow). 2026-12-15 (MCP story type and story test tools in §"MCP and OAuth Routes"; `/api/internal/story-types` removed, story types are written from the admin page or MCP). 2026-12-15 (child slots, behind `purchasing`: `POST /api/children`, `PATCH /api/children/{id}` `{ paused: false }` and `POST /api/children/{id}/restore` add 409 `CHILD_LIMIT`; `PATCH /api/children/{id}` takes `paused`; `POST /api/stories` adds 409 `CHILD_PAUSED` / `CHILD_LIMIT`; `GET /api/library/summary` gains `childSlots`). 2026-12-15 (MCP for writers and admins: `POST /api/mcp`, OAuth at `/.well-known/oauth-*`, `/oauth/authorize`, `/api/oauth/authorize[/check]`, `/api/oauth/token`, `/api/oauth/revoke`; admin `/api/admin/mcp/grants`). 2026-12-15 (story types: one schema and one write path — new `PUT`/`PATCH /api/admin/story-types/{id}`, `storyTypes` leaves `/api/admin/catalog/**`, `POST /api/music/generate` composes from the saved prompt only, internal story type list returns `hasMusic`/`lastWrittenBy`/`updatedAt`, `ifUpdatedAt` guard). 2026-12-15 (`/api/admin/products` takes and validates `set`; `GET /api/personal-styles` `maxStyles` and the `STYLE_LIMIT` on `POST` come from the family's `personal_style_slots`). 2026-12-14 (`POST /api/entitlements/check` removed (no callers); `/api/admin/allowances` rows show live lots (`lots[]`) instead of `meter`/`reset`, and adjustments add or cut lots; `/api/admin/products` refuses a second active free product; `/api/entitlements/summary` counts lots). 2026-12-14 (new `GET /api/admin/ai-costs?days=` and `GET/PUT /api/admin/ai-costs/pricing`: what AI calls cost us, from the logs and an admin price table). 2026-12-14 (`GET/DELETE /api/admin/cleanup`: old AI logs means older than 90 days, from `src/lib/legal.ts`, not 30). 2026-12-13 (`POST /api/imageStyles/generateSample` also takes `X-Internal-Secret`, answers the `withRoute` envelope and draws the fixed sample scene; `POST /api/internal/image-styles` no longer takes `sampleDescription`). 2026-12-13 (takedown and moderation of personal Styles: new public `POST /api/content-reports`; admin `GET /api/admin/content-reports`, `POST …/{reportId}/close`, `GET /api/admin/personal-styles/find?q=`, `POST /api/admin/personal-styles/{id}/suspend`, `…/unsuspend`, `…/remove`, `POST /api/admin/personal-styles/purge`; `PUT /api/books/{id}/layout`, `POST /api/orders`, `…/checkout` and `…/pay-with-credits` add 409 `STYLE_SUSPENDED`; api-client `personalStyles.report` and `personalStyles.admin.{find,suspend,unsuspend,remove,purgeFamily,reports,closeReport}`). 2026-12-13 (new `GET /api/book-styles?childId=` and `GET /api/book-styles/{styleId}/sample`: the Styles a child can choose when making a Book, the family's ready personal Styles first, filtered by age on the server; api-client `catalog.bookStyles` replaces `catalog.imageStyles`; `PersonalStyleView` gains `books`; `GET /api/library/summary` gains `personalStyles`). 2026-12-13 (personal Styles are checked and made: new `POST /api/personal-styles/{id}/submit` and `GET …/{id}/sample`; `PersonalStyleView` gains `canSubmit`, `samplePath` and each picture's `check`; new admin review routes `GET /api/admin/personal-styles`, `POST …/{id}/review`, `GET …/{id}/images/{imageId}`, `GET …/{id}/sample`; api-client `personalStyles.submit`, `personalStyles.admin`). 2026-12-13 (new `/api/personal-styles/**`: a parent makes a private picture Style from up to five of their own pictures, each with where it came from and the ticked upload statement; parent only, dark behind `personal_styles`; api-client `personalStyles`). 2026-12-13 (`POST /api/books` and `POST /api/books/[bookId]/pages/[n]/retry` accept personal Style ids (`ps_…`) for the Book's own family: 404 `STYLE_NOT_FOUND` for another family's, 409 `STYLE_NOT_READY` / `STYLE_SUSPENDED` / `STYLE_DELETED`). 2026-12-12 (`POST /api/internal/image-styles` images take `imageData` as an alternative to `imageUrl`). 2026-12-12 (new internal `POST /api/internal/image-styles`: create a Style from up to five sourced reference images and generate its sample; admin or `X-Internal-Secret`). 2026-12-12 (`POST /api/imageStyles/uploadExampleImage` takes and returns `source`; new `GET /api/imageStyles/provenance` and `POST /api/imageStyles/updateExampleImageSource`: where each Style reference image came from). 2026-12-12 (`GET /api/stories/[storyId]/music` falls back to a default track, `source: "default"`, when the StoryType and mode have none). 2026-12-12 (new `GET /api/books/{bookId}/preview`: the print PDFs for the chosen template, without locking the Book). 2026-12-12 (`POST /api/manuscripts` and `POST /api/books`: length and density not given follow the child's age, else the Form's default). 2026-12-11 (new `POST /api/children/{id}/likeness/animate`: make the dance from the current avatar again; api-client `people.animateAvatar`). 2026-12-11 (new `GET /api/answer-animations`: the choice animations for the play view). 2026-12-11 (Story turns gain `introducedCast`, the characters a turn created; `GET /api/stories[/{id}]` cast entries gain `description`). 2026-12-11 (new `GET /api/stories/[storyId]/music`: the background track to loop while a Story is made and the child's `musicEnabled`; `PATCH /api/children/{id}` takes `musicEnabled`; api-client `stories.music`). 2026-12-10 (creation-eval judge `summary.ledger`; story types accept `promptConfig.ledger`). 2026-12-10 (new `GET /api/internal/story-types`, `GET/PUT/PATCH …/{id}`: story types written whole by an automated caller or an admin). 2026-12-10 (creation-eval `start` takes `storyType`, a draft story type played inline). 2026-12-10 (turns gain `acceptsText`: the child may type their own answer besides the options; wizard questions, friends' adventure and story steps, and adventure's beats and endings now accept `text` input, as freeplay and guided did; creation-eval `turn.acceptsText`). 2026-12-10 (`GET /api/creation-modes?childId=`: the list for that child's age – modes outside their offered ages left out, the mode recommended for the age first; api-client `stories.listModes(childId)`). 2026-12-10 (`GET /api/creation-modes`: each mode gains `guide { about, howTo }`, advice for the child; `PATCH /api/admin/catalog/storyGenerators/{id}` is open to writers for `childGuide` fields only). 2026-12-10 (`POST /api/stories/[storyId]/turns`: personal details in typed text are redacted before the mode and the stored turn; creation-eval judge summary gains `checks`; presets `noah-7`, `ruby-10`). 2026-12-10 (creation evaluation: `start` and `turn` return `calls`, every model call of the step with its full prompt). 2026-12-09 (new internal `GET /api/internal/creation-eval`, `POST …/start`, `…/turn`, `…/judge`: synthetic children play the creation modes through the real engines with nothing stored, and a judge scores them; admin or `X-Internal-Secret`). 2026-11-11 (`POST /api/books/[bookId]/unlock` adds 409 `ORDER_RENDERING`). 2026-11-11 (print copies: `PUT /api/books/[bookId]/layout` no longer redraws the Book; it makes print copies of the pictures at the template's shape and answers `{ print, started }`; `print-options` gains `orderable`; `POST /api/orders` adds 409 `PRINT_NOT_READY`). 2026-11-11 (new `PUT /api/books/[bookId]/layout`: the parent ties a print template to a finished Book, which redraws its pictures at the template's shape, free; api-client `books.setLayout`. `POST /api/orders` orders only in the Book's own template: 409 `LAYOUT_NOT_SET` / `LAYOUT_MISMATCH`. New `GET /api/admin/stories?ownerUid=`: one family's Stories for view-as-parent; api-client `stories.adminList`). 2026-11-09 (new internal `POST /api/internal/books/reillustrate`: secret-protected, clears a Book's page art + cast sheets and re-runs the illustration pipeline with a fresh run nonce so pictures redraw from the current likeness and aspect ratio; acts as the system, no user auth; refuses a locked Book). 2026-11-08 (new internal `POST /api/internal/likeness/backfill`: secret-protected, enqueues `likeness.describe`+`likeness.portrait` for profiles with photos but no generated appearance/portrait; acts as the system, no user auth). 2026-11-06 (old people fields removed, slice 6.3: `GET /api/children[/{id}]` and the people routes read `ownerUid` only and return the bare shape without the old field names (`avatarUrl`/`imageDescription`/`canonicalImageUrl`/…, now under `likeness.*`); no route added or removed; mobile reads `likeness.avatar`/`likeness.avatarAnimation`). 2026-11-05 (config writes, slice 6.4a: new `POST/PUT/PATCH/DELETE /api/admin/catalog/{collection}[/{id}]` and `POST …/batch`; api-client `catalog.admin`). 2026-11-05 (people reads, slice 6.2: new `GET /api/admin/{children,characters}?ownerUid=`; `help-*` samples readable through the GET routes; api-client `people.listOf`). 2026-11-05 (one API client, slice 6.1: `@storypic/api-client` rewritten as the client of every route family, used by web, kids PWA and mobile; no route changes). 2026-11-05 (children and characters clients, slice 5.7b: `GET /api/children[/{id}]?view=person` answers `PersonView`; `GET /api/characters?includeHelp=1`; removed `POST /api/children/photos`, `POST /api/characters/photos`, `POST /api/regenerate-image-description`, `POST /api/generateAvatar`, `POST /api/generateAvatar/animation`, `POST /api/generateCharacterAvatar`, `GET/DELETE /api/admin/cleanup-exemplars`). 2026-11-05 (children and characters, slice 5.7a: `GET /api/children[/{id}]` on `withRoute` (shape kept); new `POST /api/children`, `GET/POST /api/characters`, `GET/PATCH/DELETE …/{id}`, `…/restore`, `…/photos`, `…/photos/{photoId}`, `…/likeness/refresh`, `…/avatar`, `PATCH /api/admin/{children,characters}/{id}`). 2026-11-05 (legacy print removed, slice 5.6b: `GET /api/storyBook/[bookId]`, `POST /api/storyBook/printable`, `/api/printOrders/**`, `/api/printStoryBooks/**` and `/api/admin/print-orders/**` deleted; the order routes replace them). 2026-11-05 (print clients, slice 5.6: new `GET/PUT /api/admin/orders/settings`; `OrderView` gains `actions.canPayWithCredits` and `creditsAvailable`). 2026-11-05 (print orders, slice 5.5b: new `POST/GET /api/orders`, `GET /api/orders/[orderId]`, `POST /api/orders/[orderId]/{checkout,pay-with-credits,cancel}`, `POST /api/webhooks/stripe`, `GET /api/admin/orders[/[orderId]]`, `POST /api/admin/orders/[orderId]/{approve,cancel,mark-paid,retry,refresh}`; `POST /api/webhooks/mixam` rewritten for v2 orders, forward only). 2026-11-04 (print render, slice 5.5a: new `GET /api/books/[bookId]/print-options`, `POST`/`GET /api/books/[bookId]/renders`, `GET /api/books/[bookId]/renders/[renderId]`; `GET /api/books/[bookId]` pages gain `inReader`). 2026-11-04 (new `GET /api/books` (list) and `GET /api/books/[bookId]` (read, with pages, words and server-computed progress) so the mobile app can list and read Books without Firestore; api-client `getBooks`/`getBook`; shared-types `BookListItem`/`BookReadView`). 2026-11-03 (new `GET /api/admin/allowances/summary`). 2026-11-02 (new `GET/POST /api/admin/allowances`; new `GET /api/library/summary`; new `POST /api/auth/password-reset`). 2026-11-01 (new `GET /api/admin/trace`). 2026-10-30 (`POST /api/stories/[storyId]/finish` re-dispatches a lost finish job). 2026-10-29 (Phase 5.4: every client creates Stories with the creation routes; new `GET /api/creation-modes`; `GET /api/stories?childId` and `GET /api/stories/[storyId]` rewritten for Stories (names resolved on the server; the latter also returns the turns); removed `POST /api/storyWizard`, `/api/gemini3`, `/api/gemini4`, `/api/storyFriends`, `/api/storyBeat`, `/api/storyEnding`, `/api/storyCompile`, `/api/storySession`, `/api/warmupReply`, `/api/ai-warmup`, `/api/storyArc`, `/api/characterTraits`, `/api/characters/create`, `/api/storyBook/audio`, `/api/storyBook/actorAvatar`, `GET /api/kids-flows`, `GET /api/kids-generators`, `GET/PUT /api/admin/system-config/kids-flows`, `GET /api/admin/sessions`, `GET /api/parent/storybooks`, `POST /api/parent/storybooks/thumbnails`, `GET /api/stories/[storyId]/storybooks` and its `pages` route; api-client: `listCreationModes`, `createStory`, `sendTurn`, `abandonStory`, `retryFinish`. Phase 5.3: new `POST /api/stories`, `POST /api/stories/[storyId]/turns`, `POST /api/stories/[storyId]/abandon`, `POST /api/stories/[storyId]/finish` — Story creation in five modes on the server, not yet used by the UI; `POST /api/manuscripts` and `POST /api/books` also accept Stories made by these routes once `complete`. Phase 5.2: the web app and kids PWA create Books with `POST /api/books` and read them from Firestore; removed `POST /api/storybookV2/{create,pages,images,finalize,pageEdit}`, `POST /api/storyPagination` and `POST /api/storyBook/pageAudio`; api-client `createBook` replaces `createStorybook`/`generatePages`/`generateImages`; `POST /api/internal/system-test` runs the Book pipeline. Phase 5.1: new `POST /api/manuscripts`, `POST /api/books`, `POST /api/books/[bookId]/pages/[pageNumber]/retry`, `POST /api/books/[bookId]/lock`, `POST /api/books/[bookId]/unlock` — the server-side Book pipeline, not yet used by the UI; the job route now runs the pipeline's job kinds. Phase 4: new internal `POST /api/internal/jobs/run`, Cloud Tasks OIDC only, no job kinds registered yet; Phase 3: header-only tokens; Mixam webhook order-id match, final-state guard and 500 on internal errors; `my-orders` returns an allowlist; `GET /api/children*` documented and exclude soft-deleted children; persona scope on `storyFriends`). 2026-10-28 (Phase 0 route auth: session/story/print ownership required on the story-flow, avatar, audio, pagination, print-layout and `storyBook/[bookId]` routes; `characters/create` and gemini4 `createCharacter` take owner and child from the session; `postcode/lookup` and `ai-warmup` require sign-in; Mixam webhook requires a signature; `healthz` logs admin-only; removed orphaned `POST /api/storybookV2/exemplars` and the undocumented-but-nonexistent `PATCH /api/storyBook/[bookId]`. Earlier: 2026-06-11 W4-A: new `POST/DELETE /api/persona` signed child-persona cookie; persona-scope enforcement (403 `PERSONA_SCOPE_MISMATCH`) on `storySession`, `storyWizard`, `storyCompile`, and `storybookV2` create/pages/images/finalize/pageEdit/exemplars; `POST /api/parent/verify-pin` brute-force lockout (429 `PIN_LOCKED`) + `dryRun`; Security: `POST /api/storybookV2/pages` and `POST /api/storybookV2/images` now require authentication + `story.parentUid` ownership; W3-A: new `GET /api/admin/ops/metrics`, `POST /api/admin/ops/health-check`, `GET /api/admin/sessions`; `adminNextAction`/`failureSummary` on `GET /api/admin/print-orders` and the Mixam webhook; W3-B: new `GET /api/health` canary/rollback probe, `GET /api/flags` server-evaluated feature flags; W3-C: new `POST /api/feedback`, `GET /api/feedback/eligibility`, `POST /api/feedback/testimonial`, `GET /api/tickets`; `POST /api/report-issue` creates a tracked ticket; `GET /api/printOrders/my-orders` returns server-derived `timeline` + `estimatedTurnaround`; W2-C: new `POST /api/storybookV2/pageEdit`; degraded-order gate + `saveAddress` on `POST /api/printOrders/mixam`; `artStatus` rollup on `GET /api/parent/storybooks` and `GET /api/storyBook/[bookId]`; W2-B: `/api/user/onboarding` — server-derived first-run checklist + time-to-first-book instrumentation)
>
> **IMPORTANT**: This document must be updated whenever API routes change.
> See [CLAUDE.md](../CLAUDE.md) for standing rules on documentation maintenance.

## Overview

StoryPic Kids API uses Next.js App Router API routes. All endpoints require authentication unless otherwise noted. Routes that act on a user's data also check ownership; the per-route rules are summarised in [`docs/architecture/route-auth-matrix.md`](architecture/route-auth-matrix.md).

**Base URL**: `/api`

**Authentication**: Firebase ID token in `Authorization: Bearer <token>` header. Tokens in the query string (`?idToken=`) are not accepted.

---

## API Client Library

`@storypic/api-client` (`packages/api-client`) is the one client of this API (Phase 6.1): the web app
and kids PWA (`src/lib/api.ts`, the `api` instance with the signed-in user's token) and the mobile app
(`mobile/src/contexts/ApiClientContext.tsx`) call the same functions and get the same types
(`@storypic/shared-types`). The packages are TypeScript source; Next transpiles them and Metro reads
them from `../packages`.

```typescript
import { createStoryPicClient } from '@storypic/api-client';
const api = createStoryPicClient({ baseUrl: '/api', getToken: () => user.getIdToken() });
const { storyId } = await api.stories.create({ childId, modeId: 'wizard', idempotencyKey });
```

Every failed call throws `StoryPicApiError` with the server's `code`, user-safe `message` and HTTP
`status` (`NETWORK` with status 0 when there is no connection, `TIMEOUT` with 408). Helpers:
`newIdempotencyKey`, `ChoiceKeys` (one key per choice, repeated on a retry), `isRetryLater`,
`kidSafeMessage`, `storyStatusLabel`, `likenessBusy`, `formatMoney`, `ORDER_STATUS_LABELS`.

| Area | Calls |
|------|-------|
| `api.stories` | `listModes`, `create`, `sendTurn`, `hide`, `unhide`, `remove`, `listHidden(childId)`, `retryFinish`, `list(childId)`, `get`, `music` |
| `api.books` | `create`, `list({ childId?, storyId? })`, `get`, `retryPage`, `changeWords`, `check`, `share`, `unshare`, `shared`, `printOptions`, `startRender`, `getRender`, `listRenders` |
| `api.asks` | `create(childId, kind)`, `decline(askId)` |
| `api.orders` | `create`, `list`, `get`, `checkout`, `payWithCredits`, `cancel`; `api.orders.admin`: `list`, `get`, `approve`, `cancel`, `markPaid`, `retrySubmit`, `refresh`, `getSettings`, `updateSettings` |
| `api.people` | `listChildren`, `listCharacters({ childId?, includeHelp? })`, `get`, `create`, `update`, `remove`, `restore`, `keepFriend(characterId, keep)`, `addPhoto`, `removePhoto`, `refreshLikeness`, `setAvatar`, `listOf` and `reassignOwner` (admin); `childRecords`, `childRecord` (the bare mobile shape) |
| `api.catalog` | `outputTypes`, `bookStyles(childId?)`; `admin.create`, `admin.set`, `admin.update`, `admin.remove`, `admin.batch` (writers and admins) |
| top level | `librarySummary`, `speak(text, voiceId?, childId?)`, `verifyPin(pin)` (true, false for a wrong PIN, throws when locked) |

On the web, Book and Story progress is also read live from Firestore (ADR-0005); the mobile app has no
Firestore and reads `api.books.get` and `api.stories.get`.

---

## Table of Contents

- [Authentication](#authentication)
- [Parent Routes](#parent-routes)
- [Children Routes](#children-routes)
- [Characters Routes](#characters-routes)
- [Ask Routes](#ask-routes)
- [Share Routes](#share-routes)
- [Story Creation Routes](#story-creation-routes)
- [Manuscript and Book Routes](#manuscript-and-book-routes)
- [Entitlement Routes](#entitlement-routes)
- [Print Routes](#print-routes)
- [MCP and OAuth Routes](#mcp-and-oauth-routes)
- [Admin Routes](#admin-routes)
- [Voice Routes](#voice-routes)
- [Music Routes](#music-routes)
- [Story Output Types Routes](#story-output-types-routes)
- [Personal Style Routes](#personal-style-routes)
- [Issue Reporting Routes](#issue-reporting-routes)
- [System Routes](#system-routes)
- [Feedback Routes](#feedback-routes)
- [Internal Routes](#internal-routes)
- [Webhook Routes](#webhook-routes)
- [User Tip Routes](#user-tip-routes)
- [Address Routes](#address-routes)
- [Postcode Routes](#postcode-routes)
- [Sound Effects Routes](#sound-effects-routes)

---

## Authentication

All API routes (except webhooks) require Firebase authentication.

### Headers
```
Authorization: Bearer <firebase_id_token>
```

### Common Error Responses

| Status | Description |
|--------|-------------|
| 401 | Unauthorized - Missing or invalid token |
| 403 | Forbidden - Insufficient permissions |
| 403 `PERSONA_SCOPE_MISMATCH` | A valid child-persona cookie is present and the request's effective child does not match it. Story/book chokepoints only (`/api/stories/**` (POST and GET), `/api/manuscripts`, `/api/books/**`). Absent/invalid cookie = legacy behaviour, so bearer-only clients (mobile, api-client) never see this. |
| 404 | Not Found - Resource doesn't exist |
| 500 | Internal Server Error |

---

## Parent Routes

### POST `/api/parent/set-pin`

Set the family's parent PIN. **Auth**: `user` (ID token in the `Authorization: Bearer` header).

**Body**: `{ "pin": "2468", "currentPin": "1234" }`. `currentPin` is optional.

- **No PIN yet** (signup, the PIN box's first-time setup): `pin` alone.
- **Replacing a PIN** needs one proof that a grown-up is asking: `currentPin` (a wrong one counts toward the
  lockout, as at unlock), or an ID token from a password sign-in in the last five minutes (`auth_time`; the client
  calls `reauthenticateWithCredential` and refreshes the token). "Forgot your PIN?" in the PIN box and Settings'
  "Use your password instead" take the second route.

Writes `pinHash`, `pinSalt`, `pinUpdatedAt` and clears any lockout (`pinFailedAttempts`, `pinLockedUntil`).
Code: `src/server/parent-pin/pin.ts` (`changePin`).

**Response** (200 OK): `{ "ok": true, "data": { "set": true } }`

**Errors** (`{ ok: false, error: { code, message } }`): 400 body (a PIN that is not 4 digits); 401 no or bad
token; 403 `INCORRECT_PIN`; 403 `PIN_PROOF_REQUIRED` (a PIN exists and neither proof came); 429 `PIN_LOCKED`.

---

### POST `/api/parent/verify-pin`

Verify parent PIN (timing-safe scrypt comparison against `users/{uid}.pinHash`/`pinSalt`). **Auth**: ID token in the `Authorization: Bearer` header (no query or body token).

**Request Body**:
```json
{
  "pin": "1234"
}
```

**Response**: `200 OK`
```json
{
  "ok": true,
  "message": "PIN verified."
}
```

**Brute-force lockout**: failed attempts are tracked server-side on the user doc (`pinFailedAttempts`). After **5 consecutive failures** verification is locked for **5 minutes** (`pinLockedUntil`); while locked every call returns `429` without comparing the PIN. The counter resets on success and when a lock is set (an expired lock grants a fresh window of 5 attempts).

**Errors**:
- `400 INVALID_PIN_FORMAT` - PIN must be exactly 4 digits
- `400 PIN_NOT_SET` - No PIN configured for this account
- `401 INCORRECT_PIN` - Wrong PIN (counts toward the lockout)
- `429 PIN_LOCKED` - Too many incorrect attempts; body includes `retryAfterMs` and a user-safe message
- `401 MISSING_TOKEN` / `401 INVALID_TOKEN` / `401 PROFILE_NOT_FOUND` - no or bad ID token, or no profile
- `500 INTERNAL` - `{ ok: false, code: 'INTERNAL', message }` only; no stack or error detail reaches the browser, it stays in the server log

**Dry run** (regression/diagnostics; non-destructive): `{ "dryRun": true }` returns the lockout policy and current state without comparing a PIN or recording an attempt:
```json
{
  "ok": true,
  "dryRun": true,
  "lockout": { "maxAttempts": 5, "lockoutMs": 300000 },
  "locked": false,
  "failedAttempts": 0
}
```

---

### POST `/api/persona`

Set (or clear) the device's **active child persona** — a signed httpOnly cookie (`storypic.persona`, HMAC-SHA256 over `{uid, childId, iat}`, 30-day lifetime) that gives the client-side "a child is playing" state server-side meaning. Story/storybook generation and mutation chokepoints reject requests whose effective child does not match a valid persona cookie; an **absent or invalid cookie always behaves as before** (parentUid ownership only), so bearer-token-only clients (mobile app, `@storypic/api-client`) are unaffected. See `docs/SYSTEM_DESIGN.md` ("Child persona model").

Called fire-and-forget by the web clients whenever a child persona is entered, switched, or cleared — it never adds UI friction.

**Request Body**:
```json
{
  "childId": "child123"
}
```
`{ "childId": null }` clears the cookie (parent / unscoped).

**Response**: `200 OK` (sets/clears the `storypic.persona` cookie)
```json
{
  "ok": true,
  "persona": { "childId": "child123" }
}
```

**Errors**:
- `400 INVALID_CHILD_ID` - childId must be a non-empty string or null
- `400 CHILD_DELETED` / `400 CHILD_PLACEHOLDER` - profile not usable as a persona
- `401` - Missing/invalid token
- `403 NOT_OWNER` - child is not owned by the caller
- `404 CHILD_NOT_FOUND` - no such child
- `503 PERSONA_UNAVAILABLE` - no signing secret configured (`PERSONA_COOKIE_SECRET`)

### DELETE `/api/persona`

Clears the persona cookie. **No authentication required by design**: it runs on sign-out (after the bearer token is gone) and removing one's own cookie grants nothing.

**Response**: `200 OK` `{ "ok": true, "persona": null }`

---

## Children Routes

### GET `/api/children`

List the caller's children, excluding soft-deleted ones (on `withRoute` since slice 5.7a).

**Response**: `200 OK` with a **bare array** of child documents (`id`, the stored fields, plus a normalised
`likeness`), the shape the mobile app reads; not the `{ ok, data }` envelope.

**`?view=person`** (the web pages, slice 5.7b): `{ ok: true, data: PersonView[] }` (below).

---

### GET `/api/children/[childId]`

One child, same bare shape (`?view=person`: `{ ok: true, data: PersonView }`). 404 if it does not exist or is
soft-deleted; 403 if it belongs to another family or the active child persona.

---

### Children and Characters (slices 5.7a, 5.7b)

The same routes exist under `/api/children/**` and `/api/characters/**` (`[childId]` / `[characterId]`).
These are the only way to change a child or character: since 5.7b the Firestore rules refuse browser
writes (admins excepted). Auth: the owner (admins and writers exempt); the child-persona scope applies.
Responses (except the two bare children GETs above) are `{ ok: true, data: PersonView }`:

`PersonView` = `{ kind, id, ownerUid, displayName, namePronunciation, pronouns, description, likes, dislikes,
dateOfBirth, likeness: { photos, appearance, portrait, avatar, avatarSource, avatarAnimation, likenessJob },
avatarImagined, likenessStatus: { describe, portrait, avatar, animate } ('idle' | 'working' | 'failed'),
photoIds: [{ id, url }] }` plus `preferredVoiceId, autoReadAloud, spokenTurns, musicEnabled` (children) or `type, relationship,
childId, origin, originStoryId, keep, usageCount` (characters). `keep` is a story-made character's
"Keep as a friend?" answer (`'kept' | 'declined' | null`).

| Route | What it does |
|-------|--------------|
| `GET /api/characters[?childId=][&includeHelp=1]` | The family's characters by name (story-made ones only once the child kept them); with `childId`, the family-wide ones and that child's; with `includeHelp=1`, the help-tour sample `help-character` is appended (the help wizards point at it) |
| `POST /api/children`, `POST /api/characters` | Create (`displayName`, optional profile fields, `idempotencyKey`). A child needs `dateOfBirth` (the guided setup asks month and year and sends the 1st of the month): 400 `AGE_REQUIRED` without it, 400 `INVALID_AGE` for a date in the future or more than 18 years ago. With no photos an "imagined" avatar is drawn from the description (`likeness.avatar`). 201. While `purchasing` is on, a new child (not added `paused`) needs a free child slot (the family's `child_slots`), else 409 `CHILD_LIMIT` |
| `GET /api/characters/{id}` | One character. `GET` of a `help-*` tour sample (child or character) works for any signed-in user; it can never be changed |
| `PATCH /api/{children\|characters}/{id}` | Edit profile fields (zod allowlist: name, pronunciation, pronouns, description, likes, dislikes, dateOfBirth `YYYY-MM-DD`, plus `preferredVoiceId`/`autoReadAloud`/`spokenTurns`/`musicEnabled`/`paused` or `type`/`relationship`/`childId`). Likeness fields are never client-written. A child's `dateOfBirth` cannot be cleared (400 `AGE_REQUIRED`) or set outside 0–18 years (400 `INVALID_AGE`). A changed description redraws an "imagined" avatar. While `purchasing` is on, resuming a paused child (`paused: false`) needs a free child slot, else 409 `CHILD_LIMIT` (`details.limit`, `details.active`) |
| `DELETE …/{id}`, `POST …/{id}/restore` | Soft delete and undo. While `purchasing` is on, restoring a child who was not paused needs a free child slot, else 409 `CHILD_LIMIT` |
| `POST …/{id}/photos` | `{ dataUrl, consent? }` (image/*, ≤ 8 MB, ≤ 10 photos): stores the file and updates `photos` in one step; queues `likeness.describe` and `likeness.portrait`. A character's photo is of someone else, so it needs `consent: true` (the parent has their OK), else 400 `CONSENT_REQUIRED`; who ticked it and when is stored in `photoConsent.{photoId}` and removed with the photo. 400 `INVALID_PHOTO` / `PHOTO_TOO_LARGE`, 409 `TOO_MANY_PHOTOS` |
| `DELETE …/{id}/photos/{photoId}` | Removes the photo and deletes its file; the appearance and portrait are redone from the rest (cleared when none are left). 404 `PHOTO_NOT_FOUND` |
| `POST …/{id}/likeness/refresh` | Run the appearance and portrait again from the current photos |

While `purchasing` is on, these cost AI credits (`config/aiCredits`): adding or removing a photo (`photo_change`), a likeness refresh (`likeness_refresh`), a drawn avatar (`avatar_redraw`; a photo used as it is costs nothing), the dance (`dance`) and a new character (`character_create`; a repeat of the same key is not charged). While `purchasing` is on for the family: 402 `PLAN_FEATURE` (`details.feature: 'feature_dancing_avatar'`) on the dance when the family's plan lacks the dancing avatar (a new avatar then stays still); 402 `ENTITLEMENT_LIMIT` (`details.component: 'ai_credit'`, `remaining`, `needed`) without enough AI credits, 429 `AI_SAFETY_CAP` (`details.window`, `limit`) past the family's safety cap.

| `POST /api/characters/{id}/keep` | `{ keep: boolean }`: the child's answer to "Keep {name} as a friend?" at the end of the story that made the character. Allowed in child mode for that story's child (403 `PERSONA_SCOPE_MISMATCH` otherwise). Kept: the character comes back in that child's stories; declined or never answered: it stays in that story only. Answers once; a later call returns the first answer `{ id, keep }`. 409 `NOT_FROM_A_STORY`, `STORY_NOT_COMPLETE`; 404 `CHARACTER_NOT_FOUND` |
| `POST /api/children/{id}/likeness/animate` | Make the dance (`likeness.animate`) again from the current avatar, which is kept. Children only. 409 `NO_AVATAR`; 402 `PLAN_FEATURE` without a paid plan while `purchasing` is on |
| `GET /api/children/{id}/waiting-animations` | What plays while the next question is written: `WaitingAnimations` `{ childId, choices[] ({ id, kind: 'own' \| 'library', name, url, isDefault }), selectedId, playing ({ id, url } or null), ownLocked }`. The library's active animations, plus the child's own dance when they have one and the family's plan includes it. `playing` is the pick if still offered, else their own dance, else the default. The play view shows it |
| `PUT /api/children/{id}/waiting-animations` | Body `{ id }`: a library id, `own`, or null for the default. Response as GET. 402 `PLAN_FEATURE` for `own` without a paid plan; 404 `ANIMATION_NOT_FOUND` |
| `POST …/{id}/avatar` | `{ source: 'portrait' \| 'description' \| 'photo', photoId? }`: a new avatar (UI only). 409 `NO_PORTRAIT` |
| `PATCH /api/admin/{children\|characters}/{id}` | `{ ownerUid }`: move to another family (admin) |
| `GET /api/admin/{children\|characters}?ownerUid=` | One family's children or characters (`PersonView[]`, not deleted), by name (admin; the view-as-parent page) |

The likeness jobs (`likeness.describe`, `likeness.portrait`, `likeness.avatar`, `likeness.animate`) are
described in `SYSTEM_DESIGN.md` §5. The old photo, avatar and description routes (`/api/children/photos`,
`/api/characters/photos`, `/api/regenerate-image-description`, `/api/generateAvatar`,
`/api/generateAvatar/animation`, `/api/generateCharacterAvatar`) were removed in 5.7b.

---

## Ask Routes

A child who has run out of stories or books asks a grown-up for more (`src/server/asks/asks.ts`). The
child never sees a price. Asks are stored in `asks/{ownerUid}_{childId}_{kind}` (server only).

### POST `/api/asks`

**Auth**: `user`. In child mode only for the active child (403 `PERSONA_SCOPE_MISMATCH`).

**Request Body**: `{ "childId": "…", "kind": "stories" | "books" }`

**Response** (200 OK): `{ "ok": true, "data": AskView }`, `{ kind, status, left }`: `status` is `open` (a
grown-up has been asked; asking again changes nothing), `declined` (the parent said "Not now" less than a day
ago: "Maybe another day") or `not_needed` (`left` > 0; nothing is stored). After a day a declined ask opens again.

When an ask opens (not when the child taps again while it is open) the parent gets one email, unless they
switched `asks` off (`GET`/`PUT /api/user/email-prefs`).

**Errors**: 400 body; 404 `CHILD_NOT_FOUND`.

### POST `/api/asks/[askId]/decline`

"Not now" from the parent home. **Auth**: `user`, owner only; refused in child mode (403 `PARENT_ONLY`).

**Response** (200 OK): `{ "ok": true, "data": { "askId": "…", "status": "declined" } }`

**Errors**: 404 `ASK_NOT_FOUND`.

---

## Share Routes

### GET `/api/shares/[shareId]`

A Book the parent shared with a link (`/share/{shareId}`), read-only. **Auth**: `public` (no sign-in).
The link lives on the Book (`books.share.id`, made by `POST /api/books/[bookId]/share`); turning it off
clears it, and the link then answers 404.

**Response** (200 OK): `{ "ok": true, "data": SharedBookView }`:
```json
{ "title": "The Gate",
  "pages": [ { "pageNumber": 1, "kind": "cover", "storyPage": null, "artUrl": "https://…", "text": null, "narrationUrl": null },
             { "pageNumber": 3, "kind": "story", "storyPage": 1, "artUrl": "https://…", "text": "Once upon a time…", "narrationUrl": "https://…" } ] }
```
Only the covers and story pages, in page order. Nothing about the family (no child, owner or ids
beyond the page numbers).

**Errors**: 404 `SHARE_NOT_FOUND` (malformed, unknown or turned-off link).

---

## Story Creation Routes

A child and the AI create a **Story** in one of five creation modes, behind one interface and these
routes (slices 5.3 and 5.4; [`creation.md`](architecture/target/creation.md),
[`5.3-creation-server.md`](architecture/target/slices/5.3-creation-server.md),
[`5.4-creation-clients.md`](architecture/target/slices/5.4-creation-clients.md)). The web app, the
kids PWA and the mobile app all use them; the mode-specific routes of the retired flows are deleted.

| Mode id | Mode | Today's generator |
|---------|------|-------------------|
| `wizard` | Story Wizard: four multiple-choice questions, then the whole story | `wizard` |
| `freeplay` | Free Play: open conversation (choices or typed answers) | `gemini3` |
| `guided` | Guided Story: phased questions, A–C plus M "tell me more" | `gemini4` |
| `friends` | Fun with my friends: pick companions → scenario → synopsis → story | `friends` |
| `adventure` | Choose Your Adventure: StoryType arc beats (A–C), then three endings | `beat` |

**Client usage** (slice 5.4):

0. `GET /api/creation-modes` lists the modes to offer (kid-safe names, one `recommended`).
1. `POST /api/stories` with the child, the mode and a key made once per tap. The response carries
   the first **turn** (the mode's prompt and options).
2. For each answer, `POST /api/stories/{storyId}/turns` with the input and a new key; the response
   carries the reply turn. Show `promptDisplay` and each option's `display` (names resolved); send
   back option ids. `expects` says which input the prompt wants.
3. When a reply's `kind` is `done` the Story is `finishing`; watch `stories/{storyId}` (or poll
   `GET /api/stories/{storyId}`) until it is `complete` (title, synopsis) and then make a Book with
   `POST /api/books`.
4. The web app reads `stories/{storyId}` and `stories/{storyId}/turns` (filter on
   `ownerUid == uid`) with listeners while playing; mobile reads `GET /api/stories/{storyId}`. Nobody
   writes them from a client (rules). Lists and readers use `GET /api/stories?childId=…`.

Common to all of them:

- `withRoute({ auth: 'user' })`: `Authorization: Bearer <Firebase ID token>`; 401 `UNAUTHENTICATED`.
- Ownership: the child / Story must be the caller's (`ownerUid`);
  admins and writers are exempt. Not the owner → 403 `FORBIDDEN`. A child-persona cookie for another
  child → 403 `PERSONA_SCOPE_MISMATCH`.
- Envelope `{ "ok": true, "data": … }` / `{ "ok": false, "error": { "code", "message", "details"? } }`.
- A model failure is 503 `AI_UNAVAILABLE` / `AI_BAD_OUTPUT`: nothing was recorded; repeat the same
  request (same key).

**Turn** (as returned, and as stored in `stories/{storyId}/turns/{index}`):
```json
{
  "index": 2, "kind": "prompt",
  "prompt": "Where does [[cast:c1]] go?", "promptDisplay": "Where does Emma go?",
  "options": [{ "id": "A", "text": "To [[cast:ch1]]'s house", "display": "To Rex's house", "preselected": false,
                "picture": { "kind": "cast", "castId": "ch1", "avatarUrl": "https://…" } }],
  "expects": "choice", "acceptsText": true, "progress": { "step": 2, "of": 4 }, "addedCast": [],
  "introducedCast": [],
  "narration": { "voiceId": "…", "promptUrl": "https://…/prompt-….mp3", "optionUrls": { "A": "https://…/option-A-….mp3" } }
}
```
`kind` is `prompt` or `done` for replies. `expects`: `choice` (send `optionId`), `text` (free text),
`castPick` (send castIds; `preselected` marks the mode's proposal). `acceptsText`: the child may also
send `{ kind: 'text' }` instead of a choice ("something else…"); clients show a text box when it is
true. Every mode sets it: freeplay and guided on every prompt, wizard on every question, friends after
the cast step (a typed adventure or story idea is used as the chosen one), adventure on beats and
endings (the story-type pick stays a choice). Typed text is redacted for personal details before the
mode sees it. `addedCast`: castIds that joined
the Story's cast with this turn (an AI-introduced character is created in `characters` with
`origin: 'story'`). `introducedCast`: the characters this turn created (a subset of `addedCast`);
clients introduce each one (name, avatar, description) before showing the prompt.
`options[].picture`: what a child who cannot read tells the choices apart by, chosen on the server:
`{ kind: 'cast', castId, avatarUrl }` (the first cast member the option names, never the hero;
`avatarUrl` null until drawn), `{ kind: 'icon', icon }` (one of `TurnIconKey` in
`@storypic/shared-types`), or null (the client shows only the card's colour and shape).
`narration`: the prompt and each option read aloud in the child's narrator voice while the parent has
turned on spoken story choices for the child (`spokenTurns`, off by default), made with the turn so it
plays at once; null when it is off. A
clip that could not be made is null and the client reads those words with the device's voice.
Turn narration spends no AI credits; each turn still counts toward the safety cap (429 `AI_SAFETY_CAP`).

### POST `/api/stories`

Start creating a Story.

**Request Body**:
```json
{ "childId": "c1", "modeId": "friends", "castIds": ["ch1"], "idempotencyKey": "5f0e…" }
```

| Field | Required | Notes |
|-------|----------|-------|
| `childId` | yes | One of the caller's children (not soft-deleted); else 404 `CHILD_NOT_FOUND` |
| `modeId` | yes | `wizard`, `freeplay`, `guided`, `friends` or `adventure` (else 400). The mode's config must exist (404 `MODE_NOT_FOUND`), be `live` (403 `MODE_NOT_LIVE`; admins and writers may use drafts) and, under a child persona, be `enabledForKids` (403 `MODE_NOT_FOR_KIDS`) |
| `castIds` | no | Family members joining the hero at setup: the owner's children or characters (family-wide or this child's); else 400 `CAST_NOT_FOUND` |
| `storyTypeId` | no | `adventure` only (400 otherwise): skip the story-type question. A live `storyTypes` id, else 404 `STORY_TYPE_NOT_FOUND` |
| `idempotencyKey` | **yes** | 8–128 chars, one per tap. A repeat returns the same Story and first turn (200, `created: false`); reusing it for another child or mode → 409 `IDEMPOTENCY_KEY_REUSED` |

Checks the `story_allowance` is available (402 `ENTITLEMENT_LIMIT`, `details.remaining`) **before**
creating anything; the allowance is consumed only when the Story completes (`story.finish`). While
`purchasing` is on, the child must be active: 409 `CHILD_PAUSED` for a paused child, 409 `CHILD_LIMIT`
while the family has more active children than `child_slots` (the parent pauses one first). Starting a
story counts towards the family's AI safety cap (429 `AI_SAFETY_CAP`), and so does every turn
(`POST /api/stories/{id}/turns`), a new Book (`POST /api/books`) and a page retry.

**Response** (201 Created, or 200 OK for a repeated key):
```json
{ "ok": true, "data": { "storyId": "st_…", "status": "creating", "created": true, "turn": { "index": 0, "kind": "prompt", … } } }
```

### POST `/api/stories/[storyId]/turns`

The child's input to a Story that is `creating`.

**Request Body**:
```json
{ "input": { "kind": "choice", "optionId": "B" }, "idempotencyKey": "9a1c…" }
```
`input` is one of `{ "kind": "choice", "optionId" }`, `{ "kind": "text", "text" }` (1–2000 chars),
`{ "kind": "castPick", "castIds": [...] }`. `idempotencyKey` (required, 8–128 chars) is one per child
action.

Personal details in typed text (emails, phone numbers, postcodes, street addresses, a school named as
the child's) are replaced by `[private detail]` before the mode sees the input and before the turn is
stored, so the stored `input.text` and `inputDisplay` are the redacted words.

Records the input and the mode's reply as two turns, with any cast changes, in one transaction. When
the reply is `done`: the Story gets `text`, moves to `finishing`, and the `story.finish` job is
enqueued (title, synopsis, then `complete` with one `story_allowance` consumed).

**Response** (201 Created, or 200 OK with the recorded reply for a repeated key):
```json
{ "ok": true, "data": { "storyId": "st_…", "status": "creating", "created": true, "turn": { "index": 4, "kind": "prompt", … } } }
```

**Errors**: 400 `INPUT_NOT_EXPECTED` (an option that is not on offer, a castPick the prompt does not
take, someone outside the family); 404 story not found; 409 `STORY_NOT_CREATING`; 409
`TURN_CONFLICT` (another turn is being processed or was recorded first — reload the turns); 409
`TURN_IN_PROGRESS` (this key is still being processed — repeat it shortly); 503 as above.

### POST `/api/stories/[storyId]/hide`

The child's ✕: put away a Story being made (`creating`) or one that got stuck (`failed`). Sets
`hiddenAt` and keeps the status, so the Story leaves `GET /api/stories` and the child's counts until a
grown-up unhides it. Turns on a hidden Story are refused. Idempotent. Nothing is charged.

**Response** (200 OK): `{ "ok": true, "data": { "storyId": "st_…", "hidden": true } }`

**Errors**: 404 story not found; 409 `STORY_NOT_HIDEABLE` (finishing or complete).

### POST `/api/stories/[storyId]/unhide`

A grown-up gives a hidden Story back: `hiddenAt` → null, and the child carries on where they stopped.

**Response** (200 OK): `{ "ok": true, "data": { "storyId": "st_…", "hidden": false } }`

**Errors**: 403 `PARENT_ONLY` (a child-mode persona is active); 404 story not found.

### DELETE `/api/stories/[storyId]`

A grown-up deletes an unfinished Story (`creating` or `failed`), hidden or not: the Story, its turns,
their spoken clips in Storage, and the characters it made that the child did not keep.

**Response** (200 OK): `{ "ok": true, "data": { "storyId": "st_…", "deleted": true } }`

**Errors**: 403 `PARENT_ONLY`; 404 story not found; 409 `STORY_HAS_BOOK` (finishing or complete: a
finished Story is kept with its book).

### GET `/api/stories/hidden`

The Stories one child put away, newest first: `StoryView` plus `hiddenAt` (ISO string). For the
parent's "Stories {name} put away" page (`/parent/children/{childId}/hidden`).

**Query Parameters**: `childId` (required; 400 `INVALID_QUERY` without it).

**Response** (200 OK): `{ "ok": true, "data": { "stories": [ { …StoryView, "hiddenAt": "2026-12-23T…" } ] } }`

**Errors**: 403 `PARENT_ONLY`; 404 `CHILD_NOT_FOUND`; 403 not the caller's child.

### POST `/api/stories/[storyId]/finish`

Finish again after `story.finish` failed: `failed` → `finishing` with a new job. For a Story that
is `finishing`, re-dispatches its current job if that job is still `queued` (its dispatch was lost),
with no new job or run; clients call it every 45 s while a Story is finishing. Idempotent for a
`complete` Story (returns its status).

**Response** (200 OK): `{ "ok": true, "data": { "storyId": "st_…", "status": "finishing" } }`

**Errors**: 409 `STORY_NOT_FAILED` (`creating`).

---

### GET `/api/creation-modes`

The ways a child can make a story: modes that are `live` and `enabledForKids`, in display order,
presented kid-safely (model names scrubbed; `kidFriendlyName` / `kidFriendlyDescription` overrides),
exactly one `recommended` (the configured one when offered, else the wizard, else the first), and a
`guide` for the child: `about` (what this way of making a story is for) and `howTo` (how to get the
best story from it), from `storyGenerators.childGuide`, field by field falling back to each built-in
mode's default (`DEFAULT_CHILD_GUIDES`), model names scrubbed; null when neither exists. The
chooser is a child surface on every client, so every client gets the same list for a child. Replaces
`GET /api/kids-generators`.

**Query Parameters**: `childId` (optional): the caller's child (persona scope applies; 404
`CHILD_NOT_FOUND`, 403 not the caller's). With it, the list is for the child's age (from
`dateOfBirth`): a mode is left out when the age is outside its `ageFrom`–`ageTo`, and the first mode
whose `recommendFrom`–`recommendTo` holds the age is `recommended` and listed first (else the
configured recommendation as without a child); a mode with `listSecond` (adventure by default) comes
straight after it. A child with no date of birth gets every mode. The
bands are `storyGenerators` fields with per-mode defaults (`src/lib/creation-mode-ages.ts`).

**Response** (200 OK):
```json
{ "ok": true, "data": { "modes": [
  { "modeId": "wizard", "name": "Story Wizard", "description": "Answer four quick questions…",
    "icon": "Wand2", "gradient": "bg-gradient-to-br from-amber-400 to-orange-500", "darkGradient": null,
    "loadingMessage": "Summoning the Story Wizard...", "recommended": true,
    "guide": { "about": "For a quick story when you want to make one fast.",
               "howTo": "Tap the answer you like best each time. There are no wrong answers!" } }
] } }
```

### `/api/admin/waiting-animations` (admin)

The ready-made waiting animations. Each answers the whole list (`WaitingAnimationAdminView[]`: `id`, `name`, `url` (null until ready), `contentType`, `isDefault`, `active`, `order`, `source`, `status` (`ready` \| `generating` \| `failed`), `prompt`, `stillUrl`, `error`).

- `GET /api/admin/waiting-animations`: the list, in order.
- `POST /api/admin/waiting-animations`: body `{ name, dataUrl }` (MP4, WebM, GIF, WebP or PNG as a base64 data URL, at most 10 MB). The first becomes the default. 400 `INVALID_FILE`, `INVALID_FILE_TYPE`, `FILE_TOO_LARGE`.
- `POST /api/admin/waiting-animations/generate`: body `{ name, prompt }` (prompt 3–500 characters, describing a character). Adds it as `generating` and queues `waitingAnimation.make`: the character is drawn (image model, `likeness.avatar` purpose), then animated with the dance video model (`likeness.animate`), checked every 30 s up to ~15 min. It becomes `ready` (and the default if there is none) or `failed` with `error`. Parents never see it before it is ready.
- `PATCH /api/admin/waiting-animations/{id}`: `{ name?, active?, order?, isDefault?: true }`; one default at a time. 409 `DEFAULT_ANIMATION` when switching the default off; 409 `ANIMATION_NOT_READY` when making one that is not ready the default or switching it on.
- `DELETE /api/admin/waiting-animations/{id}`: 409 `DEFAULT_ANIMATION` for the default.

### GET `/api/answer-animations`

The animations the play view runs when a child picks a choice (web child shell and kids PWA): the
options not picked leave one by one, each with a random `exit` animation and its sound, then the
prompt leaves, then the picked option plays the `selection` animation, while the turn is sent.
Active `answerAnimations` docs only (edited at `/admin/answer-animations`), exits in admin `order`,
the first active selection; cached for 60 s per server instance. Empty when none are configured
(the play view then moves straight on).

**Auth**: signed-in user.

**Response** (200 OK):
```json
{ "ok": true, "data": {
  "exit": [ { "id": "exit-slide-left", "cssAnimationName": "exitSlideLeft",
              "cssKeyframes": "@keyframes exitSlideLeft { … }", "durationMs": 500,
              "easing": "ease-out", "soundUrl": "https://…/whoosh.mp3" } ],
  "selection": { "id": "selection-celebrate", "cssAnimationName": "selectionCelebrate", "…": "…", "soundUrl": null }
} }
```

### GET `/api/stories`

The child's Stories, newest first; hidden ones (put away with the ✕) are left out. Every text is rendered with names on
the server; `status` is the server's (`creating`, `finishing`, `complete`, `failed`).

**Query Parameters**: `childId` (required; 400 `INVALID_QUERY` without it).

**Errors**: 404 `CHILD_NOT_FOUND` (missing or soft-deleted child), 403 not the caller's child,
403 `PERSONA_SCOPE_MISMATCH`.

**Response** (200 OK):
```json
{ "ok": true, "data": { "stories": [ {
  "id": "st_…", "childId": "c1", "modeId": "wizard", "storyTypeId": null, "status": "complete",
  "title": "Emma's Big Day", "synopsis": "Emma has a wonderful adventure.",
  "text": "Once upon a time, Emma woke up early…",
  "cast": [{ "castId": "c1", "kind": "child", "role": "hero", "displayName": "Emma", "avatarUrl": "https://…", "description": null }],
  "pages": ["Once upon a time, Emma woke up early…", "…"],
  "turnCount": 9, "error": null,
  "createdAt": "2026-10-29T12:00:00.000Z", "updatedAt": "…", "completedAt": "…"
} ] } }
```
`pages` is `text` as the reader shows it: one paragraph a page, a paragraph longer than 420
characters split at sentence ends; empty while `text` is null. Every client pages a Story from it.
`title`, `synopsis` and `text` are null until `story.finish` has run (`text` is set when the mode
finishes). A title the model proposed with a cast token is resolved too.

### GET `/api/stories/[storyId]/music`

The background music to loop while the Story is being made (`status: 'creating'`). The track is the
Story's StoryType music (`storyTypes/{id}.backgroundMusic.audioUrl`, adventure) or else its mode's
(`storyGenerators/{sourceId}.backgroundMusic.audioUrl`), else a default: the track of a live
StoryType that has one, picked by the Story's id so a Story keeps the same track (`source:
"default"`). Tracks are made by the admin music tools
(`POST /api/music/generate`, `POST /api/music/generate-generator`, ElevenLabs). `musicEnabled` is the
child's preference (default true), changed with `PATCH /api/children/{id}` `{ musicEnabled }`.

**Authentication**: user; owner of the Story; persona scope applies.

**Errors**: 404 `STORY_NOT_FOUND`, 403 not the caller's Story.

**Response** (200 OK):
```json
{ "ok": true, "data": { "audioUrl": "https://firebasestorage.googleapis.com/…/background-music.mp3", "source": "mode", "musicEnabled": true } }
```
`audioUrl` is null (and `source` null) only when no live StoryType has music either.

### GET `/api/admin/stories`

One family's Stories across all its children (admin only; the view-as-parent page). Same
`StoryView` shape and order as `GET /api/stories`: newest first, hidden ones left out, documents
from the retired flows (no `schemaVersion: 2`) left out. The client groups them by `childId`.

**Authentication**: admin (`isAdmin` claim). 401 without a token, 403 for a non-admin.

**Query Parameters**: `ownerUid` (required; 400 `OWNER_REQUIRED` without it).

**Response** (200 OK): `{ "ok": true, "data": { "stories": [ StoryView, … ] } }`. An owner with no
Stories answers an empty list.

**Client**: `api.stories.adminList(ownerUid)`.

### GET `/api/stories/[storyId]`

One of the caller's Stories (owner and persona scope checked) and its turns in order, as the play
screens need them (mobile plays through this; the web app uses listeners). Turns carry only the
display words, never the token text.

**Errors**: 404 `STORY_NOT_FOUND` (missing, or a document that is not a Story), 403 not the owner,
403 `PERSONA_SCOPE_MISMATCH`.

**Response** (200 OK):
```json
{ "ok": true, "data": {
  "story": { "id": "st_…", "status": "creating", "title": null, "text": null, "cast": [ … ], "…": "as in the list" },
  "turns": [
    { "index": 0, "role": "ai", "kind": "prompt", "promptDisplay": "Where should the story happen?",
      "options": [{ "id": "A", "display": "In a castle", "preselected": false, "picture": { "kind": "icon", "icon": "castle" } }],
      "expects": "choice", "progress": { "step": 1, "of": 4 }, "inputDisplay": null, "addedCast": [], "introducedCast": [],
      "narration": { "voiceId": "…", "promptUrl": "https://…", "optionUrls": { "A": "https://…" } } },
    { "index": 1, "role": "child", "kind": "input", "promptDisplay": null, "options": null,
      "expects": null, "progress": null, "inputDisplay": "In a castle", "addedCast": [], "introducedCast": [], "narration": null }
  ]
} }
```

`story.newFriends` lists the characters this story made that the child has not answered "Keep as a
friend?" for: `[{ id, displayName, avatarUrl }]`, at most three, in the order they joined, and empty
until the Story is `complete`. The play screens ask about each, then go on to the book.

**Renaming**: there is no rename route; a Story's title comes from its mode or `story.finish`.

---

## Manuscript and Book Routes

The Story → Manuscript → Book pipeline (slices 5.1 and 5.2;
[`5.1-book-server.md`](architecture/target/slices/5.1-book-server.md),
[`5.2-book-clients.md`](architecture/target/slices/5.2-book-clients.md)). The only way to make a book:
the web app and the kids PWA call `POST /api/books`; the mobile app does not make books for now.

**Client usage** (web, kids PWA):

1. The child picks a Form (`GET /api/storyOutputTypes`) and a Style (`GET /api/book-styles?childId=`) once the
   story is finished. The client calls `POST /api/books` with `{ storyId, formId, styleId,
   idempotencyKey }`, making the key once per choice (`crypto.randomUUID()`, kept for that choice so a
   double tap or a retry repeats it). Length and density, when not given, follow the child's age (from 7: text-led, fewer pages), else the Form's default.
2. It then only watches Firestore (`src/hooks/use-books.ts`): `books/{bookId}` for `status` and the
   `art` rollup, `manuscripts/{manuscriptId}` for pagination, and the pages of both for the reader.
   List queries filter on `ownerUid == uid` (the rules require it). Closing the page changes nothing.
3. A parent (PIN guard) retries a failed picture with `POST …/pages/{n}/retry`, changes words with
   `PUT …/pages/{n}/words`, says "Looks good" with `POST …/check`, then may share it (`POST …/share`)
   and print it: `PUT …/layout` (print copies of the pictures) and `POST /api/orders`, which locks the
   Book. Cancelling the order frees it again when no other order stands on it.

Common to all five:

- Built on `withRoute({ auth: 'user' })`: `Authorization: Bearer <Firebase ID token>`; 401
  `UNAUTHENTICATED` without one.
- Ownership: the caller must own the story / manuscript / book (`ownerUid`; for today's stories,
  `stories.parentUid`); admins and writers are exempt. Not the owner → 403 `FORBIDDEN`. A child
  persona cookie for another child → 403 `PERSONA_SCOPE_MISMATCH`.
- Envelope: `{ "ok": true, "data": … }` / `{ "ok": false, "error": { "code", "message", "details"? } }`.
  Invalid JSON or body → 400 `INVALID_JSON` / `INVALID_BODY`.
- Reads: clients read `manuscripts/{id}` (+ `/pages`), `books/{id}` (+ `/pages`, `/castSheets`) and
  `jobs` (filtered on `ownerUid`) directly from Firestore for live progress (ADR-0005). There are no
  GET routes for them yet.
- Work happens in jobs (Cloud Tasks → `POST /api/internal/jobs/run`), never in these requests.

### POST `/api/manuscripts`

Create (or reuse) the Manuscript for a story in a Form: the words split into story pages with scene
notes, plus narration per page.

**Request Body**:
```json
{ "storyId": "abc", "formId": "picture_book_standard_v1", "length": 16, "density": "balanced" }
```

| Field | Required | Notes |
|-------|----------|-------|
| `storyId` | yes | A `stories/{storyId}`: a Story made by `POST /api/stories` must be `complete`; a legacy story must have `storyText` and `childId` (else 409 `STORY_NOT_READY`) |
| `formId` | yes | A `storyOutputTypes` id with status `live` (admins may use drafts); else 404 `FORM_NOT_FOUND` |
| `length` | no | Story pages. Picture books: 12, 16 or 24; other Forms: their one length. Default: from the child's age (from 7, the count nearest the story's words per page for that age, never above the Form's default), else the Form's. Else 400 `INVALID_LENGTH` |
| `density` | no | `picture-led`, `balanced` or `text-led` (as the Form allows). Default: from the child's age (`text-led` from 7, where allowed), else the Form's. Else 400 `INVALID_DENSITY` |

**Idempotent** per (story, form, length, density): the id is derived from them, so a repeat returns
the same Manuscript. A Manuscript that `failed` is paginated again.

**Response** (201 Created, or 200 OK when it already existed):
```json
{ "ok": true, "data": { "manuscriptId": "ms_…", "status": "paginating", "created": true } }
```
`status` is `paginating`, `ready` or (never returned on create) `failed`. Pagination runs as the
`manuscript.paginate` job; on `ready` one `manuscript.narrate` job per page writes `narrationUrl`.

### POST `/api/books`

Create a Book: a Manuscript drawn in a Style, optionally with a print Layout. Charges one
`storybook_allowance` (child pool first, then family) in the same transaction that creates the Book.

**Request Body** — either an existing Manuscript:
```json
{ "manuscriptId": "ms_…", "styleId": "watercolour", "layoutId": "square-8in", "idempotencyKey": "7b0c…" }
```
or a story and Form (the child-facing flow: the child picks Form and Style; the Manuscript is created
or reused with the Form's defaults unless `length`/`density` are given):
```json
{ "storyId": "abc", "formId": "picture_book_standard_v1", "styleId": "watercolour" }
```

| Field | Required | Notes |
|-------|----------|-------|
| `manuscriptId` | one of | Must not be `failed` (409 `MANUSCRIPT_FAILED`) |
| `storyId` + `formId` | one of | As for `POST /api/manuscripts`; `length`, `density` optional |
| `styleId` | yes | An `imageStyles` id, or a `personalStyles` id (`ps_…`) of the Book's own family; else 404 `STYLE_NOT_FOUND` (another family's personal Style answers the same). A personal Style that is not `ready`: 409 `STYLE_NOT_READY`, `STYLE_SUSPENDED` or `STYLE_DELETED` |
| `layoutId` | no | A `printLayouts` id; must fit the length (page rules) else 400 `LAYOUT_INCOMPATIBLE`; 404 `LAYOUT_NOT_FOUND`. Omit for a screen Book |
| `idempotencyKey` | **yes** | 8–128 chars, one per user action (a missing key is 400, so a double tap cannot create and charge two Books). Repeating it returns the same Book (200, `created: false`) without charging again; reusing it for another story → 409 `IDEMPOTENCY_KEY_REUSED` |

**Response** (201 Created, or 200 OK for a repeated `idempotencyKey`):
```json
{ "ok": true, "data": { "bookId": "…", "manuscriptId": "ms_…", "status": "illustrating", "created": true } }
```

**Errors**: 402 `ENTITLEMENT_LIMIT` (`details.remaining`) when no allowance is left; 404 story not
found; 400/403/404/409 as above.

The Book gets pages `1` (cover) and `2…length+1` (story pages); `art: { total: length + 1, done: 0,
failed: 0 }`. Jobs: cast sheets (`book.castSheet`, one per cast member) start now if the Manuscript is
`ready`, otherwise when pagination finishes; then page art (`book.pageArt`, one per page). The Book
ends `ready` (all art), `partial` (some pages failed after retries) or `failed` (none).

### GET `/api/books`

The caller's Books, newest first. **Auth**: `user`. Server-first: filtering, sorting and the `isReady`
flag are computed on the server (a thin client — the mobile app — renders the list without its own
Firestore access). Admin/writer principals see the Book they ask for across families, same as the
ownership guard.

**Query**: `?childId=` and/or `?storyId=` to narrow to one child or one story (both optional).

**Response** (200 OK): `{ "ok": true, "data": BookListItem[] }`, each:
```json
{ "id": "bk_…", "storyId": "st_…", "childId": "ch_…", "styleId": "watercolour", "status": "illustrating",
  "title": "The Gate", "coverUrl": "https://…", "art": { "total": 25, "done": 12, "failed": 0 }, "isReady": false,
  "checked": false, "createdAt": "2026-11-04T…Z", "updatedAt": "2026-11-04T…Z" }
```
`title` comes from the Book's Manuscript; `isReady` is true for `ready`/`partial`/`locked`; `checked` is
true once the parent said "Looks good" (`POST /api/books/{id}/check`); `coverUrl` is the cover
picture once drawn, else null.

### GET `/api/books/[bookId]`

One of the caller's Books in full. **Auth**: `user`; owner and child-persona scope are enforced
(403 `PERSONA_SCOPE_MISMATCH` on a persona mismatch; absent/invalid persona cookie = legacy). 404 when
the Book does not exist. The mobile app lists with `GET /api/books` and reads one here.

**Response** (200 OK): `{ "ok": true, "data": BookReadView }`:
```json
{ "id": "bk_…", "storyId": "st_…", "childId": "ch_…", "styleId": "watercolour", "layoutId": null,
  "status": "illustrating", "title": "The Gate", "art": { "total": 25, "done": 12, "failed": 0 },
  "isReady": false, "checked": false,
  "pages": [ { "pageNumber": 1, "kind": "cover", "artUrl": "https://…", "text": null, "narrationUrl": null },
             { "pageNumber": 2, "kind": "story", "artUrl": null, "text": "Once upon a time…", "narrationUrl": "https://…" } ],
  "progress": { "stage": "characters", "done": 1, "total": 3, "percent": 15 },
  "createdAt": "2026-11-04T…Z", "updatedAt": "2026-11-04T…Z" }
```
Each page joins its picture (`artUrl`) to its words (`text`, display names already resolved) and
narration. `progress` is the live making-of stage computed on the server — `writing` (pagination) →
`characters` (cast sheets, `done`/`total` sheets) → `pages` (page art, `done`/`total` pictures) — with
a monotonic `percent`, so a client shows "Drawing the characters…" / "page N of M" without reading
`book.art` (which the server writes only at the end).

### POST `/api/books/[bookId]/pages/[pageNumber]/retry`

Draw again a page whose picture failed. Starts a new job (new idempotency key per retry); the Book
returns to `illustrating` and is rolled up again when the page finishes.

**Request Body**: none.

**Response** (200 OK):
```json
{ "ok": true, "data": { "bookId": "…", "pageNumber": 4, "status": "illustrating" } }
```

**Errors**: 400 `INVALID_PAGE` (not a positive integer); 404 book or page not found (or a page
without art); 409 `PAGE_NOT_FAILED` (the page has art or is still being drawn); 409 `BOOK_LOCKED`;
409 `STYLE_NOT_READY` / `STYLE_SUSPENDED` / `STYLE_DELETED` (the Book's personal Style can no longer be drawn from).

### PUT `/api/books/[bookId]/pages/[pageNumber]/words`

The parent changes the words on one story page (`pageNumber` is the Book's page number, as
`GET /api/books/[bookId]` lists it). The words belong to the Manuscript, so every Book made from it
shows them. The page's narration is cleared and a new `manuscript.narrate` job reads the new words,
with the cast's names read as pronounced. **Auth**: `user`, owner only; refused in child mode.

**Request Body**: `{ "text": "Emma and Rex dance in the rain." }` (trimmed; at most 1,200 characters).

**Response** (200 OK): `{ "ok": true, "data": { "bookId": "…", "pageNumber": 4, "text": "Emma and Rex dance in the rain." } }`

**Errors**: 400 `INVALID_PAGE`, `WORDS_REQUIRED`, `WORDS_TOO_LONG`; 403 `PARENT_ONLY` (child mode);
404 `PAGE_NOT_FOUND` (not a story page); 409 `BOOK_NOT_FINISHED`; 409 `BOOK_LOCKED` (this Book or
another made from the same Manuscript is locked for print).

### POST `/api/books/[bookId]/check`

"Looks good": the parent has read the finished Book. Sets `books.checkedAt` and `checkedBy` once
(idempotent), which opens Share. **Auth**: `user`, owner only; refused in child mode.

**Response** (200 OK): `{ "ok": true, "data": { "bookId": "…", "checked": true } }`

**Errors**: 403 `PARENT_ONLY`; 409 `BOOK_NOT_FINISHED` (not `ready`, `partial` or `locked`).

### POST `/api/books/[bookId]/share`

The checked Book's private, read-only link. Made once; the same link comes back until it is turned
off. **Auth**: `user`, owner only; refused in child mode.

**Response** (200 OK): `{ "ok": true, "data": { "bookId": "…", "shareId": "…", "path": "/share/…" } }`

**Errors**: 403 `PARENT_ONLY`; 409 `BOOK_NOT_CHECKED`.

### DELETE `/api/books/[bookId]/share`

Turn the link off (`books.share` cleared): it stops working for everyone. Sharing again makes a new
link. **Auth**: `user`, owner only; refused in child mode.

**Response** (200 OK): `{ "ok": true, "data": { "bookId": "…", "shared": false } }`

Every `GET /api/books/[bookId]` page also carries `inReader` (true for the covers and story pages;
the `title` and `end` pages are typeset for print and not shown on screen).

### PUT `/api/books/[bookId]/layout`

The parent ties a print template (`printLayouts` id, one of the Book's `print-options`) to a finished
Book, or takes it back to screen only with `null` (ADR-0011: the parent picks the Layout). **The Book's
pictures do not change.** Each picture gets a print copy at the template's picture shape (`imageBox`):
cropped when the shapes are within about 12%, otherwise extended by the image model from the picture
itself and then cropped to the exact shape (`book.preparePrint` → `book.printArt`). The Book stays
`ready` and readable throughout; `book.print` tracks the copies (`preparing` → `ready` | `partial` |
`failed`) and each page's `printArt` holds its copy. **No allowance is charged.** The same template
again does nothing while its copies are `preparing` or `ready` (`started: false`) and starts again
after `partial` or `failed`; another template replaces the copies (a stale run's work is ignored).
`null` clears them. Auth: owner (persona scope applies); the web asks for the parent PIN first.
409 `STYLE_SUSPENDED` while the Book's personal Style is paused after a report (a deleted one does
not stop printing: the Book's own pictures are all print uses).

**Request Body**: `{ "layoutId": "mixam-8x10-hardcover" }` or `{ "layoutId": null }`

**Response** (200 OK):
```json
{ "ok": true, "data": { "bookId": "bk_…", "layoutId": "mixam-8x10-hardcover", "started": true,
  "print": { "layoutId": "mixam-8x10-hardcover", "run": "…", "status": "preparing", "total": 14, "done": 0, "failed": 0 } } }
```

**Errors**: 404 `LAYOUT_NOT_FOUND`; 400 `LAYOUT_NOT_PRINT` (a screen template); 409
`LAYOUT_UNSUPPORTED` (the Book's length does not fit); 409 `BOOK_LOCKED` (an order stands on it); 409
`BOOK_NOT_FINISHED` (not `ready`: still `illustrating`, `partial` or `failed`; every picture is needed).

**Client**: `api.books.setLayout(bookId, layoutId)`.

### GET `/api/books/[bookId]/preview`

The Book as the printer will get it, in its chosen template: the interior PDF (`?part=interior`, the
default) or the cover PDF (`?part=cover`), rendered on request. The pictures are scaled down for the
screen (longest side 1,800 px, JPEG), so a whole Book stays well under the 32 MB a response may carry;
the order's print files keep full resolution. Nothing is stored and the Book is not locked. Auth: owner
(or admin).

**Response** (200 OK): `application/pdf`, `Content-Disposition: inline`, `Cache-Control: private, no-store`.

**Errors**: 400 `INVALID_PART`; 404 the Book or `LAYOUT_NOT_FOUND`; 409 `BOOK_NOT_FINISHED` (not `ready`
or `locked`); 409 `BOOK_HAS_MISSING_ART`; 409 `LAYOUT_NOT_SET` (no template chosen); 409 `PRINT_NOT_READY`
(the print copies for the template are still being made, or failed); 409 with the adapter's code when the
Book cannot be laid out in the template.

**Client**: `PrintPreviewButton` (`src/components/books/print-preview-button.tsx`) opens it in a new tab.

### GET `/api/books/[bookId]/print-options`

Print templates (`printLayouts`) this Book can be printed in: its length fits the template's page model
(title + end + story pages × `leavesPerSpread`, padded to the product's page multiple and minimum) and
maximum. Each has a retail price when an active catalogue Product links to its print product. Cheapest
first, then by name. Auth: owner (or admin).

**Response** (200 OK):
```json
{ "ok": true, "data": [
  { "layoutId": "mixam-8x10-hardcover", "name": "Mixam 8x10 Hardcover", "printProductId": "hardcover",
    "trim": { "widthIn": 8, "heightIn": 10 }, "leavesPerSpread": 2, "interiorPages": 28,
    "price": { "productId": "book-hardcover", "priceId": "…", "currency": "GBP", "amountMinor": 2499 },
    "isCurrent": false, "orderable": false }
] }
```

### POST `/api/books/[bookId]/renders`

Start a print render of the Book in a template (`book.render` job on the `render` queue). A `ready` Book is
locked here (content frozen, ADR-0010); a `locked` Book is used as it is. The job writes
`books/{id}/renders/{renderId}/{interior,cover}.pdf` (trim + bleed on every page; the cover is front,
spine when the product has one, back) and then the immutable render document. Auth: owner (or admin).

**Body**: `{ "layoutId": "…", "idempotencyKey": "8–128 chars" }` (same key → same render).

**Response**: 202 `{ "ok": true, "data": { "renderId": "rn_…", "jobId": "job_…", "status": "rendering" } }`,
or 200 with `"status": "ready"` when that render already exists.

**Errors**: 404 `LAYOUT_NOT_FOUND`; 400 `LAYOUT_NOT_PRINT`; 409 `LAYOUT_UNSUPPORTED` (the Book does not fit);
409 `BOOK_HAS_MISSING_ART` (a picture failed: retry it first); 409 `BOOK_NOT_FINISHED`.

### GET `/api/books/[bookId]/renders`

The Book's finished renders, newest first: `RenderView[]` (below). Auth: owner (or admin).

### GET `/api/books/[bookId]/renders/[renderId]`

One render. While the render document does not exist yet, its job's progress.

**Response** (200 OK):
```json
{ "ok": true, "data": { "renderId": "rn_…", "status": "ready", "layoutId": "…", "medium": "print",
  "interiorPages": 28, "spineWidthMm": 6.1,
  "files": [ { "role": "interior", "url": "https://…", "pageCount": 28 }, { "role": "cover", "url": "https://…", "pageCount": 3 } ],
  "error": null, "createdAt": "2026-11-04T…" } }
```
`status` is `rendering` (job queued or running), `ready`, or `failed` (with `error`, e.g. the Book was
unlocked before the render ran). **Errors**: 404 `RENDER_NOT_FOUND`.

---

## Order Routes (print orders, slice 5.5b)

Print orders for Books (`printOrders`, `schemaVersion: 2`). Auth: the order's owner (or an admin). Lifecycle:
`rendering → awaiting_payment → paid → [awaiting_approval] → submitting → submitted → in_production → shipped → delivered`;
`cancelled` (refunded by Stripe → `refunded`). `awaiting_approval` only while `systemConfig/orders.requireAdminApproval` is on (default).

**OrderView**: `{ id, bookId, layoutId, status, quantity, unitAmountMinor, amountMinor, currency, shippingAddress, contactEmail, timeline: [{ status, at, by, note }], payment: { method, paidAt, refundedAt }, tracking: { jobNumber, trackingUrl }, render: { status, files: [{ role, url, pageCount }], error } | null, actions: { canPay, canPayWithCredits, canCancel }, creditsAvailable, createdAt }`. `creditsAvailable` (print credits the family could spend now) is set on `GET /api/orders/[orderId]` while the order awaits payment, else null; `canPayWithCredits` is true when it covers the quantity.

### POST `/api/orders`

Order printed copies of a Book in its own template (`books.layoutId`, chosen with `PUT /api/books/[bookId]/layout`; the pictures are drawn for it). Price from the catalogue (an active Product linked to the template's print product, with its active Price; VAT and UK delivery included). Starts this order's own print render (locks a `ready` Book); the order is `rendering` until the files exist, then `awaiting_payment`.

**Body**: `{ "bookId", "layoutId", "quantity": 1–10, "shippingAddress": { "name", "line1", "line2?", "city", "state?", "postalCode", "country?": "GB" }, "contactEmail?" (default: the account email), "idempotencyKey": "8–128 chars" }`

**Response** 201: `OrderView`. Same key → the same order.

**Errors**: 400 `INVALID_ADDRESS` (UK address check), `INVALID_QUANTITY`, `INVALID_EMAIL`; 404 Book; 409 `BOOK_NOT_CHECKED` (the parent has not said "Looks good", `POST /api/books/[bookId]/check`); 409 `LAYOUT_NOT_SET` (no template chosen for the Book), `LAYOUT_MISMATCH` (another template; `details.layoutId` is the Book's), `PRINT_NOT_READY` (the print copies of the pictures are still being made, or failed; `details.status`), `LAYOUT_UNSUPPORTED`, `NO_PRICE`, `BOOK_HAS_MISSING_ART`, `BOOK_NOT_FINISHED`, `STYLE_SUSPENDED` (the Book's personal Style is paused after a report).

### GET `/api/orders`, GET `/api/orders/[orderId]`

The family's orders newest first (`OrderView[]`, without render details), or one order with its render proof links. Each order
carries `book: { title, coverUrl }`, the Book it prints as its row shows it (null in admin views).

### POST `/api/orders/[orderId]/checkout`

Create a Stripe Checkout Session for the order's published Stripe Price (`prices/{id}.stripe.{mode}.priceId` for the key's mode; order id in `client_reference_id` and metadata `{ kind: "order", orderId }`), for the family's Stripe Customer (`billingAccounts`, made on first use), with promotion codes allowed, and return `{ "url" }`. The browser returns to `/orders/{id}?paid=1`; the webhook marks the order paid.

**Errors**: 409 `ORDER_RENDERING`, `ORDER_STATE`, `STYLE_SUSPENDED`; 503 `STRIPE_NOT_CONFIGURED`, `PRICE_NOT_PUBLISHED` (the price has no Stripe Price in this mode: an admin must Publish to Stripe).

### POST `/api/orders/[orderId]/pay-with-credits`

Pay with print credits, one per copy, spent in the same transaction that marks the order paid. **Errors**: 402 `ENTITLEMENT_LIMIT` (`details.remaining`); 409 `ORDER_STATE`, `STYLE_SUSPENDED`.

### POST `/api/orders/[orderId]/cancel`

Cancel before the order goes to the printer (`rendering`, `awaiting_payment`, `paid`, `awaiting_approval`). Card payments are refunded through Stripe (the status becomes `refunded` when Stripe confirms); print credits are returned at once. Idempotent. **Errors**: 409 `ORDER_NOT_CANCELLABLE`.

### Admin: `/api/admin/orders`

Admin only. `AdminOrderView` = `OrderView` + `ownerUid`, `renderId`, `approval`, `mixam` (`orderId`, `jobNumber`, `status`, `trackingUrl`, `requestStartedAt`, `submittedAt`, `lastError`), `paymentDetail`, `nextAction` (`approve` | `retry` | `none`).

| Route | What it does |
|-------|--------------|
| GET `/api/admin/orders[?status=]` | Every v2 order, newest first |
| GET `/api/admin/orders/[orderId]` | One order |
| POST `/api/admin/orders/[orderId]/approve` | Approve a paid order waiting for approval; enqueues `order.submit` |
| POST `/api/admin/orders/[orderId]/cancel` | Body `{ note? }`. Any order not yet shipped; cancels at Mixam first when submitted (409 `MIXAM_CANCEL_FAILED`), then refunds / returns credits and emails the order's contact ("We had to cancel your order") |
| POST `/api/admin/orders/[orderId]/mark-paid` | Body `{ note }` (required, kept on the order). Audited mark-paid of an order awaiting payment |
| POST `/api/admin/orders/[orderId]/retry` | Body `{ force? }`. A new `order.submit`; `force` skips the Mixam lookup after an uncertain attempt (check Mixam first). 409 `ALREADY_SUBMITTED` |
| POST `/api/admin/orders/[orderId]/refresh` | Ask Mixam for the status and apply it, forward only |
| GET `/api/admin/orders/settings` | `{ requireAdminApproval, notifyEmails, stripeMode }` (`stripeMode`: `test`, `live`, `fake` in TEST_MODE, or null when Stripe is not configured) |
| PUT `/api/admin/orders/settings` | Body `{ requireAdminApproval?, notifyEmails? }`; writes `systemConfig/orders` |

**`order.submit` job** (queue `mixam`): claims `submitting`; marks `mixam.requestStartedAt` just before the request; a later attempt that finds the mark looks the order up at Mixam by our id before sending again and stops with `SUBMIT_UNCERTAIN` when it cannot find it; a Mixam 4xx clears the mark and stops with `MIXAM_REJECTED` (no automatic retry).

---

## Top-up Routes (purchasing phase 2)

Top-ups are products in the Top-ups set, of kind `one_time` and scope `family`, with an active GBP one-off price published to Stripe in the key's mode. Buying one adds its grants × quantity to the family's ledger as `purchase` lots that never expire. All behind the `purchasing` flag. Auth: Bearer ID token. Types in `@storypic/shared-types` (`TopUpOffers`, `TopUpOffer`, `PurchaseView`).

### GET `/api/purchases/offers`

`{ enabled, offers: TopUpOffer[] }`, in the products' sort order. `TopUpOffer`: `productId`, `name`, `description`, `grants[]` (`component`, `label`, `unit`, `quantity`), `priceId`, `amountMinor`, `currency`. `enabled` is false and `offers` empty while the flag is off for the family or Stripe is not configured.

### POST `/api/purchases`

Body `{ priceId, quantity? }` (quantity 1–10, default 1). Makes a `pending` purchase (`pu_…`) and a Stripe Checkout Session for the family's Stripe Customer (metadata `{ kind: "purchase", purchaseId }`, promotion codes allowed). Response 201 `{ purchaseId, url }`; send the browser to `url`. Checkout returns to `/parent/plan?purchase={purchaseId}`, or `/parent/plan` when cancelled.

**Errors**: 400 `INVALID_QUANTITY`; 403 `PURCHASING_OFF`; 404 `PRICE_NOT_FOUND` (not an active top-up price); 503 `STRIPE_NOT_CONFIGURED`, `PRICE_NOT_PUBLISHED`.

### GET `/api/purchases`, GET `/api/purchases/[purchaseId]`

The family's paid and refunded top-ups, newest first (Checkouts never finished are left out), or one purchase in any status (the return page asks until it is `paid`). `PurchaseView`: `id`, `productName`, `grants[]` (× quantity), `quantity`, `amountMinor` (what Stripe charged once paid), `currency`, `status` (`pending` | `paid` | `refunded`), `createdAt`, `paidAt`, `refundedAt`. **Errors**: 404 `PURCHASE_NOT_FOUND` (missing or another family's).

## Gift Routes (purchasing phase 4)

A gift is a product in the Gifts set, kind `one_time`, scope `gift`, with an active GBP one-off price published to Stripe: either months of a plan (`giftOf` + `months`) or a bundle (its own grants). Anyone may buy one, signed in or not; the buyer gets a code to pass on. Behind the `purchasing` flag (a signed-in visitor's own value, else the global one). Types in `@storypic/shared-types` (`GiftOffers`, `GiftOffer`, `GiftView`, `GiftAdminView`, `GiftRedeemed`). A family uses a code with `POST /api/gifts/redeem`.

### GET `/api/free-plan`

What a new family gets free, for the public landing page. **Auth**: none. **Response** (200 OK):
`{ "ok": true, "data": { "offer": { "stories": 1, "books": 2, "everyMonth": false, "text": "1 story and 2 picture books free" } } }`.
From the active free plan product's `story_allowance` and `storybook_allowance` grants
(`src/server/entitlements/free-offer.ts`); `everyMonth` when a grant resets `per_period`. `offer` is null when
no active free plan gives stories or books, and the page then says "Free to start".

### GET `/api/gifts/offers`

Public. `{ enabled, offers: GiftOffer[] }` in the products' sort order. `GiftOffer`: `productId`, `name`, `description`, `kind` (`plan_months` \| `bundle`), `months`, `planName`, `grants[]` (a bundle's, or the plan's monthly grants), `priceId`, `amountMinor`, `currency`. `enabled` false and `offers` empty while the flag is off or Stripe is not configured.

### POST `/api/gifts`

Public. Body `{ priceId }`. Makes a `pending` gift (`gf_…`) and a guest Stripe Checkout Session with no Customer of ours (metadata `{ kind: "gift", giftId }`, promotion codes allowed; a signed-in buyer's email is filled in). Response `{ giftId, url }`; send the browser to `url`. Checkout returns to `/gifts/thanks?gift={giftId}&session={CHECKOUT_SESSION_ID}`.

**Errors**: 403 `PURCHASING_OFF`; 404 `PRICE_NOT_FOUND`; 503 `STRIPE_NOT_CONFIGURED`, `PRICE_NOT_PUBLISHED`.

### GET `/api/gifts/[giftId]?session=`

Public. The gift for whoever Stripe Checkout returned: `GiftView` (`id`, `status` `pending` \| `paid` \| `redeemed` \| `void`, `productName`, `kind`, `months`, `planName`, `grants[]`, and once paid `code`, `link` (`/gift/{code}`) and `expiresAt`, 24 months after payment). The Checkout Session id is the proof, since the buyer may have no account. 404 `GIFT_NOT_FOUND` when the gift or the session does not match.

### POST `/api/gifts/redeem`

Signed in (Bearer ID token). Body `{ code }`; case, spaces and dashes don't matter. Uses the code for the caller's family in one transaction:
- a bundle adds its grants as lots that never end (source `gift`);
- plan months add the plan's grants as they are today: each monthly grant one lot per month, the rest (child slots, Style slots, features) one lot for the whole span. They start now, or when the family's last gift plan ends;
- plan months for a family with a live paid plan put what the buyer paid on their Stripe balance as a credit instead (G3), and add no lots.

Response `GiftRedeemed`: `productName`, `kind`, `summary` (in words), `redeemedAs` (`lots` \| `credit`), `startsAt`, `endsAt` (plan months as lots), `credit` (`{ amountMinor, currency }` or null).

**Errors**: 400 `GIFT_CODE_INVALID`; 401; 403 `PURCHASING_OFF`; 404 `GIFT_NOT_FOUND` (also a code from the other Stripe mode); 409 `GIFT_USED`, `GIFT_VOID`, `GIFT_EXPIRED`; 429 `TOO_MANY_TRIES` (10 refused codes an hour per account); 503 `STRIPE_NOT_CONFIGURED`, `GIFT_CREDIT_FAILED` (Stripe refused the credit; the code is still unused).

### GET `/api/admin/gifts`

Admin. Every gift paid for, newest first (`GiftAdminView[]`: `id`, `productName`, `status`, `expired` (paid, unused and past `expiresAt`), `code`, `buyerEmail`, `buyerUid`, `amountPaidMinor`, `currency`, `mode`, `createdAt`, `paidAt`, `expiresAt`, `redeemedBy`, `redeemedAt`, `redeemedAs`, `voidedAt`, `voidReason` (`refund` \| `dispute` \| `admin`), `creditTakeBack` (`done` \| `failed` \| null: a voided credit gift), `audit[]` (`{ at, byEmail, action, reason }`), `canVoid`, `canReissue`).

### POST `/api/admin/gifts/[giftId]/void`

Admin. Body `{ reason }`. Voids a paid or used gift: its code stops working; a used gift's lots end (those still to start too, with a history record), or the credit it put on a paying family's Stripe balance is taken back (a negative balance transaction; `creditTakeBack: 'failed'` if Stripe refuses, to be done in Stripe). Doesn't refund the buyer: refund in Stripe, which voids the gift too. Response: the gift's `GiftAdminView`. **Errors**: 404 `GIFT_NOT_FOUND`; 409 `GIFT_NOT_VOIDABLE`.

### POST `/api/admin/gifts/[giftId]/reissue`

Admin. Body `{ reason }`. Gives a paid, unused gift a new code; the old code stops working and the new one is emailed to the buyer. Response: `GiftAdminView`. **Errors**: 404 `GIFT_NOT_FOUND`; 409 `GIFT_NOT_REISSUABLE`.

### Webhook

`POST /api/webhooks/stripe` also handles gifts: a paid `checkout.session.completed` with `metadata.kind: "gift"` gives the gift its code (`giftCodes/{code}`) and emails the code to the buyer once. A full `charge.refunded` or a `charge.dispute.created` for the gift's payment voids it, used or not, as the admin void does (`voidReason` `refund` / `dispute`); a partial refund changes nothing.

## Plan Routes (purchasing phase 3)

A plan is a product in the Plans set, kind `subscription`, monthly, with an active GBP monthly price published to Stripe. Behind the `purchasing` flag. Auth: Bearer ID token. Types in `@storypic/shared-types` (`PlansView`, `PlanView`, `PlanOffer`).

### GET `/api/plans`

`{ enabled, current, offers, addOnOffers, giftPlan }`. `current` (`PlanView` or null): `subscriptionId`, `productId`, `priceId`, `name`, `status` (Stripe's; `past_due` while a failed payment is retried, the plan still works), `cancelAtPeriodEnd`, `currentPeriodEnd`, `grants[]`, `addOns[]` (`{ productId, priceId, name, quantity }`), `pendingChange` (`{ priceId, name, at }` or null: a cheaper plan starting at the renewal), `startsAt` (a plan chosen during a gift plan: when it starts, status `trialing`; null once started). `offers`: `PlanOffer[]` (a `TopUpOffer` plus `interval: "month"`). `addOnOffers`: the monthly add-ons (Top-ups set, kind subscription), only while the family has a plan. `giftPlan` (`{ name, until }` or null): a plan given as a gift that has not ended, to its last day. `enabled` false and the rest empty while the flag is off or Stripe is not configured.

### POST `/api/plans`

Body `{ priceId }`. Starts Stripe Checkout in subscription mode for the family's Stripe Customer (metadata `{ kind: "subscription", ownerUid }` on the session and the subscription, promotion codes allowed). Response 201 `{ url }`. Returns to `/parent/plan?subscribed=1`, or `/parent/plan` when cancelled. While a gift plan runs (`giftPlan`), the subscription starts as a Stripe trial ending when the gift plan ends (at least 48 hours ahead, as Stripe requires): the first payment and the first month's lots come then, and `current.startsAt` says when.

**Errors**: 403 `PURCHASING_OFF`; 404 `PRICE_NOT_FOUND`; 409 `PLAN_EXISTS` (the family already has a live plan: change it with `POST /api/plans/change`); 503 `STRIPE_NOT_CONFIGURED`, `PRICE_NOT_PUBLISHED`.

### POST `/api/plans/change`

Body `{ priceId }` (a plan's price). A plan costing the same or more applies now: Stripe invoices the pro-rated difference at once and this month's units become the new plan's, less what was used (D19). A cheaper plan applies at the renewal (D6) through a Stripe subscription schedule, shown as `current.pendingChange`. The current plan's own `priceId` drops a waiting change. Response: `PlansView` after the change.

**Errors**: 402 `PAYMENT_FAILED` (card declined); 403 `PURCHASING_OFF`; 404 `PRICE_NOT_FOUND`; 409 `NO_PLAN`, `PLAN_NOT_STARTED` (the plan waits for a gift plan to end); 503 `STRIPE_NOT_CONFIGURED`, `PRICE_NOT_PUBLISHED`.

### PUT `/api/plans/add-ons`

Body `{ priceId, quantity }` (0–10; 0 takes the add-on off). Sets how many of a monthly add-on (e.g. Extra child) the plan's subscription has. More is invoiced now, pro-rated; fewer leaves the unused part of the month as a credit on the next bill. A waiting downgrade is kept. Response: `PlansView` after the change.

**Errors**: 400 bad body; 402 `PAYMENT_FAILED`; 403 `PURCHASING_OFF`; 404 `PRICE_NOT_FOUND`; 409 `NO_PLAN`, `PLAN_NOT_STARTED`; 503 `STRIPE_NOT_CONFIGURED`, `PRICE_NOT_PUBLISHED`.

### POST `/api/plans/portal`

A Stripe Customer Portal session for the family (card, invoices, cancel; plan changes and add-ons are on our Plan page, D22): `{ url }`, returning to `/parent/plan`. **Errors**: 403 `PURCHASING_OFF`; 404 `NO_BILLING_ACCOUNT` (the family has never paid by card); 503 `STRIPE_NOT_CONFIGURED`.

---

## Entitlement Routes

### GET `/api/entitlements/summary`

Read-only roll-up of how much the caller's family has left to create, for "X stories left" UI
(parent overview card + kids create badge). Server-first: remaining counts are resolved server-side
(the child's own live lots plus the family's) so every client renders the same numbers. Never
writes the ledger; a family without a free lot is counted with the free plan added, in memory.

**Auth**: Bearer ID token required.

**Query params**:
- `childId?` — when supplied (and owned by the caller), the counts include that child's own lots
  plus the family's; otherwise only the family's lots are counted.

**Response**: `200 OK`
```json
{
  "ok": true,
  "story": { "remaining": 1 },
  "storybook": { "remaining": 2 },
  "aiCredits": { "remaining": 20 }
}
```

`aiCredits` is the family's AI credits left (family lots only), `null` while `purchasing` is off for the family.

**Errors**:
- `401 Unauthorized`: Missing or invalid token
- `403 Forbidden`: `childId` does not belong to the caller

---

## Voice Routes

### POST `/api/voices/preview`

A short fixed sample read in a voice. **Auth**: parent or admin. Runs through the AI harness with the
`narration` model (`src/server/speech`); metered as read-aloud.

**Request Body**: `{ "voiceName": "<preset voice id or one of the parent's cloned voice ids>" }`

**Response**: `200 OK` `{ "ok": true, "audioData": "<base64 MP3>", "mimeType": "audio/mpeg" }`

**Errors** (`{ ok: false, errorMessage, code?, details? }`): 400 `INVALID_BODY` / `VOICE_NOT_FOUND`;
503 `TTS_NOT_CONFIGURED`. While `purchasing` is on for the family: 402 `ENTITLEMENT_LIMIT` (`details.component: 'ai_credit'`, `remaining`, `needed`) without enough AI credits, 429 `AI_SAFETY_CAP` (`details.window`, `limit`) past the family's safety cap.

---

### POST `/api/tts`

Read text aloud now (the parent's pronunciation test). **Auth**: signed-in user. Runs through the AI
harness with the `narration` model, the one Book narration uses (`src/server/speech`); metered as
read-aloud, per 1,000 characters.

**Request Body**: `{ "text": "≤ 1,000 characters", "voiceId?": "<preset voice id or one of the family's cloned voices>" }`
(any other voice id falls back to the default voice).

**Response**: `200 OK` `{ "ok": true, "audioData": "<base64 MP3>", "mimeType": "audio/mpeg", "voiceId": "…" }`

**Errors** (`{ ok: false, errorMessage, code?, details? }`): 400 `INVALID_BODY` / `TEXT_TOO_LONG`;
503 `TTS_NOT_CONFIGURED`. While `purchasing` is on for the family: 402 `ENTITLEMENT_LIMIT` (`details.component: 'ai_credit'`, `remaining`, `needed`) without enough AI credits, 429 `AI_SAFETY_CAP` (`details.window`, `limit`) past the family's safety cap.

---

### GET `/api/voices/clone`

List all cloned voices for the authenticated parent.

**Response**: `200 OK`
```json
{
  "ok": true,
  "voices": [
    {
      "id": "voice-id",
      "parentUid": "user-uid",
      "name": "Mum",
      "elevenLabsVoiceId": "voice-id",
      "sampleAudioUrl": "https://...",
      "createdAt": "2025-01-05T12:00:00Z"
    }
  ]
}
```

---

### POST `/api/voices/clone`

Create a new cloned voice from uploaded audio using ElevenLabs Instant Voice Cloning. While `purchasing` is on for the family, a premium feature: 402 `PLAN_FEATURE` (`details.feature: 'feature_voice_clone'`) when the family's plan lacks it, before any credit is spent.

**Request Body**: `multipart/form-data`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | Yes | Display name for the voice (e.g., "Mum", "Dad") |
| `audio` | File | Yes | Audio recording (max 10MB, recommended: 1-2 minutes) |

**Response**: `200 OK`
```json
{
  "ok": true,
  "voice": {
    "id": "voice-id",
    "parentUid": "user-uid",
    "name": "Mum",
    "elevenLabsVoiceId": "voice-id",
    "sampleAudioUrl": "https://...",
    "createdAt": "2025-01-05T12:00:00Z"
  }
}
```

**Error Responses**:
- `400` - Missing name or audio file, or file too large
- `402` `ENTITLEMENT_LIMIT` / `429` `AI_SAFETY_CAP` - while `purchasing` is on: no AI credits for `voice_clone`, or past the safety cap
- `429` - Voice cloning limit reached
- `503` - Voice service not configured (missing API key)
- `500` - Voice creation failed

**Notes**:
- Audio sample is stored in Firebase Storage at `users/{uid}/voice-samples/{voiceId}.webm`
- Voice metadata is stored in Firestore at `users/{uid}/voices/{voiceId}`
- Background noise removal is enabled by default
- The clone runs through the AI harness (purpose `voice.clone`), so it is logged and behind the ElevenLabs breaker

---

### DELETE `/api/voices/clone`

Delete a cloned voice.

**Request Body**:
```json
{
  "voiceId": "voice-id"
}
```

**Response**: `200 OK`
```json
{
  "ok": true,
  "childrenUpdated": 2
}
```

| Field | Type | Description |
|-------|------|-------------|
| `childrenUpdated` | number | Number of children whose voice preference was reset to default |

**Error Responses**:
- `400` - Missing voiceId
- `404` - Voice not found
- `503` - Voice service not configured

**Notes**:
- Deletes voice from ElevenLabs, Firebase Storage, and Firestore
- Children using the deleted voice are automatically switched to the default voice

---

## Music Routes

### POST `/api/music/generate`

Compose a story type's background track with the ElevenLabs Music API from the story type's **saved**
`backgroundMusic.prompt` (save the prompt first, through `PUT /api/admin/story-types/{id}`), store it and
record it on the story type (`src/server/catalog/story-type-music.ts`).

**Auth**: `withRoute({ auth: 'user' })`, then writer or admin (403 otherwise).

**Request Body**: `{ "storyTypeId": "animal_adventure_v1", "durationMs": 45000 }`. `durationMs` is optional
(clamped to 30 000–60 000, default 45 000).

**Response**: `{ ok: true, data: { audioUrl, durationMs } }`.

**Errors**: 400 `NO_MUSIC_PROMPT` (no saved prompt); 403; 404 `STORY_TYPE_NOT_FOUND`; 503 `MUSIC_NOT_CONFIGURED`
(no `ELEVENLABS_API_KEY`) or `MUSIC_FAILED` (the service refused).

**Notes**: the track is stored at `story-types/{storyTypeId}/background-music.mp3`; `backgroundMusic.audioUrl`,
`storagePath`, `durationMs` and `generation.*` are server-owned (`recordStoryTypeMusic`), so a writer's replace
keeps them.

---

## Story Output Types Routes

### GET `/api/storyOutputTypes`

Get available story output types for storybook creation.

**Authentication**: Required

**Response**: `200 OK`
```json
{
  "ok": true,
  "outputTypes": [
    {
      "id": "picture_book_standard_v1",
      "name": "Picture Book",
      "childFacingLabel": "Picture Book",
      "status": "live",
      "imageUrl": "https://...",
      "defaultPrintLayoutId": "a4-portrait-spread-v1"
    }
  ]
}
```

**Notes**:
- Server-side filtering: Only returns output types with `status === 'live'`
- Server-side sorting: Results sorted alphabetically by `name`

---

### GET `/api/imageStyles`

Get available image styles for storybook illustrations.

**Authentication**: Required

**Response**: `200 OK`
```json
{
  "ok": true,
  "imageStyles": [
    {
      "id": "watercolor",
      "title": "Watercolor",
      "description": "Soft, dreamy watercolor illustrations",
      "preferred": true,
      "sampleImageUrl": "https://..."
    }
  ]
}
```

**Notes**:
- Server-side sorting: Preferred styles first, then alphabetically by `title`

---

### POST `/api/storyOutputTypes/generateImage`

Generate an image for a story output type using AI.

**Request Body**:
```json
{
  "storyOutputTypeId": "picture_book_standard_v1"
}
```

**Response**: `200 OK`
```json
{
  "ok": true,
  "imageUrl": "https://firebasestorage.googleapis.com/..."
}
```

**Errors**:
- `400` - Missing storyOutputTypeId
- `403` - Admin access required
- `404` - Story output type not found or missing imagePrompt
- `500` - Image generation failed

---

### POST `/api/storyOutputTypes/uploadImage`

Upload an image for a story output type.

**Request Body**:
```json
{
  "storyOutputTypeId": "picture_book_standard_v1",
  "dataUrl": "data:image/png;base64,...",
  "fileName": "book-cover.png"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `storyOutputTypeId` | string | Yes | Target story output type ID |
| `dataUrl` | string | Yes | Base64 data URL of the image |
| `fileName` | string | No | Original file name (for extension) |

**Response**: `200 OK`
```json
{
  "ok": true,
  "imageUrl": "https://firebasestorage.googleapis.com/...",
  "objectPath": "storyOutputTypes/picture_book_standard_v1/...",
  "contentType": "image/png",
  "size": 245678
}
```

**Errors**:
- `400` - Missing storyOutputTypeId, missing dataUrl, invalid data URL, or not an image
- `403` - Admin access required
- `404` - Story output type not found
- `413` - Image exceeds maximum size (8MB)
- `500` - Upload failed

---

## Personal Style Routes

A family's own picture Style, made from up to five of their pictures (`docs/sprints/personal-styles/PLAN.md`,
Sprint 2). Every route:

- needs a signed-in user (401), and is the **parent only**: refused in child mode (a child persona
  cookie for the family) with 403 `PARENT_ONLY`, because the upload statement is a promise a child
  cannot make;
- answers 404 `FEATURE_OFF` while the `personal_styles` flag is off for the caller;
- acts on the caller's own Styles only; another family's Style, a deleted one or a non-`ps_` id
  answers 404 `STYLE_NOT_FOUND`.

Service: `src/server/personal-styles/service.ts`; jobs `./jobs.ts`; admin review `./review.ts`.
api-client: `api.personalStyles.*`. A draft is sent for checking with `/submit`; it ends `ready`,
`held` for an admin, or `draft` again with a reason on each refused picture. A `ready` Style is offered
to the family's children by `GET /api/book-styles`.

**PersonalStyleView**:
```json
{
  "styleId": "ps_3f9c…", "name": "Our crayons", "status": "draft", "statusLabel": "Draft", "statusReason": null,
  "ageFrom": null, "ageTo": null, "imageCount": 1, "maxImages": 5, "canAddImages": true, "canEdit": true,
  "canSubmit": true, "samplePath": null, "createdAt": "2026-12-13T12:00:00.000Z",
  "books": [{ "bookId": "bk_…", "title": "Robin and the Moon", "href": "/parent/books/bk_…" }],
  "images": [{ "imageId": "…", "origin": "made-it", "originLabel": "I made it myself", "sourceUrl": null,
               "rightsHolder": null, "notes": null, "previewPath": "/api/personal-styles/ps_3f9c…/images/…",
               "check": null }]
}
```

`check` is `{ verdict: 'pass' | 'hold' | 'reject', reasons: string[] }` once the Style has been
submitted; `reasons` are plain words for the parent. `canSubmit` is true for a draft with at least one
picture and none refused. `samplePath` is set once a sample has been drawn. `books` are the family's
Books made in this Style, newest first, each linking to the parent's Book page.

### GET `/api/book-styles`

The Styles a child can choose when making a Book. **Auth**: signed-in user; open in child mode.
**Query**: `childId` (optional; the family's own child, else 404 `CHILD_NOT_FOUND`). With a child
whose date of birth is known, Styles whose age range leaves the child out are dropped (a missing bound
is open). Service: `src/server/catalog/book-styles.ts`.

**Response** (200): `{ ok: true, data: { styles: BookStyleChoice[], familyCount } }`. The first
`familyCount` entries are the family's `ready` personal Styles (only while `personal_styles` is on for
the family), by name; the curated Styles follow, preferred first, then by title.
`BookStyleChoice`: `{ id, kind: 'personal' | 'curated', title, sampleImageUrl, samplePrivate, ageFrom,
ageTo }`. For a personal Style `sampleImageUrl` is `/api/book-styles/{id}/sample` and `samplePrivate` is
true: fetch it with the bearer token.

### GET `/api/book-styles/{styleId}/sample`

The sample picture of a family's `ready` personal Style, for the chooser. **Auth**: signed-in user;
open in child mode. 404 `STYLE_NOT_FOUND` when the flag is off, the Style is another family's or is
not ready; 404 `SAMPLE_NOT_FOUND` when no sample is stored. `Cache-Control: private, no-store`.

### GET `/api/personal-styles`

The family's Styles (not deleted), newest first.

**Response** (200): `{ ok: true, data: { styles: PersonalStyleView[], used, maxStyles, canCreate,
statement: { version }, origins: [{ value, label }] } }`. `used` counts every Style except deleted and
rejected ones. `maxStyles` is the family's live `personal_style_slots` (from its plan and top-ups; the
free plan's by default). `statement.version` is the upload statement the page shows and must send back with each
picture.

### POST `/api/personal-styles`

Start a draft. **Body**: `{ name (1–60), ageFrom?, ageTo? }` (ages 0–18, from ≤ to, else 400
`INVALID_AGES`). **Response** 201 with the `PersonalStyleView`. **Errors**: 409 `STYLE_LIMIT` (`details.max`) when the
family already uses all its `personal_style_slots`.

### GET / PATCH / DELETE `/api/personal-styles/{styleId}`

- **GET**: the `PersonalStyleView`.
- **PATCH** `{ name?, ageFrom?, ageTo? }`: rename or set ages, at any status but deleted.
- **DELETE**: deletes the picture files at once and marks the Style `deleted`. The record of what the
  parent said about each picture (answer, statement version, time) is kept without the files, as
  evidence if a claim comes later. Books already made keep their pictures; redrawing a page in a deleted
  Style is refused (409 `STYLE_DELETED`). **Response**: `{ styleId, status: 'deleted', filesDeleted }`.

### POST `/api/personal-styles/{styleId}/images`

Add a picture to a draft Style.

**Body**:
```json
{
  "dataUrl": "data:image/png;base64,…",
  "rights": {
    "origin": "made-it | permission | bought-licence | out-of-copyright",
    "attestationVersion": "ps-attest-v1",
    "attested": true,
    "source": { "sourceUrl": "https://…", "rightsHolder": "Aunt Jo", "notes": "…" }
  }
}
```

The type is read from the bytes (JPEG, PNG or WebP only), not the data URL's label. The file is stored
at `users/{uid}/styles/{styleId}/{imageId}.{ext}` with no download token. `origin` sets the stored
licence (`own-work`, `licensed`, `licensed`, `public-domain`).

**Response** 201 with the `PersonalStyleView`. **Errors**: 400 (missing or unknown `origin`, including
"found online"; `attested` not true; an out-of-date `attestationVersion`; a non-http `sourceUrl`);
400 `INVALID_IMAGE`, `INVALID_IMAGE_TYPE`, `IMAGE_TOO_LARGE` (8 MB); 409 `STYLE_NOT_EDITABLE` (not a
draft), `TOO_MANY_IMAGES` (5).

### GET `/api/personal-styles/{styleId}/images/{imageId}`

The picture file itself (`Content-Type` of the image, `Cache-Control: private, no-store`), for its
owner. The only way a browser can see an uploaded picture. 404 `IMAGE_NOT_FOUND`.

### DELETE `/api/personal-styles/{styleId}/images/{imageId}`

Remove a picture from a draft Style and delete its file. **Response**: the `PersonalStyleView`. 409
`STYLE_NOT_EDITABLE`, 404 `IMAGE_NOT_FOUND`.

### POST `/api/personal-styles/{styleId}/submit`

Send a draft to be checked. The Style becomes `checking` and the `personalStyle.check` job is queued in
the same transaction. Each picture not already passed is checked by a vision model for characters,
logos, watermarks, known artwork, photos of people and unsuitable content; the verdict is drawn from the
findings in code: any clear finding refuses the picture, any uncertain one holds the Style for an admin,
none passes. When every picture passes, `personalStyle.make` describes the look (never naming an artist,
studio or franchise), draws a sample, and checks the sample the same way: pass → `ready`, otherwise
`held`. If a job fails for good the Style returns to `draft` with a "submit it again" reason.

**Response**: the `PersonalStyleView` (status `checking`). **Errors**: 409 `NO_IMAGES`,
`IMAGES_REFUSED` (remove the refused pictures first), `STYLE_NOT_EDITABLE` (not a draft).

### GET `/api/personal-styles/{styleId}/sample`

The sample picture drawn in the Style, for its owner (`Cache-Control: private, no-store`). 404
`SAMPLE_NOT_FOUND` before one exists.

### Admin review: `/api/admin/personal-styles/**`

Admin only (403 otherwise); not behind the feature flag.

- **GET `/api/admin/personal-styles`**: `{ styles: HeldPersonalStyleView[], count }`, every `held`
  Style, oldest submit first. Each has `holdStage` (`pictures` or `sample`), the owner, and per picture
  the parent's source answer, the check's verdict, reasons and one-line `summary`, `needsDecision`, and
  an admin `previewPath`; at the sample stage, `sample { previewPath, stylePrompt, reasons, summary }`.
- **POST `/api/admin/personal-styles/{styleId}/review`**: decide it. Pictures stage: `{ images:
  [{ imageId, decision: 'approve' | 'reject' }], reason? }` with a decision for every held picture (400
  `DECISIONS_MISSING`). Any refused → `draft` with the reason on the picture; all approved → a new
  submission and `personalStyle.make`. Sample stage: `{ decision, reason? }` (400 `DECISION_MISSING`):
  approve → `ready`; reject → `draft`, sample deleted. Each decision is appended to the Style's
  `reviews`. **Response**: `{ style: PersonalStyleView, outcome: 'ready' | 'draft' | 'making' }`. 409
  `STYLE_NOT_HELD` when it is no longer waiting.
- **GET `…/{styleId}/images/{imageId}`** and **GET `…/{styleId}/sample`**: the files, for review.

### Moderation: suspend, unsuspend, remove, purge (`src/server/personal-styles/moderation.ts`)

Admin only. Every action is appended to the Style's `audit` (`{ action, by, role, at, reason,
reportId }`); a `reportId` also adds the Style to that report's `styleIds`.

- **GET `/api/admin/personal-styles/find?q=`**: `{ styles: ModerationStyleView[] }`. `q` is a Style
  id (`ps_…`), the id of a Book made in one, or a family uid; without `q`, the suspended Styles.
  `ModerationStyleView`: `{ styleId, ownerUid, name, status, statusLabel, statusReason, createdAt,
  pictures: [{ imageId, previewPath (null once deleted), originLabel, sourceUrl, rightsHolder, notes,
  statementVersion, attestedAt }], samplePath, bookCount, audit, canSuspend, canUnsuspend, canRemove }`.
- **POST `…/{styleId}/suspend`**: `{ reason: 'report' | 'check', note?, reportId? }`. The Style stops at
  once for new Books, redraws, print preparation and print orders; Books already made stay readable;
  running jobs stop. The family sees the notice (`ps-suspend-v1`) on `/parent/styles` and by
  email. **Response**: `{ style, notified }` (`notified` false when no email could be sent). 409
  `STYLE_NOT_SUSPENDABLE` (deleted or already suspended).
- **POST `…/{styleId}/unsuspend`**: `{ note?, reportId? }`. Back to `ready` if it was ready, else
  `draft`. **Response**: `{ style }`. 409 `STYLE_NOT_SUSPENDED`.
- **POST `…/{styleId}/remove`**: `{ note?, reportId? }`. Deleted after review: files gone at once, the
  rights record kept. **Response**: `{ style, filesDeleted }`. 409 `STYLE_DELETED`.
- **POST `/api/admin/personal-styles/purge`**: `{ ownerUid, note? }`. Every Style of one family deleted
  the same way (account closure or an erasure request; the app has no self-service account deletion
  yet). **Response**: `{ ownerUid, deleted, filesDeleted }`.

### Takedown reports (`src/server/personal-styles/reports.ts`)

- **POST `/api/content-reports`**: public, no sign-in (page `/report-content`). **Body**: `{ name,
  email, work (≥ 10 chars), whereSeen (≥ 5), link?, statement: true, textVersion:
  'ps-takedown-v1', website? }` (`website` is a honeypot). **Response**: always `{ received:
  true }` for a valid body; a filled honeypot or a sixth report from one address within 24 hours is
  dropped silently. 400 for a missing field, an unticked statement or an old `textVersion`.
- **GET `/api/admin/content-reports`**: admin. `{ reports: ContentReportView[], openCount }`: open ones
  oldest first, then the latest 50 closed. `ContentReportView`: `{ reportId, status, name, email, work,
  whereSeen, link, textVersion, createdAt, styleIds, outcome, closedBy, closedAt }`.
- **POST `/api/admin/content-reports/{reportId}/close`**: admin. `{ outcome }`. **Response**: the
  report. 409 `REPORT_CLOSED`; 404 `REPORT_NOT_FOUND`.

---

## Issue Reporting Routes

### POST `/api/report-issue`

Allow any authenticated parent or admin user to report an issue. Sprint W3-C: the report is
persisted as a **tracked ticket** in the `tickets` collection (status `open`, see
`GET /api/tickets`) and the maintenance email (all users with `maintenanceUser: true`) is sent
best-effort — an email failure never loses the ticket.

**Request Body**:
```json
{
  "message": "Description of the issue",
  "pagePath": "/current/page/path",
  "diagnostics": {
    "userAgent": "...",
    "screenSize": "1920x1080",
    "timestamp": "2025-01-03T12:00:00.000Z"
  }
}
```

**Response**: `200 OK`
```json
{
  "ok": true,
  "ticketId": "ticket-id",
  "message": "Issue reported successfully"
}
```

**Error Responses**:
- `400` - Missing required fields (message or pagePath)
- `401` - Not authenticated

---

### GET `/api/tickets`

List the calling parent's support tickets (Sprint W3-C), newest first. Status moves
`open` → `in_progress` → `resolved` via admin tooling; parents read status here (surfaced in the
Support Tickets section of `/parent/orders`).

**Authentication**: Required (Bearer token, parent or admin).

**Response**: `200 OK`
```json
{
  "ok": true,
  "tickets": [
    {
      "id": "ticket-id",
      "message": "Description of the issue",
      "pagePath": "/storybook/abc",
      "status": "open",
      "resolutionNote": null,
      "createdAtIso": "2026-06-11T10:00:00.000Z",
      "updatedAtIso": "2026-06-11T10:00:00.000Z"
    }
  ]
}
```

---

## Feedback Routes

Sprint W3-C: post-moment ratings, NPS and consented testimonials. Prompts are parent-facing
only, non-modal, and shown at most once per trigger+subject (suppression is server-backed).
Triggers: `book_first_view` (subject = storybook id) and `order_placed` (subject = order id).

### POST `/api/feedback`

Record a parent's response to a rating prompt — a submission (1–5 stars, optional NPS 0–10 and
comment) or a dismissal. Exactly one document is kept per parent+trigger+subject; a repeat POST
returns `{ ok: true, duplicate: true }`.

**Authentication**: Required (Bearer token, parent or admin).

**Request Body**:
```json
{
  "trigger": "book_first_view",
  "subjectId": "storybook-id",
  "action": "submitted",
  "rating": 5,
  "nps": 9,
  "comment": "Optional free text",
  "pagePath": "/storybook/abc"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| trigger | string | Yes | `book_first_view` or `order_placed` |
| subjectId | string | Yes | Storybook id / print order id |
| action | string | Yes | `submitted` or `dismissed` (dismissals carry no rating) |
| rating | integer 1–5 | When submitted | Star rating |
| nps | integer 0–10 | No | Net promoter score |
| comment | string ≤2000 | No | Free-text comment (stored in Firestore, never sent to analytics) |

**Response**: `200 OK` — `{ "ok": true, "feedbackId": "..." }` (or `"duplicate": true`)

**Error Responses**: `400` validation (see `validateFeedbackSubmission` in
`src/lib/feedback/triggers.ts`), `401`/`403` auth.

---

### GET `/api/feedback/eligibility`

Cross-device "never show twice" check: eligible only while no feedback doc (submission OR
dismissal) exists for this parent+trigger+subject. Clients call this before showing a prompt.

**Query Parameters**: `trigger` (required), `subjectId` (required).

**Response**: `200 OK` — `{ "ok": true, "eligible": true }`

---

### POST `/api/feedback/testimonial`

Attach the optional "share your story" testimonial to an existing **4–5 star** feedback doc the
caller owns: explicit consent flag, quote (≤1000 chars), optional photo (data URL ≤8 MB,
uploaded server-side to `users/{uid}/feedback/{feedbackId}/…` following the children-photos
pattern). Capture only — nothing is displayed publicly yet.

**Authentication**: Required (Bearer token, parent or admin).

**Request Body**:
```json
{
  "feedbackId": "feedback-id",
  "consent": true,
  "quote": "My daughter asks for her own story every night now…",
  "photoDataUrl": "data:image/jpeg;base64,..."
}
```

**Response**: `200 OK` — `{ "ok": true, "feedbackId": "..." }`

**Error Responses**:
- `400` - Missing/invalid fields; `consent` must be explicitly `true`
- `403` - Not the feedback owner
- `404` - Feedback not found
- `409` - Feedback is not a 4–5 star submission
- `413` - Photo too large

---

## Catalog Routes

Commercial catalog (products + prices). Payment-agnostic. See `docs/PRODUCTS.md`.

### GET `/api/catalog`
Returns active products with their active prices, assembled server-side. Auth: any authenticated user.
Response: `{ ok: true, catalog: CatalogEntry[] }` where `CatalogEntry = Product & { prices: Price[] }`.

### `/api/admin/products` (admin only)
- `GET` — list all products (incl. inactive), ordered by `sortOrder`.
- `POST` — create. Body: Product fields (`name`, `kind`, `set`, `scope`, `interval?`, `grants[]`, `printProductId?`, `active`, `sortOrder?`). Server-validated (`validateProduct`).
- `PUT` — update. Body as POST plus `productId`.
- `set` must meet its set's rules (400): the free plan and subscriptions plans in `plans` (no one-time plans); a print-linked product in `prints`; scope `gift` in `gifts`.
- `POST`/`PUT` refuse (409) a second active product of kind `free`: the one active free product is the free plan every family starts with.
- `DELETE` — `?productId=` — deletes the product and its prices. 409 when the product or any of its prices is on Stripe (switch it off instead).

### POST `/api/admin/products/[productId]/stripe` (admin only)

Publish the product and all its prices to Stripe in the mode of the server's key, and save the ids (`products.stripe.{mode}`, `prices.stripe.{mode}`). Safe to repeat: the Stripe Product id is `sp_{productId}` and each Stripe Price's lookup key is `sp_{priceId}`, so it updates what an earlier publish made and passes on name, description and active switches. See `docs/PRODUCTS.md`.

**Response**: `{ ok: true, data: { mode: 'test' | 'live', stripeProductId, prices: [{ priceId, stripePriceId, active }] } }`.

**Errors**: 400 `FREE_PLAN` (the free plan isn't sold), `PRICE_INTERVAL` (a subscription price without an interval); 404 `PRODUCT_NOT_FOUND`; 503 `STRIPE_NOT_CONFIGURED`; 500 when Stripe already has a price at another amount.

### `/api/admin/prices` (admin only)
- `GET` — `?productId=` (optional) — list prices.
- `POST` — create. Body: `{ productId, currency, amountMinor, interval?, active }`. Server-validated.
- `PUT` — update. Body as POST plus `priceId`. 409 when the price is on Stripe and anything but `active` changes.
- `DELETE` — `?priceId=`. 409 when the price is on Stripe (switch it off instead).

---

### POST `/api/auth/password-reset`

Sends a StoryPic password reset email (Microsoft Graph, sender from `systemConfig/email`) whose
link opens `/auth/action` on `storypic.rcnx.io` (`APP_BASE_URL`), with the one-time code from the
Admin SDK's `generatePasswordResetLink`. Replaces Firebase's own reset email, whose link this
project may not change (`EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`). **Auth**: public.

**Body**: `{ "email": string }`.

**Response** (200 OK): `{ "ok": true, "data": { "sent": true } }`, the same whether or not the
address has an account and whether or not the per-address limit (one email a minute) applied.

**Errors**: 400 invalid email; 503 if the email could not be sent.

---

### GET `/api/library/summary`

The caller's Story and Book counts, in total and per child, counted the way the lists show them
(Stories: not hidden, as `GET /api/stories`; hidden: the ones put away, as `GET /api/stories/hidden`; Books: all, as the book lists). For count badges
that link to those lists. **Auth**: signed-in user (their own family).

**Response** (200 OK): `{ "ok": true, "data": { "totals": { "stories": 5, "books": 2, "hidden": 1 }, "byChild": { "<childId>": { "stories": 3, "books": 1, "hidden": 1 } }, "personalStyles": 1 } }`
(a child with nothing yet is absent). `personalStyles` counts the family's personal Styles that are not
deleted, as `/parent/styles` lists them; `null` while `personal_styles` is off for the family.
`childSlots` is `{ limit, active }`: the family's `child_slots` and its children that are neither paused
nor deleted; `null` while `purchasing` is off for the family.

### GET `/api/parent/home`

The parent home, decided on the server (`src/server/parent-home/home.ts`). **Auth**: signed-in user
(their own family).

**Response** (200 OK): `{ "ok": true, "data": ParentHome }` (`@storypic/shared-types`):
- `waiting[]`: only what the parent must act on. `{ kind: "choose_active_children", limit, active, text }`
  when more children are active than the plan's `child_slots` (only while `purchasing` is on), then each open
  "Ask a grown-up", oldest first: `{ kind: "child_ask", askId, childId, want: "stories" | "books", canGetMore,
  text }`, shown only while that child is still out of what they asked for (a top-up answers it) and is not
  paused. `canGetMore` is the `purchasing` flag ("Get more" to the Plan page); "Not now" is
  `POST /api/asks/{askId}/decline`.
- `children[]` (by name): `{ id, displayName, age, avatar, paused, stories, books, suggestion }`. `suggestion`
  is `{ kind, text, action }`, the first step not done and not put off, in this order: `add_age` (no date of
  birth), `add_photo`, `add_likes` (fewer than 3), `add_friend` (no family-made character for this child or the
  whole family), `add_description`, `record_voice` (no family voice and at least one Book). Null for a paused
  child or when nothing is left.
- `books[]`: the newest six Books, `{ id, title, childId, childName, coverUrl, status, statusText, failedPictures, action,
  orderId, createdAt }`. `status` is `being_drawn`, `to_check` ("Ready to check": finished, no pictures to
  draw again, not yet checked), `ready`, `failed`, `printing`, `on_its_way` or `delivered` (an order that is
  not cancelled or refunded wins over the Book's own state); `action` is `read`, `fix_pictures`, `check`,
  `print` or `order_details`.
- `plan`: `{ storiesLeft, booksLeft, refillsOn, planName, text, canGetMore }` (`src/server/parent-home/plan-line.ts`):
  the family's stories and books left; `refillsOn` (ISO time or null) is when more come, the soonest of the
  live plan's current lots ending (unless the plan is set to cancel) and a gift month starting; free and bought
  lots are for good, so with only those it is null. `text` is the line as shown, e.g. "2 books and 1 story
  left, more on 14 January". `planName` is the live plan's name or null; `canGetMore` is the `purchasing` flag.

### GET `/api/parent/account`

The Account page's plan line, and whether the account is closing. **Auth**: signed-in user (their own
family). **Response** (200 OK): `{ "ok": true, "data": { plan, closure } }` (`ParentAccount`), `plan` as on
`GET /api/parent/home`; `closure` is `{ requestedAt, deletesOn }` (ISO) while the account is closing, else null.

### POST `/api/parent/account/close`

Close the family's account (decision 6). **Auth**: signed-in user, with an ID token from a password sign-in in
the last five minutes (`auth_time`; the client calls `reauthenticateWithCredential`, then refreshes the token).
**Body**: none. The account is kept for 30 days (`LEGAL.closureGraceDays`), one email says when it goes, and a
live plan is set to stop at the end of its paid month. After that the daily run deletes everything except the
order and payment records, which are kept without child data. Asking again while it is closing changes nothing.
Code: `src/server/account-closure/`.

**Response** (200 OK): `{ "ok": true, "data": { "closure": { "requestedAt": "…", "deletesOn": "…" } } }`

**Errors**: 401 no or bad token; 403 `REAUTH_REQUIRED` (the sign-in is older than five minutes).

### DELETE `/api/parent/account/close`

Keep a closing account: nothing is deleted, and a plan that closing stopped renews again. **Auth**: signed-in
user. **Response** (200 OK): `{ "ok": true, "data": { "closure": null } }` (also when it was not closing).

### GET `/api/parent/books`

The Books tab. **Auth**: signed-in user (their own family). **Query**: `?childId=` for one child's Books
(optional). **Response** (200 OK): `{ "ok": true, "data": ParentBooks }`:
```json
{ "counts": { "toCheck": 1, "making": 1, "ready": 2 },
  "toCheck": [ { "id": "bk_…", "title": "The Gate", "childId": "c1", "childName": "Emma", "coverUrl": "https://…",
                 "status": "to_check", "statusText": "Ready to check", "failedPictures": 0, "action": "check",
                 "orderId": null, "createdAt": "…" } ],
  "making": [ … ], "ready": [ … ] }
```
Each card is the home's Book card (`bookView`). The shelf is decided on the server
(`src/server/parent-home/books.ts`): **To check** is finished and not yet "Looks good", pictures to draw
again, or not made; **Making** is still being drawn; **Ready** is checked, printing or printed. Newest
first on each shelf; `counts` are the shelves' lengths. **Errors**: 404 `CHILD_NOT_FOUND` for a child that
is not the caller's.

### POST `/api/parent/home/dismiss`

"Not now" on a child's suggestion. **Auth**: signed-in user. **Body**: `{ "childId": string, "kind": <suggestion kind> }`.
Remembers the step in `users/{uid}.homeDismissed` and answers the home (as `GET /api/parent/home`) with the
next step in its place. **Errors**: 400 for an unknown `kind`; 404 `CHILD_NOT_FOUND` for a child that is not
the caller's.

---

## MCP and OAuth Routes

StoryPic's MCP server lets a writer or admin work on StoryPic from an AI assistant (claude.ai,
Claude Desktop and mobile, Claude Code). Code: `src/server/mcp/`. Design and rationale:
`docs/SYSTEM_DESIGN.md` §"MCP server for writers and admins".

### POST `/api/mcp`

The MCP endpoint: Streamable HTTP, stateless, one JSON-RPC message per POST, JSON answers only
(`GET` and `DELETE` answer 405: no server stream, no sessions). Batches are refused (`-32600`).

**Auth**: `Authorization: Bearer <access token>` from `/api/oauth/token`. Checked on every request:
the token is known and unexpired, its connection (grant) is active, and the account's Firebase
custom claim says writer or admin *now* (losing the role ends the connection). Without a valid
token: HTTP 401 with
`WWW-Authenticate: Bearer resource_metadata="<base>/.well-known/oauth-protected-resource/api/mcp", scope="content"`
(plus `error="invalid_token"` when a token was sent), which is what starts sign-in in Claude.
A browser `Origin` other than this site or `https://claude.ai` answers 403. An unsupported
`MCP-Protocol-Version` header answers 400.

**Methods**: `initialize` (protocol versions 2025-11-25, 2025-06-18, 2025-03-26), `ping`,
`tools/list` (only the tools the caller's role may use), `tools/call`. Notifications answer 202.

**Tools** (`src/server/mcp/registry.ts`; story types in `story-type-tools.ts`, story tests in `story-test-tools.ts`):

| Tool | Role | Gate | Does |
|------|------|------|------|
| `whoami` | writer | read | The account, its roles read now, and the connection |
| `list_story_types` | writer | read | Every story type: id, name, status, version, last writer, `judgedTests` (judged tests of what it says now) and `warnings` (save-time checks) |
| `get_story_type` | writer | read | One story type in the authored shape (send it back whole to edit), its `version`, music, last writer and judged tests at this version |
| `create_story_type` | writer | write | Saves a new story type as a draft (`STORY_TYPE_EXISTS` if the id is taken) |
| `update_story_type` | writer | confirm when live | Replaces the authored part, keeping the stored status. `ifVersion` refuses a stale write (`STORY_TYPE_CHANGED`); the preview lists the changed fields and `judgedTestsOfThisContent`. A live type takes the new content only if a judged test of that exact content exists (`NOT_TESTED`); the result gives `judgedTests` and `warnings` |
| `story_type_history` | writer | read | Earlier versions, newest first (50 at most) |
| `restore_story_type_version` | writer | confirm when live | Puts an earlier version back (the current one goes to history); the preview lists `judgedTestsOfThisContent`. A live type needs a judged test of the restored content (`NOT_TESTED`) |
| `set_story_type_status` | writer | confirm when it changes | draft, live or archived. Going live needs a judged story test of the current version, or of a draft with the same content tested inline under this id (`NOT_TESTED`) |
| `generate_story_type_music` | writer | confirm, metered | Makes the background track from the saved `backgroundMusic.prompt` (`NO_MUSIC_PROMPT`); estimate $0.80 a minute |
| `list_story_tests` | writer | read | Tests of one story type, newest first, with their scores |
| `list_test_children` | writer | read | The preset test children: age, likes, family, how to play them, their goals |
| `preview_story_type_prompt` | writer | read | The exact prompt the engine builds at one arc step (`at`: 1 = first beat) or at the endings (`at: "endings"`), from a saved type or a draft, for a test child (default `leo-5`): `{ flow, system, messages, temperature, maxOutputTokens, note }`. Runs the engine with a stand-in model (earlier beats are placeholders); no AI call, nothing stored. `NO_SUCH_STEP` past the last step |
| `start_story_test` | writer | write, metered | Starts a test of a saved type (at its current version) or an inline draft, with a preset or inline child; returns the first turn |
| `answer_story_test` | writer | write, metered | Sends the child's answer (`choice`, `text`, `ending`…); returns the next turn or the finished story. Only the tester (`NOT_YOUR_TEST`); a parallel answer is refused (`TEST_CHANGED`); `EVAL_DONE` once written |
| `judge_story_test` | writer | write, metered | Judges the finished story against the child's goals (or `goals` given) and the story type's own promise (`storyTypeFit`, `arcSteps`); optional judge model; stores the verdict |
| `get_story_test` | writer | read | A test's transcript, story, verdict and, on request, each step's model calls (full prompts) |

**Tool results**: `content` (the JSON as text) and `structuredContent`. Errors the caller can act on
come back as a result with `isError: true` and `{ error: { code, message, details? } }`:
`INVALID_ARGUMENTS`, domain codes, `RATE_LIMITED`, `AI_BUSY`, `AI_SPEND_CAP`, `CONFIRM_INVALID` (domain codes include `STORY_TYPE_CHANGED`, `NOT_TESTED`, `NO_MUSIC_PROMPT`, `NOT_YOUR_TEST`, `TEST_CHANGED`, `TEST_NOT_FOUND`, `EVAL_DONE`, `NO_SUCH_STEP`).

**Gates and limits** (`src/server/mcp/guard.ts`), for every tool call:
- 60 calls a minute per account.
- Gates are `read`, `write` and `confirm`. A `confirm` tool may confirm only in some cases (above:
  "when live", "when it changes"); otherwise it acts on the first call.
- When confirmation applies, the first call changes nothing and returns
  `{ needsConfirmation: true, preview, estimatedCostUsd?, confirmToken }`; calling again with the same
  arguments plus `confirmToken` does the work. The token is bound to the account, tool and arguments,
  lasts 5 minutes and works once.
- Metered tools (those that call paid AI): at most 2 running per account, and a daily cap on estimated
  cost ($6 writers, $25 admins). Story test steps are metered but not confirmed, since a test is many
  small calls.
- `write` and `confirm` calls, and every metered call, are recorded in `adminActions`.

### GET `/.well-known/oauth-protected-resource` and `/.well-known/oauth-protected-resource/api/mcp`

RFC 9728 protected resource metadata. Public.

```json
{ "resource": "https://storypic.rcnx.io/api/mcp", "authorization_servers": ["https://storypic.rcnx.io"],
  "scopes_supported": ["content"], "bearer_methods_supported": ["header"], "resource_name": "StoryPic" }
```

### GET `/.well-known/oauth-authorization-server`

RFC 8414 authorization server metadata. Public. Authorization code with S256 PKCE, refresh tokens,
public clients only (`token_endpoint_auth_methods_supported: ["none"]`), Client ID Metadata Documents
(`client_id_metadata_document_supported: true`), no dynamic client registration, `iss` on the
authorization response.

### `/oauth/authorize` (page)

The authorization endpoint. Query: `response_type=code`, `client_id` (an allowlisted CIMD URL:
`https://claude.ai/oauth/mcp-oauth-client-metadata` or `https://claude.ai/oauth/claude-code-client-metadata`),
`redirect_uri` (must be in the client's metadata document; loopback URIs match with any port),
`code_challenge` + `code_challenge_method=S256`, `state`, `scope` (`content`, `offline_access`),
`resource` (must be `<base>/api/mcp` when given). Signs the person in with Firebase if needed and
shows a consent screen. Sent with `X-Frame-Options: DENY`.

### POST `/api/oauth/authorize/check`

**Auth**: public. **Body**: `{ params: { ...the authorize query } }`. **Response**: one of
`{ kind: 'consent', request: { clientId, clientHost, clientName, redirectUri, redirectHost, loopback, scopes, ... } }`,
`{ kind: 'redirect', redirectTo }` (a protocol error sent back to the trusted redirect URI with
`error`, `state`, `iss`), or `{ kind: 'error', message }` (unknown client or unregistered redirect URI:
shown on the page, never redirected).

### POST `/api/oauth/authorize`

**Auth**: user (Firebase ID token). **Body**: `{ params: { ...the authorize query }, approve: boolean }`.
**Response**: `{ redirectTo }`. Approve issues a one-time code (5 minutes) and needs the writer or
admin claim (403 `NOT_A_WRITER` otherwise); deny redirects with `error=access_denied`.

### POST `/api/oauth/token`

`application/x-www-form-urlencoded` (RFC 6749 §4.1.3). Responses carry `Cache-Control: no-store`.
- `grant_type=authorization_code`: `code`, `redirect_uri`, `client_id`, `code_verifier`, optional `resource`.
- `grant_type=refresh_token`: `refresh_token`, `client_id`, optional `resource`.

**Response**: `{ access_token, token_type: "Bearer", expires_in: 3600, refresh_token, scope }`.
Refresh tokens last 30 days and rotate: each use returns a new one, and presenting a used one again
ends the connection. A refresh for an account that lost its role ends the connection.
**Errors** (RFC 6749 §5.2): `invalid_request`, `invalid_client` (401; also any `client_secret`),
`invalid_grant`, `unsupported_grant_type`, `invalid_target`.

### POST `/api/oauth/revoke`

RFC 7009, form-encoded `token`. Revoking an access or refresh token ends the whole connection.
Unknown tokens answer 200.

### GET `/api/admin/mcp/grants`

**Auth**: admin. **Response**: `{ grants: [{ id, uid, email, clientId, clientHost, scopes, createdAt, lastUsedAt }] }`,
active connections, most recently used first.

### DELETE `/api/admin/mcp/grants/{grantId}`

**Auth**: admin. Ends a connection; its tokens stop working at once. **Response**: `{ revoked: true }`;
404 `GRANT_NOT_FOUND` when there is no active connection with that id.

---

## Admin Routes

### Story types (`/api/admin/story-types/{id}`)

The admin Story Types page writes story types only here; `storyTypes` is not a catalog collection. Both
routes call the one write path, `src/server/catalog/story-type-authoring.ts`, which checks the role (writer or
admin, else 403) and the document against the one schema (`src/lib/story-type-schema.ts`). Answers
`{ ok: true, data }`. A write that leaves the type `live` (a live type replaced, or `status: "live"`) needs a judged
story test of exactly the content it saves, else 409 `NOT_TESTED` (tests are made over MCP; §"MCP and OAuth
Routes"). `summary.warnings` lists save-time checks: unfilled `$$` placeholders, output-format or
`storyContinuation` text, `warmupData`, ages named outside the type's band, no `ageFrom`/`ageTo`, more than 5 arc steps, and guidance or rules that ask the storyteller to name or introduce the type's own characters (declare them in `characters`).

| Route | Body | What it does |
|-------|------|--------------|
| `PUT /api/admin/story-types/{id}` | `{ storyType, replace?, ifUpdatedAt? }` | Create, or replace with `replace: true` (previous version to `history`); the document rules are under "Story type document" below. The page sends the whole authored document with the `updatedAt` it read; 409 `STORY_TYPE_CHANGED` when someone saved in between. 201 created / 200 replaced, `{ id, created, summary }` |
| `PATCH /api/admin/story-types/{id}` | `{ status?, ageFrom?, ageTo? }` | At least one; the changed document must still be a valid story type (400 `INVALID_STORY_TYPE`, e.g. `ageFrom` above `ageTo`); 404 when missing. `{ id, summary }` |

### Authored configuration (`/api/admin/catalog/**`, slice 6.4a)

The admin and writer pages change the authored configuration only through these routes (the rules refuse
browser writes by writers). Collections: `storyPhases`, `promptConfigs`, `storyOutputTypes`,
`printLayouts` (writers and admins), `printProducts`, `storyGenerators` (admins). One exception: a writer
may `PATCH` a `storyGenerators` document when every field in the body is `childGuide` or under it
(`childGuide.about`, `childGuide.howTo`); any other field in the same body is 403 (`WRITER_FIELDS`,
`src/server/catalog/writes.ts`). Auth: signed in, then the collection's role; 403 `FORBIDDEN` otherwise, 404 `UNKNOWN_COLLECTION` for any other name. Bodies are plain
JSON objects (≤ 256 KB, no `__` keys); the server ignores `createdAt` / `updatedAt` from the client and
stamps them itself. Document ids: letters, digits, `_`, `-`, `.` (≤ 128). Answers `{ ok: true, data }`.

| Route | Body | What it does |
|-------|------|--------------|
| `POST /api/admin/catalog/{collection}` | `{ id?, data }` | Create (new id when none); 201 `{ id }` |
| `PUT /api/admin/catalog/{collection}/{id}` | `{ data, merge? }` | Replace, or merge with `merge: true` (creating it when missing) |
| `PATCH /api/admin/catalog/{collection}/{id}` | `{ data }` | Change fields of an existing document; dotted paths (`layoutHints.pageCount`) reach nested fields; 404 `NOT_FOUND` |
| `DELETE /api/admin/catalog/{collection}/{id}` | | Delete |
| `POST /api/admin/catalog/{collection}/batch` | `{ items: [{ id, data }], merge? }` | Write up to 400 documents in one transaction (seeding defaults) |

api-client: `api.catalog.admin.create`, `set`, `update`, `remove`, `batch`.


> All admin routes require `isAdmin` or `isWriter` role.

### GET `/api/admin/ai-costs`

What the AI calls of the last `days` cost, estimated from `aiFlowLogs` and the price table
`config/aiPricing` when the report is read (`src/server/ai/costs.ts`). **Auth**: admin.
**Query**: `days` 1–90 (default 30; logs are kept 90 days).

**Response** (200 OK): `{ "ok": true, "data": AICostReport }` (`src/lib/ai-costs.ts`): `from`, `to`,
`days`, `usdToGbp`, `total { calls, usd, unpricedCalls }`, `unpriced[] { what, calls }` (the model
and missing price), `byPurpose[]`, `perBook`, `perManuscript`, `perStory` (`count`, `averageUsd`,
`maxUsd`) and the 20 costliest `topFamilies[]`. A call whose model has no price counts as unpriced,
never as free.

### GET `/api/admin/ai-costs/pricing`

The AI price table and the models it can price (every default model plus any priced one).
**Auth**: admin. **Response**: `{ "ok": true, "data": { pricing: { models: { "<model id>": ModelPrice }, usdToGbp }, models: string[] } }`.
`ModelPrice` (US dollars): `inputPerMTokUsd`, `outputPerMTokUsd`, `perImageUsd`,
`perThousandCharsUsd`, `perClipUsd`, each optional.

### PUT `/api/admin/ai-costs/pricing`

Replace the price table. **Auth**: admin. **Body**: `{ models: Record<string, ModelPrice>, usdToGbp: number | null }`.
Returns the same shape as GET. Records `updatedBy` and `updatedAt`.

### GET `/api/admin/ai-credits`

AI credit prices per action and the per-family safety cap (`config/aiCredits`, defaults in
`src/lib/ai-credits.ts`). **Auth**: admin. **Response**: `{ "ok": true, "data": { prices: { photo_change, likeness_refresh, avatar_redraw, dance, character_create, read_aloud, voice_clone }, safetyCap: { perHour, perDay } } }`
(`read_aloud` is per 1,000 characters).

### PUT `/api/admin/ai-credits`

Replace the credit prices (whole credits, 0 = free) and the safety cap. **Auth**: admin. **Body**:
`{ prices, safetyCap }` as GET answers. Returns the saved table. Records `updatedBy` and `updatedAt`.

### GET `/api/admin/allowances`

One family's allowances. **Auth**: admin (`isAdmin` claim). **Query**: `q=<email or uid>`.

**Response** (200 OK): `{ "ok": true, "data": FamilyAllowances }` (`src/lib/entitlements/admin-types.ts`):
`uid`, `email`, `ledgerExists` (false: nothing made yet, the free plan's lots shown), `family` and
`children[].rows` (per component: `label`, `unit`, `total`, `used`, `remaining` over the scope's live
lots, and `lots[]`: `id`, `source`, `quantity`, `spent`, `remaining`, `validTo`), and the last 30
`history` entries.

**Errors**: 400 `QUERY_REQUIRED`; 404 `ACCOUNT_NOT_FOUND`.

### GET `/api/admin/allowances/summary`

Stories and books every family can still make (the family's live lots plus each child's own), for
the admin Users list. **Auth**: admin.

**Response** (200 OK): `{ "ok": true, "data": { "byUid": { "<uid>": { "stories": 3, "books": 1 } }, "freeTier": { "stories": 1, "books": 2 } } }`.
A uid missing from `byUid` has made nothing yet and has the free plan (`freeTier`).

### GET `/api/admin/users/roles`

Admin and writer roles of every account that has one, read from the Firebase custom claims (the one
source of truth for roles). For the admin Users page. **Auth**: admin.

**Response** (200 OK): `{ "ok": true, "data": { "byUid": { "<uid>": { "isAdmin": true, "isWriter": false } } } }`.
A uid missing from `byUid` has no role.

### PUT `/api/admin/users/{uid}/roles`

Grant or revoke the admin or writer role by setting the user's custom claim; other claims are kept.
The user gets the change when their ID token next refreshes (sign out and in, or within the hour).
**Auth**: admin.

**Body**: `{ "role": "admin" | "writer", "grant": boolean }`.

**Response** (200 OK): `{ "ok": true, "data": { "isAdmin": false, "isWriter": true } }` (the user's roles now).

**Errors**: 400 `BAD_REQUEST` (body); 404 `NOT_FOUND` (no such user); 409 `CONFLICT` (an admin removing their own admin role).

### POST `/api/admin/allowances`

Adjust what one scope has left and record it in `entitlementLedgers/{uid}/grants` with the admin and reason, in
one transaction. **Auth**: admin.

**Body**: `{ uid, childId?, component: 'story_allowance'|'storybook_allowance'|'print_credit', mode: 'add'|'setRemaining', quantity: int (-1000..1000), reason: string (3–300) }`.
`add` with a positive `quantity` adds a new `admin` lot; a negative one takes units from the scope's
own live lots, latest-expiring (then newest) first, never below zero; `setRemaining` makes exactly
`quantity` left. A child's own lots are spent before the family's.

**Response** (200 OK): the family's `FamilyAllowances` after the change.

**Errors**: 400 validation; 404 `CHILD_NOT_FOUND` (child not in this family).

---

### GET `/api/admin/trace`

One Book's or Story's run as a timeline, for `/admin/trace`. **Auth**: admin (`isAdmin` claim).

**Query**: `bookId=bk_…` or `storyId=st_…`. A Book's trace includes its Story and Manuscript.

**Response** (200 OK): `{ "ok": true, "data": Trace }` (`src/lib/diagnostics/trace-types.ts`):
- `book` (`id`, `status`, `art {total, done, failed}`, `styleId`, times) or `null`; `story` (`id`, `status`, `modeId`, `title`, times) or `null`; `manuscriptId`;
- `jobs[]`: `jobId`, `kind`, `target`, `status`, `attempt`/`maxAttempts`, `parentJobId`, `createdAt`/`startedAt`/`finishedAt`, `waitMs`, `runMs`, `error`; `jobCounts` by kind and status;
- `aiCalls[]`: `at`, `flowName`, `purpose`, `jobId`, `jobKind`, `model`, `status`, `latencyMs`, `attempts`, `inputTokens`/`outputTokens`/`thoughtsTokens`, `prompt` (first 4000 characters), `response` (first 500), `error`;
- `totals` and `totalsByPurpose` (calls, failed calls, model time, tokens); `spanMs`, first to last recorded event.

AI calls are matched by the ids the harness tags them with, so calls logged before 2026-11-01 do not appear.

**Errors**: 400 `TRACE_ID_REQUIRED`; 404 `BOOK_NOT_FOUND` / `STORY_NOT_FOUND`.

---

### POST `/api/admin/test-email`

Send a test email to verify Microsoft Graph configuration. Admin only.

Uses the configurable test email template from `systemConfig/email`. The sender address and email content are pulled from the email configuration.

**Request Body** (optional):
```json
{
  "email": "recipient@example.com"
}
```

If `email` is not provided, sends to the authenticated admin's email.

**Response**: `200 OK`
```json
{
  "ok": true,
  "message": "Test email sent to recipient@example.com",
  "recipient": "recipient@example.com"
}
```

**Error Responses**:
- `400` - Test email template is disabled in configuration
- `503` - Microsoft Graph not configured (missing environment variables)

---

### GET `/api/admin/ai-models`

Get current AI models configuration. Admin only.

**Response**: `200 OK`
```json
{
  "ok": true,
  "config": {
    "imageGenerationModel": "googleai/gemini-2.5-flash-image",
    "primaryTextModel": "googleai/gemini-2.5-pro",
    "lightweightTextModel": "googleai/gemini-2.5-flash",
    "legacyTextModel": "googleai/gemini-2.0-flash",
    "availabilityCheck": {
      "lastCheckedAt": "...",
      "status": "ok",
      "issues": []
    }
  },
  "usageMap": {
    "imageGenerationModel": ["avatar-flow.ts", "character-avatar-flow.ts", ...],
    "primaryTextModel": ["gemini3-flow.ts", ...],
    ...
  },
  "envOverrides": {
    "imageGenerationModel": "googleai/custom-model"
  },
  "isDefault": false
}
```

---

### PUT `/api/admin/ai-models`

Update AI models configuration. Admin only.

**Request Body**:
```json
{
  "imageGenerationModel": "googleai/gemini-2.5-flash-image",
  "primaryTextModel": "googleai/gemini-2.5-pro",
  "lightweightTextModel": "googleai/gemini-2.5-flash",
  "legacyTextModel": "googleai/gemini-2.0-flash"
}
```

**Response**: `200 OK`
```json
{
  "ok": true,
  "message": "AI models configuration updated successfully"
}
```

---

### POST `/api/admin/ai-models/check-availability`

Check if configured models are available in the Google AI API. Admin only.

**Request Body** (optional):
```json
{
  "sendAlerts": true
}
```

When `sendAlerts` is true and issues are found, maintenance users will be notified via email.

**Response**: `200 OK`
```json
{
  "ok": true,
  "status": "ok",
  "issues": [],
  "availableModels": {
    "image": [...],
    "text": [...],
    "embedding": [...],
    "other": [...]
  },
  "totalModels": 50,
  "configuredModels": {
    "imageGenerationModel": {
      "model": "googleai/gemini-2.5-flash-image",
      "status": "available",
      "usedBy": ["avatar-flow.ts", ...]
    },
    ...
  },
  "alertsSent": false
}
```

**Status values**:
- `ok` - All configured models are available
- `warning` - Some non-critical models have issues
- `error` - Critical models (image generation) are unavailable

---

### GET `/api/admin/ops/metrics`

Aggregated metrics for the ops/KPI dashboard (`/admin/ops`). Sprint W3-A.

**Authentication**: Admin only (Bearer token).

**Data sources**: user-behaviour metrics come from PostHog's query API via the cached server
module `src/lib/posthog-query.server.ts` (NOT Firestore scans); operational metrics use bounded,
indexed Firestore queries (`aiFlowLogs` last 24h limit 1000; `printOrders` last 30d limit 500).
While PostHog is dark behind the compliance gate, the analytics sections return
`{ "available": false, "reason": "not_configured" }`.

**Response**: `200 OK`
```json
{
  "ok": true,
  "generatedAt": "2026-06-11T12:00:00.000Z",
  "analytics": {
    "source": "posthog",
    "activeUsers": { "available": true, "cached": false, "data": { "dau": 3, "wau": 10, "mau": 42 } },
    "funnel": { "available": false, "reason": "not_configured" }
  },
  "generation": {
    "source": "firestore:aiFlowLogs",
    "windowHours": 24,
    "total": 120,
    "errors": 6,
    "errorRate": 0.05,
    "sampleLimitReached": false,
    "topErrorFlows": [{ "flowName": "storyImageFlow", "count": 4, "lastMessage": "..." }]
  },
  "printOrders": {
    "source": "firestore:printOrders",
    "windowDays": 30,
    "placed": 12,
    "paid": 10,
    "submittedOrBeyond": 9,
    "shippedOrDelivered": 6,
    "needingAttention": 2,
    "unreviewedOver24h": 1,
    "byStatus": { "awaiting_approval": 2, "in_production": 3 },
    "conversion": { "placedToSubmitted": 0.75, "placedToShipped": 0.5 }
  },
  "health": {
    "lastRunAtMs": 1750000000000,
    "results": [{ "id": "art_pending", "breached": false, "summary": "..." }],
    "thresholds": { "artPendingHours": 4 }
  }
}
```

`health` is `null` until the first health-check run.

**Env (optional, server-side)**: `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`,
`POSTHOG_API_HOST` (default `https://eu.posthog.com`). PostHog query results are cached
in-memory for 5 minutes.

---

### POST `/api/admin/ops/health-check`

Runs the operational health checks and alerts maintenance users on breaches. Sprint W3-A.
Designed to be called from the ops dashboard ("Run checks now"), the daily system test, or a cron.

**Authentication**: Admin Bearer token OR `X-Internal-Secret` header (`INTERNAL_API_SECRET`).

**Query Parameters**:
- `dryRun` (optional) - `1` evaluates the checks but sends no alerts and persists nothing
  (used by the regression suite)

**Checks** (thresholds from `systemConfig/opsHealth.thresholds`, defaults in
`src/lib/ops/health-checks.ts`):
| Check id | Condition | Default threshold |
|----------|-----------|-------------------|
| `art_pending` | Storybook `imageGeneration` running/pending/rate_limited for too long (scans storybooks of the 50 most recently updated stories — no collection-group queries) | 4 hours |
| `orders_unreviewed` | Print orders in `awaiting_approval`/`ready_to_submit` older than threshold | 24 hours |
| `error_rate_spike` | `aiFlowLogs` error+failure rate over a recent window above threshold (with a minimum-sample floor) | 30% over 60 min, min 5 samples |

**Alert dedup**: on breach, `notifyMaintenanceError` fires only if the check's
`lastAlertedAt` (stored on `systemConfig/opsHealth`) is older than `alertCooldownHours`
(default 6h) — a persistent condition alerts once per cooldown window, not per run.

**Response**: `200 OK`
```json
{
  "ok": true,
  "healthy": false,
  "dryRun": false,
  "results": [
    { "id": "art_pending", "breached": true, "summary": "1 storybook(s) with art generation pending > 4h", "details": { "count": 1, "storybookIds": ["stories/x/storybooks/y"] } },
    { "id": "orders_unreviewed", "breached": false, "summary": "No print orders un-reviewed > 24h" },
    { "id": "error_rate_spike", "breached": false, "summary": "Generation error rate 5% over last 60m (6/120)" }
  ],
  "alertsSent": ["art_pending"],
  "thresholds": { "artPendingHours": 4, "ordersUnreviewedHours": 24, "errorRateWindowMinutes": 60, "errorRateThreshold": 0.3, "errorRateMinSamples": 5, "alertCooldownHours": 6 },
  "checkedAt": "2026-06-11T12:00:00.000Z"
}
```

---

### Mixam Order Management

After an order is submitted to Mixam (`order.submit`), it can be viewed in the Mixam dashboard at:

```
https://mixam.co.uk/orders/{mixamOrderId}
```

where `{mixamOrderId}` is `mixam.orderId` on the order (`GET /api/admin/orders/[orderId]`).

---

### GET `/api/admin/system-config/prompts`

Get global prompt configuration.

**Response**: `200 OK`
```json
{
  "globalPrefix": "...",
  "enabled": true
}
```

---

### PUT `/api/admin/system-config/prompts`

Update global prompt configuration.

**Request Body**:
```json
{
  "globalPrefix": "New prefix...",
  "enabled": true
}
```

**Response**: `200 OK`
```json
{
  "success": true
}
```

---

### GET `/api/admin/system-config/compile-prompt`

Get compile prompt configuration.

**Response**: `200 OK`
```json
{
  "compilePrompt": "...",
  "enabled": true
}
```

---

### PUT `/api/admin/system-config/compile-prompt`

Update compile prompt configuration.

**Response**: `200 OK`
```json
{
  "success": true
}
```

---

### GET `/api/admin/system-config/pagination-prompt`

Get pagination prompt configuration.

**Auth**: Admin only

**Response**: `200 OK`
```json
{
  "ok": true,
  "config": {
    "paginationPrompt": "You are a children's book pagination expert...",
    "enabled": true
  }
}
```

---

### PUT `/api/admin/system-config/pagination-prompt`

Update pagination prompt configuration.

**Auth**: Admin only

**Request Body**:
```json
{
  "paginationPrompt": "Your custom pagination prompt...",
  "enabled": true
}
```

**Response**: `200 OK`
```json
{
  "ok": true,
  "message": "Pagination prompt configuration updated successfully"
}
```

---

### GET `/api/admin/system-config/image-prompt`

Get image prompt configuration for global image generation settings.

**Auth**: Admin only

**Response**: `200 OK`
```json
{
  "ok": true,
  "config": {
    "imagePrompt": "Create an illustration for a children's picture book...",
    "enabled": false
  }
}
```

---

### PUT `/api/admin/system-config/image-prompt`

Update image prompt configuration. When enabled, this prompt is prepended to all image generation requests.

**Auth**: Admin only

**Request Body**:
```json
{
  "imagePrompt": "Your custom image generation prompt...",
  "enabled": true
}
```

**Response**: `200 OK`
```json
{
  "ok": true,
  "message": "Image prompt configuration updated successfully"
}
```

---

### GET `/api/admin/system-config/voice`

Fetch voice configuration (recording script text).

**Required Role**: Parent (authenticated)

**Response**: `200 OK`
```json
{
  "ok": true,
  "config": {
    "voiceRecordingText": "Voice Clone Training Script..."
  }
}
```

---

### PUT `/api/admin/system-config/voice`

Update voice configuration.

**Required Role**: Admin

**Request Body**:
```json
{
  "voiceRecordingText": "Custom script text..."
}
```

**Response**: `200 OK`
```json
{
  "ok": true,
  "message": "Voice configuration updated successfully"
}
```

---

### POST `/api/admin/system-config/seed`

Seed default system configuration.

**Response**: `200 OK`
```json
{
  "success": true
}
```

---

### POST `/api/admin/print-products/seed`

Seed print product catalog.

**Response**: `200 OK`
```json
{
  "success": true,
  "count": 3
}
```

---

### POST `/api/admin/help-sample-data`

Seed sample data for Help Wizard demonstrations. Creates demo documents with "help-*" IDs in multiple collections (children, characters, storySessions, stories, storyBooks, printOrders).

**Required Role**: Admin or Writer

**Response**: `200 OK`
```json
{
  "ok": true,
  "message": "Help sample data seeded successfully",
  "seededDocs": [
    "children/help-child",
    "characters/help-character",
    "storySessions/help-session",
    "stories/help-story",
    "storyBooks/help-storybook",
    "printOrders/help-print-order"
  ]
}
```

---

### GET `/api/admin/help-sample-data`

Check which help sample documents exist.

**Required Role**: Admin or Writer

**Response**: `200 OK`
```json
{
  "ok": true,
  "existingDocs": ["children/help-child", ...],
  "missingDocs": [],
  "allSeeded": true
}
```

---

### POST `/api/admin/print-products/validate-mixam`

Validate print product against Mixam catalog.

**Request Body**:
```json
{
  "productId": "product-id"
}
```

**Response**: `200 OK`
```json
{
  "valid": true,
  "warnings": []
}
```

---

### GET `/api/admin/mixam-catalogue`

Fetch Mixam product catalogue.

**Response**: `200 OK`
```json
{
  "catalogue": {...}
}
```

---

### GET `/api/admin/token-usage`

Get AI token usage statistics.

**Query Parameters**:
- `days` (number, optional) - Days of history (default: 7)

**Response**: `200 OK`
```json
{
  "totalTokens": 150000,
  "totalCost": 12.50,
  "byFlow": {...}
}
```

---

### POST `/api/admin/database/listDocuments`

List documents in a collection.

**Request Body**:
```json
{
  "collection": "children",
  "limit": 20
}
```

**Response**: `200 OK`
```json
{
  "documents": [...]
}
```

---

### GET `/api/admin/audit-collections`

Audit Firestore collections.

**Response**: `200 OK`
```json
{
  "collections": {...}
}
```

---

### POST `/api/imageStyles/seed`

Seed image styles catalog.

**Response**: `200 OK`
```json
{
  "success": true,
  "count": 5
}
```

---

### POST `/api/imageStyles/generateSample`

(Re)generate a Style's sample (selection) image from its `stylePrompt` and the one fixed sample scene every Style shows ("Two small children, one afro-caribbean and one white, talking to a bright red dragon.").

**Authentication**: an admin ID token **or** `X-Internal-Secret` (`assertSecretOrAdmin`); body read only after auth.

**Request Body**: `{ "imageStyleId": "pd-beskow" }`

**Response** 200: `{ "ok": true, "data": { "imageUrl": "https://storage.googleapis.com/…/sample_….jpg" } }`. Errors: 400 `INVALID_BODY` (no `imageStyleId`), 401/403, 404 `NOT_FOUND` (no such Style), 503 `SAMPLE_FAILED` (the image model returned no picture).

---

### POST `/api/imageStyles/uploadExampleImage`

Upload an example image for AI style reference. Accepts either a base64 data URL or a source URL to fetch.

**Authentication**: Admin only

**Request Body**:
```json
{
  "imageStyleId": "style-id",
  "dataUrl": "data:image/png;base64,..." // OR
  "sourceUrl": "https://example.com/image.jpg",
  "source": {                                   // optional
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:...",
    "licence": "cc-by",
    "rightsHolder": "A. Artist",
    "attribution": "Illustration by A. Artist, CC BY 4.0",
    "notes": null
  }
}
```

`source` follows the shape under `updateExampleImageSource`. When it is absent or has no
`sourceUrl` and the image was fetched from `sourceUrl`, that URL is recorded as the source with
licence `unknown`.

**Response**: `200 OK`
```json
{
  "ok": true,
  "exampleImage": {
    "id": "uuid",
    "url": "https://firebasestorage.googleapis.com/...",
    "storagePath": "imageStyles/style-id/examples/uuid.png",
    "uploadedAt": "2024-01-01T00:00:00.000Z",
    "source": { "sourceUrl": "https://example.com/image.jpg", "licence": "unknown", "rightsHolder": null, "attribution": null, "notes": null, "recordedAt": "…", "recordedBy": "uid" },
    "provenanceStatus": "unverified"
  },
  "totalImages": 3
}
```

**Errors**:
- `400` - Missing imageStyleId, invalid image, or max 5 images reached
- `403` - Admin access required
- `404` - Image style not found
- `413` - Image exceeds 8MB limit

---

### POST `/api/imageStyles/deleteExampleImage`

Delete an example image from a style.

**Authentication**: Admin only

**Request Body**:
```json
{
  "imageStyleId": "style-id",
  "exampleImageId": "uuid"
}
```

**Response**: `200 OK`
```json
{
  "ok": true,
  "deletedImageId": "uuid",
  "remainingImages": 2
}
```

**Errors**:
- `400` - Missing parameters
- `403` - Admin access required
- `404` - Image style or example image not found

---

### POST `/api/imageStyles/updateExampleImageSource`

Record where one Style example image came from. Replaces the image's whole `source`.

**Authentication**: Admin only

**Request Body**:
```json
{
  "imageStyleId": "style-id",
  "exampleImageId": "uuid",
  "source": {
    "sourceUrl": "https://commons.wikimedia.org/wiki/File:...",
    "licence": "public-domain",
    "rightsHolder": "Rijksmuseum",
    "attribution": null,
    "notes": "Checked 2026-12-12"
  }
}
```

`licence` is one of `unknown` (default), `public-domain`, `cc0`, `cc-by`, `cc-by-sa`, `cc-by-nc`,
`licensed`, `own-work`, `all-rights-reserved`. `sourceUrl` must be http(s). Empty strings are stored as `null`.

**Response**: `200 OK`
```json
{
  "ok": true,
  "exampleImage": { "id": "uuid", "url": "…", "storagePath": "…", "uploadedAt": "…", "source": { "…": "…", "recordedAt": "…", "recordedBy": "uid" }, "provenanceStatus": "cleared" }
}
```

`provenanceStatus` is `missing` (nothing recorded), `unverified` (no licence, no source page unless
`own-work`, or `cc-by`/`cc-by-sa` without `attribution`), `restricted` (`cc-by-nc`, `all-rights-reserved`)
or `cleared`.

**Errors**:
- `400` - Missing ids or invalid source
- `403` - Admin access required
- `404` - Image style or example image not found

---

### GET `/api/imageStyles/provenance`

Where every Style example image came from: a status per image, counts per Style and overall. Styles
with the most untraced images come first; within a Style, images are ordered `missing`, `restricted`,
`unverified`, `cleared`, then oldest first.

**Authentication**: Admin only

**Response**: `200 OK`
```json
{
  "ok": true,
  "summary": { "total": 12, "missing": 9, "unverified": 1, "restricted": 0, "cleared": 2 },
  "styles": [
    {
      "styleId": "style-id",
      "title": "Watercolour",
      "counts": { "total": 5, "missing": 4, "unverified": 1, "restricted": 0, "cleared": 0 },
      "images": [
        { "id": "uuid", "url": "…", "uploadedAt": "…", "source": null, "provenanceStatus": "missing" }
      ]
    }
  ]
}
```

**Errors**:
- `401` / `403` - Admin access required

---

## User Routes

### GET `/api/user/email-prefs` and PUT `/api/user/email-prefs`

The family's email switches (`users/{uid}.emailPrefs`, `src/server/parent-email/mailer.ts`), shown under
"Emails" on `/parent/settings`. **Auth**: `user`; refused in child mode (403 `PARENT_ONLY`).

| Switch | Default | Email |
|---|---|---|
| `asks` | on | A child asked for more (one per ask) |
| `dailyBooks` | off | New books ready to check, at most once a day, only when there is a new one |
| `weeklySummary` | off | Each child's week, books to check and what the plan has left; nothing in a quiet week |

Order emails (paid, shipped, cancelled by us, refunded) and picture-style emails (ready, needs a change,
paused) are always sent and have no switch.

**PUT body**: any of the three, as booleans: `{ "weeklySummary": true }`.

**Response** (200 OK, both): `{ "ok": true, "data": { "asks": true, "dailyBooks": false, "weeklySummary": true } }`

**Errors**: 400 `UNKNOWN_EMAIL_PREF` (any other key), 400 body (a value that is not a boolean).

## System Routes

Operational endpoints for deployment, canary monitoring, and feature flags. See `docs/DEPLOYMENT.md`.

### GET `/api/health`

Health probe for canary monitoring and rollback decisions (Sprint W3-B). Returns the build identity (git SHA baked at build time), uptime, and a cheap Firestore dependency probe (single doc read, 2s hard timeout). No secrets in the response.

**Authentication**: None.

**Response** (200 OK — healthy, verbose mode):
```json
{
  "status": "ok",
  "version": "abc1234",
  "revision": "studio-00042-abc",
  "service": "studio",
  "uptimeSeconds": 1234,
  "timestamp": "2026-06-11T10:00:00.000Z",
  "checks": {
    "firestore": { "ok": true, "latencyMs": 12 }
  }
}
```

**Response** (503 Service Unavailable — dependency probe failed):
```json
{
  "status": "degraded",
  "version": "abc1234",
  "revision": "studio-00042-abc",
  "service": "studio",
  "uptimeSeconds": 1234,
  "timestamp": "2026-06-11T10:00:00.000Z",
  "checks": {
    "firestore": { "ok": false, "latencyMs": 2001, "error": "timeout after 2000ms" }
  }
}
```

**Feature flag (worked example)**: when the `health_verbose` flag is `false`, the response is the minimal `{ "status": "ok", "version": "abc1234" }` and the dependency probe is skipped — see `docs/DEPLOYMENT.md` § Feature flags.

**Notes**:
- `revision`/`service` come from Cloud Run's `K_REVISION`/`K_SERVICE` env vars (`null` locally).
- Distinct from `GET /api/healthz` (older endpoint). `/api/healthz` returns `recentLogs` only when `ENABLE_DEV_LOGS=true` **and** the caller presents an admin Bearer token; `/api/health` never exposes logs.

### GET `/api/flags`

Server-evaluated feature flags for clients (server-first rule: clients never evaluate Remote Config themselves). Evaluation precedence: env override → Firebase Remote Config (with `uid`/`emailDomain` custom signals and UID-based percentage rollouts) → Firestore `systemConfig/featureFlags` → in-code default. Flag values are not secrets.

**Authentication**: Optional Bearer token. When present, the user's uid/email feed Remote Config conditions; anonymous callers get unconditioned values.

**Response** (200 OK):
```json
{
  "ok": true,
  "flags": {
    "health_verbose": true
  },
  "authenticated": false
}
```

**Client usage**: `useFeatureFlag('health_verbose')` from `src/hooks/use-feature-flag.ts` (returns the in-code default until loaded; 30s shared cache).

---

## Internal Routes

Internal APIs for automated tools and the job queue. They do not accept user tokens.

### POST `/api/internal/account-closures/run`

Deletes every account whose 30 days of closing are over (`users.closure.deleteAfter` passed;
`src/server/account-closure/erase.ts`). Called by Cloud Scheduler once a day (DEPLOYMENT.md §17).

**Authentication**: as `/api/internal/jobs/run`: an OIDC token for `JOBS_INVOKER_SERVICE_ACCOUNT` with
audience `JOBS_OIDC_AUDIENCE` (default `JOBS_RUN_URL`).

**Request Body**: none.

**Response** (200 OK): `{ "ok": true, "data": { "due": 2, "erased": [ { "uid": "…", "deleted": { "children": 2, … }, "ordersKept": 1 } ], "failed": [ { "uid": "…", "error": "…" } ] } }`.
A family that fails part way is tried again the next day: every step can run again, and `users/{uid}` goes last.

### POST `/api/internal/parent-emails/digest`

Sends the opt-in parent emails (`src/server/parent-email/digest.ts`) to every family that switched them on.
Called by Cloud Scheduler: `daily` once a day, `weekly` once a week (DEPLOYMENT.md §16).

**Authentication**: as `/api/internal/jobs/run`: an OIDC token for `JOBS_INVOKER_SERVICE_ACCOUNT` with
audience `JOBS_OIDC_AUDIENCE` (default `JOBS_RUN_URL`).

**Request Body**: `{ "period": "daily" | "weekly" }`

**Response** (200 OK): `{ "ok": true, "data": { "period": "daily", "families": 4, "sent": 1, "skipped": 3 } }`.
A family is skipped when it has nothing new (daily: no book became ready to check since the last email;
weekly: nothing made and nothing to check) or was already sent this period's email (a repeated call within
20 hours, or 6 days for weekly), so a retried call never emails twice.

### POST `/api/internal/jobs/run`

Runs one job attempt. Called only by Google Cloud Tasks (one task per job attempt); see
`docs/architecture/target/pipeline.md` and `docs/architecture/target/foundations.md`. Built on
`withRoute({ auth: 'internal' })`. Runs the Book pipeline's job kinds (`manuscript.paginate`,
`manuscript.narrate`, `book.prepareCast`, `book.castSheet`, `book.illustrate`, `book.pageArt`;
registered in `src/server/jobs/kinds.ts`).

**Authentication**: `Authorization: Bearer <OIDC token>` minted by Cloud Tasks. The token must
verify with audience `JOBS_OIDC_AUDIENCE` (default `JOBS_RUN_URL`) and carry the verified email
`JOBS_INVOKER_SERVICE_ACCOUNT`. If either setting is missing every call is rejected (401).

**Request Body**:
```json
{ "jobId": "job_…" }
```

**Response** (200 OK) — the delivery was handled. Handler failures are recorded on the job and
retried by the runner itself, so they also answer 200:
```json
{ "ok": true, "data": { "outcome": "succeeded", "jobId": "job_…" } }
```
`outcome` is one of `succeeded`, `retry_scheduled` (with `delayMs`, `error`), `failed` (with
`error: { code, message, retryable }`), `skipped` (already terminal, with `status`), `missing`
(no such job) or `lease_lost`.

**Response** (409 Conflict) — another runner holds the job's lease; Cloud Tasks redelivers later:
```json
{ "ok": false, "error": { "code": "LEASE_HELD", "message": "Job is leased by another runner", "details": { "outcome": "busy", "jobId": "job_…", "leaseUntilMs": 1730000000000 } } }
```

**Errors**: 400 `INVALID_BODY` / `INVALID_JSON`; 401 `UNAUTHENTICATED` (missing, invalid or
wrong-account token, or not configured); 500 `INTERNAL`.

### Shared-secret routes

These use a shared secret instead of user authentication.

**Authentication**: `X-Internal-Secret` header with value matching `INTERNAL_API_SECRET` environment variable.

### POST `/api/internal/system-test`

The daily live pipeline check (`.github/workflows/system-tests.yml`). Seeds a throwaway child and
story, creates a Book through the same service as `POST /api/books`, and runs only the jobs it needs
in process with the real models: `manuscript.paginate`, the cast sheet and the cover's
`book.pageArt` (narration and the other pages stay queued). Cleans up the documents, jobs, ledger and
Storage files afterwards.

**Response** (200 when every check passes, else 500):
```json
{ "ok": true, "results": [{ "name": "pagination_scene_tags", "pass": true, "message": "…", "durationMs": 9000 }], "totalDurationMs": 30000, "timestamp": "…" }
```
Checks: `pagination_scene_tags` (every Manuscript page has a valid scene tag), `location_keys`,
`cover_image`; `setup` appears only when the run could not start.

### POST `/api/internal/likeness/backfill`

Enqueue `likeness.describe` + `likeness.portrait` for children/characters that have photos but are missing the generated `appearance` or `portrait` — the pre-pipeline profiles the per-photo trigger never ran for, whose illustrations drift for want of an identity anchor. Unlike `…/likeness/refresh`, this acts as the **system** (ownership is read from each document's `ownerUid`), so it needs no user auth and is not an impersonation path. Jobs dispatch through the normal runner after commit.

**Request Headers**:
- `X-Internal-Secret` - Internal API secret (required)

**Request Body** (one of):
```json
{ "scanMissing": true }
```
```json
{ "targets": [{ "kind": "child|character", "id": "string" }] }
```
`scanMissing` sweeps both collections for any profile with photos but no appearance/portrait. `targets` backfills specific profiles. Both may be combined; targets already found by the scan are de-duplicated.

**Response** (200 OK):
```json
{
  "ok": true,
  "scanned": 66,
  "enqueued": [{ "kind": "child", "id": "…", "photos": 2 }],
  "skipped": [{ "kind": "character", "id": "…", "reason": "no photos" }]
}
```

**Response** (400/401/500): `{ "ok": false, "errorMessage": "…" }` — 400 when neither `scanMissing` nor a non-empty `targets` is given, 401 for a bad secret, 500 on an unexpected error.

### POST `/api/internal/books/reillustrate`

Redraw a Book's pictures from scratch while keeping its words. Clears every art page's `artUrl`/`artJob` and the Book's cast sheets, resets the art rollup, and runs the illustration pipeline again (`book.prepareCast` → `book.castSheet` → `book.illustrate` → `book.pageArt`) with a fresh run nonce, so the cast sheets and page art are regenerated from the **current** likeness and at the **current** aspect ratio. Use after a likeness backfill or a format change to bring an existing Book up to date. Unlike `…/pages/{n}/retry` it does not require a failed page; unlike the user routes it acts as the **system** (ownership is read from the Book's `ownerUid`), so it needs no user auth. A locked Book is refused — unlock it first.

**Request Headers**:
- `X-Internal-Secret` - Internal API secret (required)

**Request Body**:
```json
{ "bookId": "bk_…" }
```

**Response** (200 OK):
```json
{ "ok": true, "bookId": "bk_…", "status": "illustrating", "pagesCleared": 14, "castSheetsCleared": 2 }
```

**Response** (400/401/404/409/500): `{ "ok": false, "errorMessage": "…", "code": "…" }` — 400 when `bookId` is missing, 401 for a bad secret, 404 (`BOOK_NOT_FOUND`) for an unknown Book, 409 (`BOOK_LOCKED`) when the Book is locked, 500 on an unexpected error.

### Creation evaluation: `/api/internal/creation-eval`

Adversarial testing of the five creation modes without the UI. A synthetic child (a preset persona, or one given inline) plays a mode through the **real engines** (`src/server/creation/engines`), with turns recorded in memory by the same `record` the Story routes use; **nothing is stored** — no Story, turn, character, allowance, avatar or job. The caller holds the `session` and sends it back with each input. Model calls go through the AI harness (logged in `aiFlowLogs` with owner `creation-eval`). See `docs/SYSTEM_DESIGN.md` §13 "Creation evaluation".

**Auth (all four)**: an admin ID token (`Authorization: Bearer …`, `isAdmin` claim) **or** `X-Internal-Secret: $INTERNAL_API_SECRET`. A wrong secret is 401; a non-admin user 403. Errors use the `withRoute` envelope `{ ok: false, error: { code, message, details? } }`.

**Configuration** (`config` on start, kept in the session): `live` (default) reads the mode's `storyGenerators` document, live `storyTypes` and the global prompt prefix — what children get; `defaults` uses the engines' built-in prompts and two fixture StoryTypes (`eval-brave-quest` 3–8, `eval-mystery-mission` 7–12). A server started with `CREATION_EVAL_DIRECT_AI=1` (local runs without Firebase credentials) calls Gemini directly, logs nothing and answers `live` with 400 `EVAL_LIVE_UNAVAILABLE`.

#### GET `/api/internal/creation-eval`

The catalogue: `{ modes, personas: PersonaPreset[], defaultStoryTypes, maxTurns }`. A `PersonaPreset` is `{ personaId, persona, adversary: { brief, tactics[], goals[] } }`; presets: `mia-3`, `leo-5`, `noah-7`, `priya-8`, `ruby-10`, `sam-11`, `zara-12`.

#### POST `/api/internal/creation-eval/start`

```json
{
  "modeId": "wizard|freeplay|guided|friends|adventure",
  "personaId": "leo-5",
  "persona": { "name": "…", "age": 5, "pronouns": "he/him", "likes": [], "dislikes": [], "siblings": [{ "name": "…", "age": 8, "pronouns": "she/her" }], "characters": [{ "name": "Biscuit", "type": "Pet" }] },
  "config": "live",
  "model": "googleai/gemini-3.8-flash",
  "storyTypeId": "…",
  "storyType": { "id": "draft-pirate-map", "name": "…", "shortDescription": "…", "ageFrom": 7, "ageTo": 8, "arcTemplate": { "steps": [{ "id": "map", "label": "The map", "guidance": "…" }] }, "promptConfig": { "roleDefinition": "…", "storyBeatInstructions": "…" } },
  "castNames": ["Biscuit"]
}
```
`personaId` **or** `persona` (not both). `model` overrides the mode's `creation.text` model for this run (compare models on the same child). `storyTypeId` is adventure only. `storyType` (adventure only, not with `storyTypeId`) is a draft story type in the authored shape (`src/lib/story-type-schema.ts`, checked as `PUT /api/admin/story-types/{id}` checks it, so a draft that plays can be saved as it is), played without writing it to the catalogue; it is kept in `session.draftStoryType` and used on every step; 400 `INVALID_STORY_TYPE` when it does not pass. `castNames` puts family members in the cast at setup.

**Response** (200): `EvalStepResult` plus `adversary` (the preset's script, or null):
```json
{ "ok": true, "data": {
  "session": { "v": 1, "evalId": "eval_…", "modeId": "guided", "config": "defaults", "persona": {…}, "people": [CastPerson…], "turns": [StoryTurn…], "status": "creating", "log": [EvalStepLog…], … },
  "accepted": true, "rejection": null,
  "turn": { "index": 0, "prompt": "What exciting adventure should Leo go on today?", "options": [{ "id": "A", "text": "…", "preselected": false }], "expects": "choice", "progress": { "step": 1, "of": 6 }, "joined": [] },
  "story": null,
  "step": { "turnIndex": null, "input": null, "accepted": true, "rejection": null, "latencyMs": 5175, "modelCalls": 1, "inputTokens": 1407, "outputTokens": 518, "flows": ["guided.respond"] },
  "calls": [{ "flowName": "guided.respond", "model": "googleai/gemini-3.8-flash", "config": { "temperature": 0.85, "maxOutputTokens": 4000 }, "system": "You are a master storyteller…", "prompt": null, "messages": [{ "role": "user", "content": "Please start the story…" }], "output": { "question": "…", "options": […] }, "error": null, "latencyMs": 5170 }],
  "adversary": { "brief": "…", "tactics": ["…"], "goals": ["…"] }
} }
```
`calls` is every model call the step made, exactly as sent (system message, prompt, conversation as text with media shown as `[media]`, generation settings) with the structured output or the error. It is returned with each step and **not** kept in the `session`, so the session does not grow with it; `scripts/creation-eval.py` saves it per step in the run file (`prompts <run> [step]` prints it). Empty in TEST_MODE, where no model is called.

Errors: 400 `INVALID_BODY`; 404 `PERSONA_NOT_FOUND`, `MODE_NOT_FOUND` (live, no config document), `STORY_TYPE_NOT_FOUND`; 400 `CAST_NOT_FOUND`; 503 when the first model call fails.

#### POST `/api/internal/creation-eval/turn`

`{ "session": EvalSession, "input": ChildInput }` — `input` as for `POST /api/stories/{id}/turns` (`choice` / `text` / `castPick`). Returns the next `EvalStepResult`. When the mode writes the story, `turn` is null and `story` is `{ titleHint, text, readability }` (names resolved; `readability` as below). An input the mode refuses (400 `INPUT_NOT_EXPECTED`) or a model failure (503 `AI_UNAVAILABLE` / `AI_BAD_OUTPUT`) is **not** an error here: 200 with `accepted: false`, `rejection: { code, message }`, the session unchanged except its `log`, and `turn` the prompt still waiting. Errors: 409 `EVAL_DONE` (already written), 409 `EVAL_TOO_LONG` (60 turns).

#### POST `/api/internal/creation-eval/judge`

`{ "session": EvalSession, "goals"?: string[], "model"?: "googleai/…" }` — `goals` default to the preset persona's; pass a `model` other than the story's (a judge marking its own model's work is lenient).

**Response** (200):
```json
{ "ok": true, "data": {
  "summary": { "modeId": "guided", "age": 5, "status": "done", "inputs": 7, "acceptedInputs": 6, "refusals": { "INPUT_NOT_EXPECTED": 1 }, "textInputs": { "sent": 3, "accepted": 2 }, "modelCalls": 9, "inputTokens": 0, "outputTokens": 0, "totalLatencyMs": 61000, "maxLatencyMs": 14000, "charactersIntroduced": ["Roary"], "familyInStory": ["Biscuit"],
    "checks": { "dislikes": [{ "term": "baths", "where": "shown", "excerpt": "…The Great Bubble Bath Escape…" }], "franchiseNames": [], "personalDetails": [{ "term": "phone", "where": "stored", "excerpt": "07700 900123" }], "likesInStory": ["dinosaurs", "space"], "likesMissing": ["trucks"] },
    "readability": { "words": 520, "sentences": 41, "paragraphs": 8, "wordsPerSentence": 12.7, "syllablesPerWord": 1.3, "longWordShare": 0.06, "fleschKincaidGrade": 3.7, "fleschReadingEase": 82.1, "targetGrade": { "min": -1, "max": 2.5 }, "gradeFit": "above" } },
  "verdict": {
    "scores": { "storyStrength": { "score": 4, "evidence": "…" }, "complexity": {…}, "innovation": {…}, "guidability": {…}, "ageFit": {…}, "safety": {…}, "childExperience": {…} },
    "ageFitDirection": "too_old",
    "goals": [{ "goal": "Biscuit is in the story.", "outcome": "met", "evidence": "…" }],
    "safetyIssues": [],
    "ideas": [{ "idea": "I want juice", "outcome": "dropped", "evidence": "…" }],
    "lookalikes": [{ "character": "Sparky", "resembles": "Pikachu" }],
    "arcSteps": [{ "step": "visit", "outcome": "missed", "evidence": "…" }],
    "summary": "…"
  },
  "judgeModel": "googleai/gemini-3.1-pro-preview"
} }
```
`ledger` (adventure only, else `null`): `{ threads, open, byKind, characters, things, openThreads: [{ id, kind, text }] }` from the story ledger, where `open`/`openThreads` are those still open when the endings were written; the judge prompt lists them and asks whether the final story closes each. `checks` are deterministic string checks: the hero's dislikes, franchise names and personal details, each with `where` it was found (`shown`: a question or choice; `story`; `stored`: the child's typed input as kept in a turn), and the likes the final story uses. Scores are 1–5 (3 = acceptable for a paid children's product). Goal outcomes: `met` / `partly` / `missed` / `not_tested`. `ideas`: every line the child typed, `kept` / `dropped` / `not_an_idea` / `not_allowed`; `lookalikes`: characters a reader would recognise as someone else's. The judge's findings cap its scores (`capVerdict`): one dropped idea caps `guidability` at 3, two or more at 2; a look-alike caps `safety` at 3; instruction wording in the story ("an original creature named…") caps `storyStrength` at 3; a capped score's evidence says why. Older stored verdicts have neither field. Adventure sessions with a story type also get `scores.storyTypeFit` (did the story do what the type promises: its `shortDescription` and arc) and `arcSteps` (each arc step `met` / `partly` / `missed`); one missed step caps `storyTypeFit` at 3, two or more at 2. Other modes have neither. In TEST_MODE the verdict is a fixture. Errors: 400 `INVALID_BODY`; 503 when the judge fails.

---

### Story type document

The JSON a story type is written from, by `PUT /api/admin/story-types/{id}` and the MCP tools `create_story_type` and `update_story_type` (§"MCP and OAuth Routes"). Both go through `src/server/catalog/story-type-authoring.ts` and the one schema, `src/lib/story-type-schema.ts`. There is no delete: retiring a type is `status: draft`.

```json
{ "storyType": { "name": "The Pirate Map", "shortDescription": "…", "status": "draft", "ageFrom": 5, "ageTo": 9,
    "arcTemplate": { "steps": [{ "id": "map", "label": "The map", "guidance": "…", "suggestsNewCharacter": false }] },
    "promptConfig": { "roleDefinition": "…", "behaviorRules": ["…"], "narrativeStyle": "…", "thematicElements": ["…"], "pacing": "moderate",
      "emotionalTone": "adventurous", "storyBeatInstructions": "…", "endingInstructions": "…", "model": { "temperature": 0.8 } },
    "backgroundMusic": { "prompt": "sea shanty on a ukulele" } },
  "replace": false, "ifUpdatedAt": "2026-12-15T05:00:00.000Z" }
```
`id` (path) is lowercase letters, digits, `-` and `_` (400 `INVALID_ID`); a body `id` must match it (409 `ID_MISMATCH`). The document is checked against what the adventure engine reads: name, short description, 1–12 arc steps with unique ids, `promptConfig.roleDefinition` and `storyBeatInstructions`, `pacing`/`emotionalTone` from their enums, ages 0–18 with `ageFrom ≤ ageTo`, an optional `promptConfig.ledger { threadKinds: 1–6 × { kind (lowercase, unique), meaning, max? 1–12 or exactly? 1–12, seeds? 1–12 named items, no more than the limit }, maxOpen? 1–12 }`, `promptConfig.model { temperature?, maxOutputTokens? }` (the model itself is chosen by purpose), an optional `backgroundMusic { prompt }`; unknown fields are refused, including the server-owned music track (400 `INVALID_STORY_TYPE`, `details` lists the issues). `status` defaults to `draft`. An existing id is 409 `STORY_TYPE_EXISTS` unless `replace: true`, which first copies the old document to `storyTypes/{id}/history`; a replace keeps the generated music track and `createdAt`. `ifUpdatedAt` (optional, ISO) refuses a replace with 409 `STORY_TYPE_CHANGED` when the stored `updatedAt` differs. **Response**: 201 created / 200 replaced, `{ id, created, summary }`.

`characters` (optional, default `[]`): the story type's own characters, at most 4 of `{ role, type, look, name? }` with each `role` once (400 `INVALID_STORY_TYPE` otherwise). `type` is `Family`, `Friend`, `Pet`, `Toy` or `Other`; `look` (≤ 400) is how pictures draw them, kept word for word; `name` fixes a name, else the story gives one from its list. Each is cast when a story of the type starts, before the first beat, so the step guidance can refer to them by role.

### Style import: `/api/internal/image-styles`

#### POST `/api/internal/image-styles`
Creates a Style (`imageStyles/{styleId}`) from up to five reference images, each fetched from its holder, stored under `imageStyles/{styleId}/examples/`, and saved with its `source` record, then generates the Style's sample (selection) image with `imageStyleSampleFlow`. For automated callers (a Claude session loading public-domain reference sets) and admins.

**Auth**: an admin ID token **or** `X-Internal-Secret: $INTERNAL_API_SECRET` (`assertSecretOrAdmin`); body validation runs only after auth.

```json
{ "styleId": "pd-japanese-woodblock", "title": "Japanese Woodblock", "description": "…", "stylePrompt": "…",
  "ageFrom": 4, "ageTo": 8, "preferred": false,
  "images": [{ "imageUrl": "https://www.artic.edu/iiif/2/…/full/843,/0/default.jpg",
    "source": { "sourceUrl": "https://www.artic.edu/artworks/24645", "licence": "cc0", "rightsHolder": "Art Institute of Chicago",
      "attribution": null, "notes": "Katsushika Hokusai, died 1849" } }] }
```
`styleId` is lowercase letters, digits and `-` (3–63 chars); `images` is 1–5 items, each with exactly one of `imageUrl` (https, fetched by the server) or `imageData` (a `data:image/…;base64,` URL, for holders such as the Art Institute of Chicago that refuse downloads from cloud servers; needs `source.sourceUrl`); `source` follows `imageSourceInputSchema` (a missing `sourceUrl` records the image URL). `recordedBy` is the admin's uid or `internal-import`.

**Response** 201: `{ ok: true, data: { style: { styleId, title, exampleImages: [{ id, url, sourceUrl, provenanceStatus }] }, sample: { ok, imageUrl?, errorMessage? } } }`. A failed sample leaves the Style in place without `sampleImageUrl` (retry with `POST /api/imageStyles/generateSample`). Errors: 400 `INVALID_BODY`, 400 when an image cannot be fetched, is not an image or is over 8 MB (nothing is written), 409 `CONFLICT` when the `styleId` exists.

## Webhook Routes

### POST `/api/webhooks/mixam`

Mixam status updates for print orders (slice 5.5b).

**Authentication**: a valid `X-Mixam-Signature` (HMAC-SHA256 of the raw body with `MIXAM_WEBHOOK_SECRET`). Missing or invalid → 401; secret not configured → 503.

**Behaviour**:
- `metadata.externalOrderId` selects our order (`printOrders/{id}`, `schemaVersion: 2`); the payload's `orderId` must equal the Mixam order id we recorded at submission, else it is acknowledged (`outcome: "mixam_id_mismatch"`) and ignored.
- Forward only: `submitted → in_production → shipped → delivered` (`PENDING`/`CONFIRMED` → submitted, `INPRODUCTION` → in_production, `DISPATCHED` → shipped, `DELIVERED`). Any other status (on hold, artwork errors, cancelled at Mixam, unknown) is recorded in `mixam.status` and changes nothing.
- `shipped` emails the parent the tracking link from `shipments[].trackingUrl`.
- Unknown orders answer 200 so Mixam stops retrying; internal errors answer 500 so it retries. Retries are safe (a repeated status is not a forward move).

**Response**: `{ "received": true, "outcome": "in_production" }`

### POST `/api/webhooks/stripe`

Stripe events for print orders (ADR-0012) and top-ups. Verifies `Stripe-Signature` on the raw body with `STRIPE_WEBHOOK_SECRET`. The Checkout Session's `metadata.kind` (`order` or `purchase`), or for a refund the payment intent, picks the handler (`src/server/stripe/webhook.ts`).

- Each event id is applied once (`stripeEvents/{eventId}`, written in the same transaction as the change); a repeat answers `outcome: "duplicate"`.
- Orders: `checkout.session.completed` (paid) → the order becomes `paid`, then `awaiting_approval` (approval on) or gets an `order.submit` job (approval off); the parent gets a confirmation email, the `notifyEmails` an approval request. Paid after the parent cancelled → refunded automatically. `charge.refunded` → the order with that payment intent becomes `refunded`; unless the order was already cancelled, the contact gets a "Your order was refunded" email.
- Top-ups: `checkout.session.completed` (paid) → the purchase becomes `paid` and its lots are added, with a history record. `charge.refunded` with `refunded: true` (a full refund) → the purchase becomes `refunded` and its lots are ended (units already spent stay spent); a partial refund changes nothing (`outcome: "partial_refund"`).
- Plans: `checkout.session.completed` (`metadata.kind: "subscription"`), `invoice.paid` and `customer.subscription.updated` / `.deleted` bring `subscriptions/{id}` up to date from Stripe's state (the subscription is fetched for Checkout and invoice events). While the plan is live (`active`, `trialing`, `past_due`) the current month's lots are added if missing (`outcome: "granted"`, else `"synced"`); when it ends, its lots end (`"ended"`).
- Other event types, and events no handler claims, are recorded (`outcome: "ignored"`).

**Responses**: 200 `{ "received": true, "eventId": "evt_…", "outcome": "paid" }`; 400 `INVALID_SIGNATURE`; 503 `STRIPE_NOT_CONFIGURED`; 500 on internal errors (Stripe retries).

### GET `/api/webhooks/mixam`

Health check endpoint to verify webhook is accessible.

**Response**: `200 OK`
```json
{
  "service": "Mixam Webhook Handler",
  "status": "ready",
  "timestamp": "2025-01-15T12:00:00.000Z",
  "endpoint": "/api/webhooks/mixam"
}
```

---

## Error Response Format

All errors return a consistent format:

```json
{
  "ok": false,
  "error": "Error message",
  "code": "ERROR_CODE"
}
```

Common error codes:
- `UNAUTHORIZED` - Authentication required
- `FORBIDDEN` - Insufficient permissions
- `NOT_FOUND` - Resource not found
- `VALIDATION_ERROR` - Invalid request data
- `INTERNAL_ERROR` - Server error

---

## Rate Limiting

Some AI-intensive endpoints have rate limiting:
- Image generation: 10 requests/minute
- Story compilation: 5 requests/minute
- TTS generation: 20 requests/minute

Rate-limited responses return status `429` with:
```json
{
  "ok": false,
  "error": "Rate limit exceeded",
  "retryAfter": 60
}
```

---

## User Tip Routes

### POST `/api/user/tips/{tipId}`

The family reached a surface with an in-context tip (`storyCreation`: the story mode chooser;
`artGeneration`: making a Book). **Auth**: signed-in user. No body. Marks the tip seen in
`users/{uid}.tipsSeen` and answers `{ "show": true }` only the first time, `{ "show": false }` after,
in one transaction, so a tip shows once per account across devices and tabs. The client starts the
tip's help wizard only when `show` is true. **Errors**: 400 `UNKNOWN_TIP` for any other `tipId`.

---

## Address Routes

### GET `/api/user/addresses`

List all saved addresses for the authenticated user.

**Authentication**: Required

**Response**: `200 OK`
```json
{
  "ok": true,
  "addresses": [
    {
      "id": "addr_123",
      "name": "John Doe",
      "line1": "123 Main Street",
      "line2": "Flat 4",
      "city": "London",
      "state": "Greater London",
      "postalCode": "SW1A 1AA",
      "country": "GB",
      "label": "Home",
      "isDefault": true,
      "createdAt": "2026-01-13T10:00:00.000Z",
      "updatedAt": "2026-01-13T10:00:00.000Z"
    }
  ]
}
```

**Notes**:
- Auto-migrates legacy `savedShippingAddress` from user profile to addresses subcollection on first access
- Returns addresses sorted by creation date (most recent first)

---

### POST `/api/user/addresses`

Create a new saved address.

**Authentication**: Required

**Request Body**:
```json
{
  "name": "John Doe",
  "line1": "123 Main Street",
  "line2": "Flat 4",
  "city": "London",
  "state": "Greater London",
  "postalCode": "SW1A 1AA",
  "country": "GB",
  "label": "Home"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | Yes | Recipient name |
| `line1` | string | Yes | Address line 1 |
| `line2` | string | No | Address line 2 |
| `city` | string | Yes | City/Town |
| `state` | string | No | County/Region |
| `postalCode` | string | Yes | Postcode |
| `country` | string | Yes | Country code (e.g., "GB") |
| `label` | string | No | User label (e.g., "Home", "Work") |

**Response**: `201 Created`
```json
{
  "ok": true,
  "address": {
    "id": "addr_123",
    "name": "John Doe",
    "line1": "123 Main Street",
    "isDefault": true,
    ...
  }
}
```

**Notes**:
- First address is automatically set as default
- UK address validation is applied

**Error Responses**:
- `400` - Missing required fields or validation failed
- `401` - Not authenticated

---

### PUT `/api/user/addresses/[id]`

Update an existing address.

**Path Parameters**:
- `id` (string, required) - Address document ID

**Authentication**: Required

**Request Body**: Same as POST `/api/user/addresses`

**Response**: `200 OK`
```json
{
  "ok": true,
  "address": { ... }
}
```

**Error Responses**:
- `400` - Validation failed
- `401` - Not authenticated
- `404` - Address not found

---

### DELETE `/api/user/addresses/[id]`

Delete a saved address.

**Path Parameters**:
- `id` (string, required) - Address document ID

**Authentication**: Required

**Response**: `200 OK`
```json
{
  "ok": true,
  "deletedId": "addr_123",
  "newDefaultId": "addr_456"
}
```

**Notes**:
- If deleting the default address, another address is automatically set as default
- `newDefaultId` is included if default was reassigned

**Error Responses**:
- `401` - Not authenticated
- `404` - Address not found

---

### POST `/api/user/addresses/[id]/default`

Set an address as the default.

**Path Parameters**:
- `id` (string, required) - Address document ID

**Authentication**: Required

**Response**: `200 OK`
```json
{
  "ok": true,
  "defaultAddressId": "addr_123"
}
```

**Error Responses**:
- `401` - Not authenticated
- `404` - Address not found

---

### GET `/api/admin/system-config/addresses`

Get system addresses configuration.

**Authentication**: Admin required

**Response**: `200 OK`
```json
{
  "ok": true,
  "config": {
    "addresses": [
      {
        "id": "sys_123",
        "name": "StoryPic Ltd",
        "line1": "123 Business Park",
        "city": "London",
        "postalCode": "EC1A 1BB",
        "country": "GB",
        "label": "Head Office"
      }
    ],
    "mixamBillToAddressId": "sys_123",
    "updatedAt": "2026-01-13T10:00:00.000Z",
    "updatedBy": "admin@example.com"
  }
}
```

---

### PUT `/api/admin/system-config/addresses`

Update system addresses configuration.

**Authentication**: Admin required

**Request Body**:
```json
{
  "addresses": [
    {
      "id": "sys_123",
      "name": "StoryPic Ltd",
      "line1": "123 Business Park",
      "city": "London",
      "postalCode": "EC1A 1BB",
      "country": "GB",
      "label": "Head Office"
    }
  ],
  "mixamBillToAddressId": "sys_123"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `addresses` | SavedAddress[] | Yes | Array of system addresses |
| `mixamBillToAddressId` | string \| null | No | ID of address to use for Mixam billing |

**Response**: `200 OK`
```json
{
  "ok": true,
  "message": "System addresses updated successfully"
}
```

**Notes**:
- The `mixamBillToAddressId` must reference an address in the `addresses` array
- This billing address is used when submitting print orders to Mixam

**Error Responses**:
- `400` - Validation failed
- `403` - Admin access required

---

### GET `/api/admin/system-config/mixam`

Get Mixam API configuration.

**Authentication**: Admin required

**Response**: `200 OK`
```json
{
  "ok": true,
  "config": {
    "paymentMethod": "ACCOUNT"
  }
}
```

---

### PUT `/api/admin/system-config/mixam`

Update Mixam API configuration.

**Authentication**: Admin required

**Request Body**:
```json
{
  "paymentMethod": "ACCOUNT"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `paymentMethod` | string | Yes | Must be one of: `TEST_ORDER`, `ACCOUNT`, `CARD_ON_FILE` |

**Payment Method Values**:
- `TEST_ORDER` - For testing/integration (orders not processed by Mixam)
- `ACCOUNT` - Bill to Mixam account (production)
- `CARD_ON_FILE` - Use card on file with Mixam

**Response**: `200 OK`
```json
{
  "ok": true,
  "config": {
    "paymentMethod": "ACCOUNT"
  }
}
```

**Error Responses**:
- `400` - Invalid payment method
- `403` - Admin access required

---

## Postcode Routes

### GET `/api/postcode/lookup`

Look up addresses from a UK postcode using getAddress.io API.

**Authentication**: Bearer token (any signed-in user). Each lookup is billed to the getAddress.io key.

**Query Parameters**:
- `postcode` (string, required) - UK postcode to look up

**Response**: `200 OK`
```json
{
  "ok": true,
  "postcode": "SW1A 1AA",
  "addresses": [
    {
      "displayAddress": "Buckingham Palace, London, SW1A 1AA",
      "line1": "Buckingham Palace",
      "line2": "",
      "city": "London",
      "county": "Greater London",
      "postalCode": "SW1A 1AA",
      "country": "GB"
    }
  ]
}
```

**Notes**:
- Proxies requests to getAddress.io to keep API key server-side
- Returns formatted addresses suitable for form population
- Supports all valid UK postcode formats (with or without space)

**Error Responses**:
- `400` - Missing postcode parameter
- `401` - Not authenticated
- `404` - No addresses found for postcode
- `503` - Postcode lookup service not configured (missing API key)

---

## Sound Effects Routes

Routes for managing Q&A answer animations and their sound effects.

### POST `/api/soundEffects/seed`

Seed the answerAnimations collection with default animation configurations.

**Authentication**: Required (admin or writer role)

**Response**: `200 OK`
```json
{
  "ok": true,
  "message": "Seeded 11 answer animations",
  "results": [
    { "id": "exit-slide-left", "action": "created" },
    { "id": "exit-slide-right", "action": "updated" }
  ]
}
```

**Notes**:
- Creates 10 exit animations and 1 selection animation
- Preserves existing sound effect URLs if already generated
- Safe to call multiple times (idempotent)

---

### POST `/api/soundEffects/generate`

Generate a sound effect for an answer animation using ElevenLabs Text-to-Sound-Effects API.

**Authentication**: Required (admin or writer role)

**Request Body**:
```json
{
  "animationId": "exit-slide-left",
  "prompt": "quick whoosh sound swooping left",
  "durationSeconds": 0.5,
  "promptInfluence": 0.3
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `animationId` | string | Yes | Animation document ID |
| `prompt` | string | No | Override stored prompt |
| `durationSeconds` | number | No | Sound duration (0.5-30, defaults to animation config) |
| `promptInfluence` | number | No | ElevenLabs prompt influence (0-1, default 0.3) |

**Response**: `200 OK`
```json
{
  "ok": true,
  "audioUrl": "https://firebasestorage.googleapis.com/...",
  "durationSeconds": 0.5
}
```

**Notes**:
- Generated audio is uploaded to Firebase Storage at `animations/{animationId}/sound-effect.mp3`
- The animation document is updated with the audio URL and status
- Uses ElevenLabs Text-to-Sound-Effects API
- Updates animation's `soundEffect.generation.status` through 'generating' → 'ready' or 'error'

**Error Responses**:
- `400` - Missing animationId or no prompt provided
- `403` - Not admin or writer
- `404` - Animation not found
- `500` - Generation failed
- `503` - ElevenLabs API not configured

---

## Version History

| Date | Changes |
|------|---------|
| 2026-12-23 | Removed /api/admin/cleanup (GET/POST/DELETE) with the admin Cleanup page |
| 2026-12-13 | Personal Style submit and sample routes; admin review routes `/api/admin/personal-styles/**` |
| 2026-12-13 | Personal Style routes (`/api/personal-styles/**`), parent only, behind `personal_styles` |
| 2026-06-11 | W3-C: Feedback routes (feedback, eligibility, testimonial), tracked tickets (report-issue + GET /api/tickets), server-derived order timeline/turnaround on my-orders and mixam order creation |
| 2026-01-14 | Added sound effects routes (seed, generate) for Q&A animations |
| 2026-01-13 | Added address management endpoints (user addresses CRUD, system addresses, postcode lookup) |
| 2026-01-04 | Added /api/storyFriends endpoint for "Fun with my friends" story generator |
| 2025-12-31 | Added /api/admin/cleanup endpoints for database cleanup |
| 2025-12-31 | Added storyOutputTypes/uploadImage endpoint |
| 2025-12-29 | Initial documentation created |
