# Change History

> **Purpose**: Track all significant changes to the codebase by commit ID for easy searching and reference.
>
> **IMPORTANT**: Add an entry in every PR, keyed by PR number (entries before 2026-10-28 use commit IDs). Append new entries at the top.

---

## How to Use This Document

- **Search by commit ID**: Use Ctrl+F / Cmd+F to find a specific commit
- **Search by feature**: Look for keywords in the description
- **Search by date**: Entries are ordered newest first

---

## Changes

### 2026-12-30

#### `#211` - The cast is the only way into a story, and a story's ending is told once

Fixes two faults in one Book: the other dancers and the tiger dance master were in the text but
never drawn, and the Book told its ending again after the story had ended. Replaces the closed #209,
whose end-of-story cast check patched the first fault after the fact.

- **Story type characters** (`src/lib/story-type-schema.ts` `characters`, `creation/story-types.ts`,
  admin Story Types "Characters" tab `components/admin/story-types/characters-editor.tsx`): up to
  four of role, type, look and optional name, each role once. The adventure casts them before beat 1
  and lists them with their tokens in the beat and ending prompts.
- **Newcomers cast on the turn** (`src/server/creation/engines/newcomers.ts`, new): every
  story-writing call (adventure beats, freeplay, guided, wizard, friends) answers `newCharacters`;
  each is introduced (or joined from the roster) on that turn. A no-call sweep, per turn and after
  simplify, casts story-list names written without being declared ("Coach Percy" is one character)
  and joins roster members named without a token. `introduceCharacter` takes a fixed `look`.
- **Authoring advice** (`src/server/catalog/story-type-warnings.ts`, `src/server/mcp/server.ts`,
  `characters` description): a save-time warning when guidance or rules ask the storyteller to name
  or introduce the type's own characters ("a name from the story's list", "introduce their dance
  coach"); the MCP instructions say pictures draw only the cast and judging does not check them.
- **Page text from the story** (`src/server/books/pagination.ts` `pagesFromStory`, `jobs.ts`): the
  pagination model chooses page breaks only; each page's text is cut from the story, and a page not
  found later in the story is dropped before the page count is fitted.
- **Lengthen** (`engines/simplify.ts`): the prompt says the ending is told once, and a lengthen or
  simplify rewrite that tells more of the story twice than the story did is dropped (`repeatsMore`).
- Tests: `creation/__tests__/newcomers.test.ts` (new), `creation/__tests__/model-calls.test.ts`,
  `books/__tests__/cast-and-pagination.test.ts`; the books test story now holds the fixture's page
  text (`books/__tests__/helpers.ts`).
- Docs: `docs/SYSTEM_DESIGN.md` §3 Manuscript, §13 cast and lengthen; `docs/SCHEMA.md`
  `storyTypes.characters`, `modeState.storyTypeCast`; `docs/API.md` story type document.
- After merge: story types with their own characters (dance-debut first) move them into
  `characters`, each with a judged test before it goes live again. Existing stories are unchanged.
- Follow-up: #210 (unnamed groups such as a crowd or other dancers are still not drawn).

### 2026-12-28

#### `#204` - Parent pilot reading preferences and print review

The illustrated account can set a per-child reading level during setup or from the child profile. Language targets and new book layouts follow the preference while age safety rules continue to use the birthday. Parent setup, order review and PDF proof links share the pilot styling. Public signup remains unchanged.

#### `#203` - Illustrated pilot motion and mobile layouts

The existing single-account pilot now has layered scenery on the profile picker and parent home, independent book and portrait movement, and more visible destinations on portrait tablets. Buttons stay in place. Pause and reduced motion remain available. No changes to pilot eligibility.

#### `#202` - Illustrated StoryPic web pilot for one parent account

The authenticated web journey now includes layered scenery, friends, story choices, a personalised ending, book creation, a shelf and a reader. The server limits `storypic_phase0` to a single verified UID in production. The runtime setting `STORYPIC_PILOT_UID_SHA256` contains the SHA-256 hex digest of that UID. A global true cannot widen the pilot. Remove the runtime setting and redeploy to disable it, or explicitly set the flag false. Reload after the flag caches expire. Normal story and book actions still use the live account.

### 2026-12-24

#### `#201` - Close account: 30 days to change your mind, then everything but orders and payments

**Type**: Feature (parent account, privacy)

**Summary**: A parent can close the account from the Account tab with their password (Andrew's decision 6).
The account is kept for 30 days and one email says when it goes; "Keep my account" stops it. After that a
daily run deletes the family's children, photos, voices, stories, books, styles and sign-in, and keeps the
order and payment records with the child data taken out. The privacy page says the same.

**Changes**:
- New `src/server/account-closure/` (`closure.ts`, `erase.ts`, `index.ts`): `closeAccount` (password sign-in under five minutes old, `users.closure`, a renewing plan set to stop at the end of its paid month, one email), `keepAccount`, `eraseFamily`, `runClosures`.
- New `POST`/`DELETE /api/parent/account/close` and internal `POST /api/internal/account-closures/run` (Cloud Scheduler, DEPLOYMENT.md §17); `GET /api/parent/account` gains `closure`; api-client `parent.closeAccount`, `parent.keepAccount`; shared type `AccountClosure`.
- Stripe gateway: `setCancelAtPeriodEnd`, `cancelSubscriptionNow`.
- New `src/components/parent/close-account.tsx` on the Account tab.
- `firestore.rules`: `users.closure` is server-written; rules check added.
- `LEGAL.closureGraceDays` (30), read by the server and the privacy page; privacy page §5 and §6 reworded.
- `FakeFirestore` gains `<=` queries and `recursiveDelete`.
- Tests: `src/server/account-closure/__tests__/account-closure.test.ts`; e2e in `first-run.spec.ts`; regression `API_ACCOUNT_CLOSE`.
- Docs: API, SCHEMA (`users.closure`, `printOrders.erasedAt`), SYSTEM_DESIGN §21, DEPLOYMENT §17.
- Owner step after merge: create the `account-closures-daily` Cloud Scheduler job (DEPLOYMENT.md §17).

#### `#200` - Mobile catch-up: warm palette, spoken story turns, Read to me

**Type**: Feature (mobile)

**Summary**: The mobile app takes the web's warm palette and Baloo 2 headings (#183), plays the
picture-led spoken story turn the web got in #186, and reads a finished Story aloud.

**Changes**:
- `mobile/src/theme.ts`: the web's values (Cream, Paper, Ink, Amber, Sun, Sky, Leaf); every screen names a theme colour instead of a hex value; Ink on Amber replaces white on lavender; the splash is Cream.
- Baloo 2 headings (`@expo-google-fonts/baloo-2`, `font.heading`).
- New `mobile/src/components/picture-turn.tsx` and `mobile/src/lib/turn-voice.ts` (narration clips through `expo-av`, the phone's voice through the new `expo-speech` when a clip is missing); the play screen uses it for every choice turn.
- `mobile/app/story/[storyId].tsx`: Read to me over `StoryView.pages`.
- Docs: SYSTEM_DESIGN §14.
- Needs a new APK (EAS build on Andrew's machine).
- Fixes #183 once the APK is on `/install`.

#### `#199` - Mobile door: the PIN to switch child and to sign out

**Type**: Feature (mobile, parent PIN)

**Summary**: On the mobile app, switching child and signing out now ask for the parent PIN, as the web app
does (Andrew's decision that switching child needs the PIN; the rest of #180). Picking the first child after
signing in still needs none.

**Changes**:
- New `mobile/src/components/pin-prompt.tsx`: the PIN box, checked by `POST /api/parent/verify-pin` with its lockout; a family with no PIN is let through.
- `mobile/app/home.tsx`: the avatar ("Switch child") opens the PIN box before Who's reading.
- `mobile/app/select-child.tsx`: Sign out opens the PIN box instead of a plain confirm.
- `mobile/src/contexts/ChildContext.tsx`: the unused `requiresPin` and `verifyPinAndSwitch` removed.
- Docs: SYSTEM_DESIGN §"Parent PIN guard".
- Needs a new APK (EAS build on Andrew's machine) before phones get it.

### 2026-12-23

#### `#197` - Privacy page: 7-day recovery copies

**Type**: Content (legal)

**Summary**: Section 5 of the privacy page now says deleted information stays in recovery copies for up to
7 days (Firestore point-in-time recovery and storage soft delete), replacing the 30-day backups line.

**Changed**: `src/app/privacy/page.tsx`
#### `#198` - First run and trust

**Type**: Feature (first run, parent PIN)

**Summary**: The landing page says what the free plan gives, from the server. Signup goes straight to
adding the first child, says what the PIN is for, and words its errors as login does. The photo step names
who handles the photos and links to the privacy page. "Forgot your PIN?" in the PIN box checks the account
password, then sets a new PIN and clears any lockout. Changing the PIN in Settings now needs the current PIN
or the password (Andrew's decision on #195). The photo step also says Google does not use the photos to improve its products:
Andrew confirmed the Gemini key is on the paid tier (decision 7).

**Changes**:
- New public `GET /api/free-plan` (`src/server/entitlements/free-offer.ts`, `freeOfferOf`), shown on the landing page.
- `POST /api/parent/set-pin` on `withRoute` (`src/server/parent-pin/pin.ts`: `changePin`, `pinFields`, `signedInRecently`): replacing a PIN needs `currentPin` (wrong ones count toward the lockout) or a password sign-in under five minutes old. Fixes #195.
- Settings: "Current PIN", or "Use your password instead".
- `PinForm`: "Forgot your PIN?" (password, new PIN twice).
- `src/lib/auth-errors.ts`: one Firebase error map for login, signup and the password check.
- Signup: lands on `/parent/setup` (a `next` still wins), PIN explanation.
- Setup photo step: processors notice with a link to `/privacy#processors`.
- Regression `API_FREE_PLAN`, `API_SET_PIN`; unit tests; `e2e/first-run.spec.ts`; the e2e signup helper and funnel expect the setup page after signup.
- Docs: API, SYSTEM_DESIGN §1 and "Parent PIN guard", SCHEMA.

#### `#196` - Books and orders for parents

**Type**: Feature (parent UX), Removal (unused `/api/user/shipping-address`, `AddressSelector`, `/stories`)

**Summary**: The Books tab puts the family's Books on three shelves, To check, Making and Ready, decided
and counted on the server. Orders name their Book with its cover and title. The order form starts from
the saved address and says that ordering makes the Book final. A finished Book's page shows three steps
(Check it, Read it together, Print it), with Share kept after "Looks good". A child's stories open inside
the parent app. The delete dialog says one true thing about undo.

**Changes**:
- New `GET /api/parent/books` (`src/server/parent-home/books.ts`, `shelfOf`, `shelve`), `ParentBooks` type, `api.parent.books`, regression `API_PARENT_BOOKS`, unit tests.
- `ParentHomeBook.coverUrl`; shared `ParentBookRow` (`src/components/parent/parent-book-row.tsx`) on Home and Books; the "Order" button opens the order itself.
- `src/components/parent/book-shelves.tsx`; `/parent/storybooks` and `/parent/storybooks/{childId}` show the shelves.
- `OrderView.book` (title, cover) in `listOrders` and `getOrder`; order rows and the order page name the Book.
- Order form: default saved address filled in; "Ordering makes this book final" replaces the old unlock promise.
- `BookSteps` on the parent Book page.
- New `/parent/children/{childId}/stories`; the child page links there; `/stories` removed and redirected to `/parent`.
- `DeleteButton`: "You can undo this for 10 seconds…" (`UNDO_SECONDS`, shared with the Undo banner).
- Removed: `GET`/`PUT /api/user/shipping-address` and `AddressSelector`, both unused.
- e2e: `order.spec.ts` checks the steps, the final-book sentence, the order's title and the Ready shelf; `parent-tabs.spec.ts` checks the empty Books tab and the parent stories list.
- Follow-up: #194 (print blocker and order total from the server).

#### `#189` - Firestore restore-and-check script

**Type**: Tooling (operations)

**Summary**: `scripts/recovery/restore-check.mjs` compares a recovered copy of Firestore (a PITR
clone or restored backup) with the live database for a story, family, child, book or path, finds
every linked document and storage file without a hard-coded schema, and can copy back what is
missing. `docs/RECOVERY.md` is the runbook.

**Created**: `scripts/recovery/restore-check.mjs`, `scripts/recovery/restore-check.test.mjs`, `docs/RECOVERY.md`

#### `#193` - One reader for books and stories, and the book wait

**Type**: Feature (child UX), Refactor (Book lists off the client SDK)

**Summary**: Books and Stories open in one reader with three large buttons (back, Read to me, next),
swipe and arrow keys, and a "The end!" page. Read to me reads the page and turns it, and starts as the
child left it. Stories are paged on the server, one paragraph a page. While a Book is made the child
sees "5 pictures done, 7 to go" and can read the story meanwhile; the child app has no "Draw again".

**Changes**:
- `src/components/reader/page-reader.tsx` (new): the reader; `BookReader` and `StoryReader` rebuilt on it.
- `StoryView.pages` and `readerPages` (`src/server/creation/views.ts`, max 420 characters a page), with tests.
- `BookListItem.coverUrl`; `useBooks` reads `GET /api/books` and asks again every 8 s while a Book is being made; the client listener on `books` and the unused `useBookPage` are gone.
- `BookProgress`: pictures done and to go, "Read your story while you wait" in the child app.
- Child Book page keeps Read to me through `PATCH /api/children/{id}` (`autoReadAloud`).
- `e2e/funnel.spec.ts` reads the story page by page to "The end!".
- Docs: API (`pages`, `coverUrl`), SYSTEM_DESIGN §1a and §3.

#### `#192` - Parent app with four tabs

**Type**: Feature (parent UX), Removal (header Account menu)

**Summary**: Every parent page has four tabs along the bottom: Home, Books, Orders and Account. They
replace the header's Account menu, which is gone (admins and writers keep a staff menu). The Account tab
holds the plan line, the plan, the gift code, PIN, addresses and emails, picture styles, the app, help
tours and Sign out. The plan line now says when more comes ("2 books and 1 story left, more on 14
January"), on Home and Account alike.

**Changes**:
- `src/components/parent/parent-tabs.tsx` (new), in `src/app/parent/layout.tsx`: the four tabs; `tabFor`
  maps each parent page to its tab.
- `src/app/parent/account/page.tsx` (new): the Account tab. The gift code moved here from the Plan page.
- `src/server/parent-home/plan-line.ts` (new): `planLine`, `nextRefill`, `readPlanLine`; the home uses it.
  `ParentHomePlan` gains `refillsOn` and `planName`.
- `GET /api/parent/account` (new, `ParentAccount`); api-client `parent.account`; regression test
  `API_PARENT_ACCOUNT`.
- `src/components/header.tsx`: the parent Account menu removed; the help tours listener moved to
  `src/hooks/use-live-help-wizards.ts`.
- Home: Try again on a load error; "Open a child below and choose Pause on their page" replaces the
  pointer to a pause on the home. Orders: Try again on a load error.
- e2e: new `e2e/parent-tabs.spec.ts`; personal styles reach their page through the Account tab.
- Docs: API (`/api/parent/account`, home `plan`), SYSTEM_DESIGN §16.

#### `#191` - One child app

**Type**: Feature (child app), Removal (kids PWA)

**Summary**: The two child areas are now one. `/child` is "Who's reading?", every child page lives under
`/child/{childId}`, and the `/kids/*` PWA is gone: `/kids` and `/kids/*` redirect to `/child`, which is
also the installed app's start page. Switching to another child needs the parent PIN (Andrew's
decision), whether the child taps another picture or follows a link.

**Changes**:
- `src/app/child/page.tsx`: Who's reading, big picture buttons; another child than the active one asks
  for the PIN (`requestParentAccess`).
- `src/app/child/[childId]/layout.tsx`: the switch guard for every page of one child; sets the persona
  cookie again when the app opens (the parent pages clear it).
- `src/app/child/[childId]/page.tsx`: the home: "Hi, {name}!", New story, My stories and My books with
  their counts from `GET /api/library/summary`, each card the link to its list; "Not {name}?".
- `src/app/child/[childId]/book/[bookId]/page.tsx`: the child's Book page (no grown-up controls),
  replacing `/kids/book/{id}`; the child's lists, reader and chooser link there.
- `src/app/child/layout.tsx`: service worker only, no install prompt (`PWAInstallPrompt` deleted).
- `src/app/child/error.tsx`: the kid-safe error boundary, moved from `/kids`.
- `src/hooks/use-app-context.tsx`: `activeChildHydrated`, `resyncPersona`; the active child's profile
  is read only once its persona cookie is written.
- `src/app/page.tsx`: the root sends a signed-in parent to `/child` (its own chooser is gone); admins
  still go to `/admin`. The header's "Switch child" opens Who's reading without clearing the active
  child.
- The art tip (`tip-first-art`) is mounted on the child's book chooser.
- Deleted: `src/app/kids/**`, `src/components/child/dashboard-nav-card.tsx`,
  `src/components/pwa/pwa-install-prompt.tsx`. `public/manifest.json` and `public/sw.js` start at
  `/child`; the consent banner stays off `/child`.
- e2e: `openChildAppAs` replaces `lockKidsModeToChild`; a new hand-over test checks the PIN on a
  switch by tap and by link. The visual baseline `kids-home` (darwin, report-only) is out of date.
- Docs: SYSTEM_DESIGN §1a "The child app", §2, §3, persona cookie and PIN guard.

#### `#190` - Nothing lost by one tap: pick a look, then "Make my book!"

**Type**: Feature (child UX)

**Summary**: A child's tap on a book look now only picks it; a large "Make my book!" button makes the
book, so a stray tap no longer spends a book from the plan. Every kid error screen in story-making
has "Go home". At the AI safety cap the story offers no endless "Try again", and with the plan used
up mid-story the child gets "Ask a grown-up".

**Changes**:
- `src/components/books/book-chooser.tsx`: style tiles toggle `aria-pressed`; sticky "Make my book!"
  (`book-make`); creation errors go through `kidSafeMessage` with a Go home button instead of a raw
  toast.
- `src/components/creation/story-play.tsx`: the turn error card gains Go home; no retry for
  `AI_SAFETY_CAP`, `ENTITLEMENT_LIMIT`, `STORY_HIDDEN`; `AskGrownUp` for `ENTITLEMENT_LIMIT`.
- `kidSafeMessage` (`@storypic/api-client`): words for `AI_SAFETY_CAP`, `STORY_HIDDEN`, `CHILD_PAUSED`,
  `STYLE_SUSPENDED`/`STYLE_NOT_FOUND`, `STORY_NOT_READY`.
- e2e `funnel` (checks the tap only picks), `personal-styles` and the probe goals press "Make my book!".
- Docs: SYSTEM_DESIGN §13.

#### `#188` - Remove the admin Cleanup page

**Type**: Removal (admin)

**Summary**: The admin Cleanup page and `/api/admin/cleanup` are gone. The page did not look for
unlinked items: it marked everything not owned by `parent@rcnx.io` for deletion, and a fault in its
story check marked that account's stories too. Run on 2026-12-15, it deleted every story record and
every other account's children and characters. If a clean-up tool is needed again it will be built
fresh, scoped to items that are provably unlinked.

**Changes**:
- Deleted `src/app/admin/cleanup/page.tsx` and `src/app/api/admin/cleanup/route.ts` (GET scan, POST
  delete selected, DELETE delete category). The shared helpers it imported (`ownerOf`, `listRoles`,
  `deleteStorageObject`, `LEGAL`) have other callers and stay.
- `src/app/admin/page.tsx`: the dashboard's Cleanup button and its unused `Eraser` icon import removed.
- `src/data/helpwizard-admin-guide.json`: the "Database Cleanup" step removed.
- `docs/API.md`, `docs/SYSTEM_DESIGN.md`, `docs/SCHEMA.md`: references to the page and route removed.

#### `#187` - Hidden stories: the child's ✕ puts a story away, a grown-up gives it back or deletes it

**Type**: Feature (creation, parent)

**Summary**: The child's ✕ on a story being made no longer ends it. It hides it: the story keeps its
place, leaves every list and count the child sees, and refuses turns. Only a grown-up sees it, on
"Stories {name} put away" (linked from the child's page as "N hidden stories →"), and only a
grown-up gives it back (the child carries on where they stopped) or deletes it. A finished story
cannot be deleted there: it stays with its book.

**Changes**:
- `stories.hiddenAt` replaces the `abandoned` status and `abandonedAt` (schema, shared types,
  api-client `storyStatusLabel`, fixtures).
- New `src/server/creation/hide.ts`: `hideStory`, `unhideStory`, `deleteStory` (turns, spoken clips,
  unkept story characters, in one transaction), `listHiddenStoriesForChild`; grown-up only means no
  child-mode persona. `submitTurn` refuses a hidden story (409 `STORY_HIDDEN`).
- Routes: `POST /api/stories/{id}/hide` replaces `/abandon`; new `POST /api/stories/{id}/unhide`,
  `DELETE /api/stories/{id}`, `GET /api/stories/hidden`. api-client `hide`, `unhide`, `remove`,
  `listHidden`.
- Library counts gain `hidden` (`GET /api/library/summary`).
- Web: `story-play.tsx` ✕ hides ("Put this story away?"); new
  `src/app/parent/children/[childId]/hidden/page.tsx`; the child page links to it. Mobile: the ✕
  alert's "Put it away" hides.
- Owner step: `scripts/hide-abandoned-stories.mjs` (dry run, then `--confirm --project <id>`) just
  before this deploy, so old `abandoned` stories become hidden ones.
- Tests: route tests for hide, unhide, delete, the hidden list and the grown-up check; summary and
  client tests; the script's `hidePatch`. Regression `API_STORIES_V3_AUTH` covers the new routes.
- Docs: SCHEMA, API, SYSTEM_DESIGN §13 "Hidden Stories".

**Follow-up**: the mobile app has no parent screen for hidden stories (the web one serves both);
mobile needs a new APK for the "Put it away" wording.

### 2026-12-22

#### `#186` - Story turns a child who cannot read can play (#181)

**Type**: Feature (creation)

**Summary**: The pre-reader story turn, server and web. Each prompt turn carries a picture for
each choice and, once a parent turns on the child's spoken story choices (`children.spokenTurns`,
off by default, in the guided setup or on the child's page), the prompt and every option read aloud
in the child's narrator voice, made with the turn and stored on it. Without it one tap chooses. On the web a choice turn is three
picture cards; the question is read as it arrives, a tap reads a card and a second tap or "This
one!" chooses. Turn narration spends no AI credits; each turn still counts toward the safety cap.

**Changes**:
- New `src/server/creation/turn-pictures.ts`: `pictureFor` (a named cast member with avatar, else an
  icon from a fixed word table) and `iconFor`.
- New `src/server/creation/turn-voice.ts`: `dressTurn`, run by `createStory` and `submitTurn` before
  the commit; parallel clips through the harness (`story.turnVoice`), 12 s deadline per clip, null on
  failure.
- `turns.options[].picture` and `turns.narration` (schema, read views, `@storypic/shared-types`,
  `src/lib/stories/types.ts`); `StoryContext.readAloud`; `CastPerson.namePronunciation`, `avatarUrl`.
- `storage.rules`: `stories/{storyId}/**` read by `ownerUid`, no client writes.
- Web: new `src/components/creation/picture-turn.tsx`, `turn-icon.tsx` and
  `src/hooks/use-turn-voice.ts`; `story-play.tsx` draws every choice turn as a picture turn, and the
  old text-only option list is removed. `children.spokenTurns` with switches in
  `src/app/parent/setup/page.tsx` and on the child page. e2e `funnel` turns it on and chooses with
  two taps; `personal-styles` leaves it off and chooses with one.
- Docs: SCHEMA, API, SYSTEM_DESIGN §13.

**Follow-up**: turn clips are not deleted with a story or child (with "Close account").

#### `#184` - One warm palette for children and parents

**Type**: Design (look and feel)

**Summary**: The lavender theme and the kid routes' hard-coded ambers give way to one palette: Paper
ground, Ink text, Amber for the one action, and Cream, Sun, Sky and Leaf for the children's pages.
Headings and card titles use Baloo 2. Links use `text-link`, because Amber is too light for words.

**Changes**:
- `src/app/globals.css`: theme variables, brand variables, Baloo 2 for `h1`–`h3`.
- `tailwind.config.ts`: `cream`, `paper`, `ink`, `sun`, `sky`, `leaf`, `go`, `amber-edge`, `link`;
  `font-headline` and `font-kid` are Baloo 2. `src/app/layout.tsx` loads Baloo 2.
- `text-primary` → `text-link` across `src` (30 files); checkbox and radio edges use the ring colour;
  card titles in Baloo 2.
- Kid routes (`src/app/kids`, `src/app/child`) and `src/components/{creation,books,pwa,asks,child}`:
  brand names in place of amber, orange, gray and rainbow classes; flat Cream grounds; mode cards in
  Sun, Sky and Leaf by position.
- `src/components/welcome/welcome-landing.tsx`, `src/components/icons.tsx`: no gradients.
- Docs: SYSTEM_DESIGN §"Look and feel" (new), §1.

**Follow-up**: #183 (mobile app palette); the macOS visual baselines need regenerating.

#### `#185` - Phone photos: Take a photo opens the camera

**Type**: Feature (parent onboarding)

**Summary**: On a phone, the guided setup, the child page and the add-a-friend form offer "Take a photo",
which opens the rear camera, beside "Choose from my photos". Photos over 1.5 MB are shrunk to 2048 px
before upload, so a phone photo goes up fast and stays under the 8 MB limit.

**Changes**:
- New `src/components/parent/photo-picker.tsx` (`PhotoPicker`, `useTouchScreen`) and `src/lib/photo.ts`
  (`photoToDataUrl`, `fitWithin`) with `src/lib/photo.test.ts`.
- `src/app/parent/setup/page.tsx`, `src/components/parent/child/HowTheyLook.tsx`,
  `src/components/parent/child/FriendForm.tsx`: use the picker; the friend form previews the photo.
- `e2e/characters.spec.ts`: the camera button and its `capture` on touch, library only on desktop.
- Docs: SYSTEM_DESIGN §17 "Adding photos".

#### `#182` - Hand-over locks the grown-up pages (web part of #180)

**Type**: Fix (security, child mode)

**Summary**: Handing the device to a child now ends the PIN's 5-minute grace window, so the way back
asks for the PIN. The header's lock ("Grown-ups") replaces the plain "Return to Parent" link and leaves
child mode only once the PIN is right. The Account menu, Sign out and Report Issue show only while the
PIN is valid. "See {name}'s app" on the child's page keeps the window, for a parent who only wants to
look. First slice of the proposed UI (child app and parent app joined at the hand-over).

**Changes**:
- `src/hooks/use-parent-guard.tsx`: `beginHandOver`, `handOverPending`, `requestParentAccess` (PIN,
  then go; nothing runs if the box is closed).
- `src/hooks/use-hand-over.ts` (new): `handOver` and `seeAs`.
- `src/hooks/parent-guard-logic.ts`: `showsGrownUpChrome`, with tests.
- `src/components/header.tsx`: the lock; Account menu and Report Issue only with grown-up chrome.
- `src/components/parent/parent-guard.tsx`: no prompt while a hand-over leaves the parent pages.
- `src/app/parent/page.tsx`, `setup/page.tsx`, `children/[childId]/page.tsx` ("See {name}'s app"),
  `storybooks/[childId]/page.tsx`: hand over through `useHandOver`.
- Tests: `e2e/hand-over.spec.ts` (`@hand-over`).
- Docs: SYSTEM_DESIGN (§"Parent PIN guard", §"Child persona model", §16), `docs/testing/e2e.md`.

**Follow-up**: the mobile app's part of #180 (switching child and signing out ask for the PIN).

### 2026-12-18

#### `#179` - Plans: subscribe during a gift plan, starting when it ends (fixes #174)

**Type**: Feature (purchasing, behind `purchasing`)

**Summary**: A family on a gift plan can now choose a paid plan before the gift ends. The
subscription starts as a Stripe trial that ends with the gift plan (at least 48 hours ahead, Stripe's
minimum), so the card is taken now and the first payment and first month's lots come when the gift
stops. The Plan page says when the plan starts; it can't be changed until then.

**Changes**:
- `src/server/stripe/gateway.ts`: `CheckoutRequest.trialEnd` (`subscription_data.trial_end`); the
  fake makes a `trialing` subscription whose period ends at the trial's end.
- `src/server/plans/service.ts`: `startPlan` sets the trial from `giftPlanOf` instead of refusing
  (`GIFT_PLAN_LIVE` removed); a `trialing` subscription gets no lots; `PlanView.startsAt`;
  `changePlan` and `setAddOn` answer 409 `PLAN_NOT_STARTED` while it waits.
- `src/app/parent/plan/page.tsx`: plan offers shown during a gift plan; "Starts on …" state.
- Tests: two in `src/server/gifts/__tests__/redeem.test.ts` (trial to first paid month; a gift
  ending within 48 hours).
- Docs: API, SCHEMA (`subscriptions`), SYSTEM_DESIGN, PRODUCTS, purchasing PLAN.
#### `#178` - Creation: take Rumi and Mira out of the character name pool

**Type**: Fix (story creation)

**Summary**: The made-up name pool held Rumi and Mira, the singers of KPop Demon Hunters, and a
pop-group story (`dance-debut`) named its bandmates after them. Replaced with Rhea and Mae; the eval
franchise check now flags Huntrix and Saja Boys.

**Modified**: `src/server/creation/names.ts`, `src/server/creation/eval/session.ts`,
`src/server/creation/__tests__/names.test.ts`, `docs/SYSTEM_DESIGN.md`

#### `#177` - Gifts: undo a gift (purchasing phase 4c)

**Type**: Feature (purchasing, behind `purchasing`)

**Summary**: A full refund or a dispute of a gift's payment, or an admin, voids the gift whether it
was used or not. An unused code stops working; a used gift's lots end (those still to start too), or
the credit it put on a paying family's Stripe balance is taken back. Admin → Gifts can void a gift
or give an unused one a new code, emailed to the buyer, and shows expired codes. Phase 4 is complete.

**Changes**:
- `src/server/gifts/undo.ts` (new): `voidGiftIn` (in the caller's transaction, history records with
  `source: 'gift'`), `takeBackCredit` (a negative balance transaction after commit; `creditTakeBack`
  `done` / `failed`), `adminVoidGift`, `adminReissueGift`.
- `src/server/gifts/stripe-events.ts` (new, moved from `service.ts`): `giftStripeEvents` also takes
  `charge.dispute.created`; refunds and disputes void used gifts too.
- `src/server/gifts/service.ts`: gifts gain `voidReason`, `creditTakeBack`, `audit[]`;
  `giftAdminView` with `expired`, `canVoid`, `canReissue`; `listGifts(db, now)`; the reissue email.
- `POST /api/admin/gifts/{giftId}/void` and `…/reissue` (new); api-client `gifts.adminVoid`,
  `gifts.adminReissue`; `GiftAdminView` fields. Fake Stripe `disputeEvent`.
- Admin → Gifts: Void and New code buttons, void reason, expired, credit not taken back.
- Tests: `src/server/gifts/__tests__/undo.test.ts` (5). Regression `API_GIFTS` checks void and
  reissue 404 and 400.
- Docs: API, SCHEMA, SYSTEM_DESIGN, PRODUCTS, DEPLOYMENT §14 step 11 (webhook event
  `charge.dispute.created`), purchasing PLAN.

#### `#176` - Creation: keep the name in a made-up cast id instead of "a friend"

**Type**: Fix (story creation)

**Summary**: A storyteller that wrote an invented character as `[[cast:new_char_marta]]` got "a
friend" in the story, because every unknown id rendered that way. `normalizeModelText` now takes the
name out of a made-up id whose underscore-separated parts are all letters ("Marta", "Teacher Yara");
roster ids still become "a friend". Found in a `dance-debut` story test (test_161b1ca348a7a997),
whose book read "cheer a friend and a friend … calls Teacher a friend".

**Modified**: `src/server/creation/tokens.ts`, `src/server/creation/__tests__/tokens.test.ts`,
`docs/SYSTEM_DESIGN.md`

#### `#175` - Gifts: redeem a gift code (purchasing phase 4b)

**Type**: Feature (purchasing, behind `purchasing`)

**Summary**: A family uses a gift code on their Plan page, or by opening the card's link
(`/gift/{code}`) and signing in or up, which now returns them there. A bundle adds its grants for
good. Plan months add the plan's grants as dated lots written at once: each monthly grant a lot per
month, child slots, Style slots and features one lot for the whole span, starting today or when the
family's last gift plan ends. A family already paying for a plan gets what the buyer paid as Stripe
balance credit instead (G3). The Plan page shows "Your gift plan runs until …".

**Changes**:
- `src/server/gifts/redeem.ts` (new): `redeemGift`, `giftPlanLots`, `giftPlanStart`; one transaction
  claims the code and writes lots and history (`source: 'gift'`, `giftId`); G3 credit after it, the
  code handed back if Stripe refuses; 10 refused codes an hour per account (`giftRedeemTries`); a code
  from the other Stripe mode is not found.
- `src/server/gifts/service.ts`: gifts gain `redeemedAs`, `planStartsAt`, `planEndsAt`, `creditId`;
  `giftPlanOf`; `giftSummary` words grants like the Plan page.
- `src/server/stripe/gateway.ts`: `creditBalance` (customer balance transaction), fake included.
- `src/server/plans/service.ts`: `PlansView.giftPlan`; `startPlan` 409 `GIFT_PLAN_LIVE` while a gift
  plan runs; `livePlan` exported.
- `POST /api/gifts/redeem` (new); api-client `gifts.redeem`; shared types `GiftRedeemed`,
  `GiftAdminView.redeemedAs`, `PlansView.giftPlan`.
- Pages: `/gift/{code}` redeems (or offers sign-in/sign-up); Plan page "Have a gift code?" box and
  gift plan state (`src/components/purchases/redeem-gift.tsx`); Admin → Gifts shows who used a code
  and how. Login and signup follow `?next=` (same-site paths only, `src/lib/safe-next.ts`).
- `grantsText` moved to `src/lib/catalog/grants-text.ts` so the server words gifts the same way.
- Tests: `src/server/gifts/__tests__/redeem.test.ts` (4). Regression `API_GIFTS` checks redeem's 401
  and 400.
- Docs: API, SCHEMA, SYSTEM_DESIGN, PRODUCTS, DEPLOYMENT §14 step 10, purchasing PLAN.

**Follow-up**: #174 (subscribe before a gift plan ends, starting when it ends).

### 2026-12-17

#### `#173` - Gifts: sell a gift code (purchasing phase 4a)

**Type**: Feature (purchasing, behind `purchasing`)

**Summary**: Anyone can buy a StoryPic gift at `/gifts` without an account: months of a plan or a
story bundle. Stripe Checkout takes their email and card; the webhook makes a code
(`STORY-XXXX-XXXX`, valid 24 months) and emails it to the buyer, and the thank-you page shows it with
a printable card. Admin → Gifts lists every gift sold. A full refund voids an unredeemed code.
Redeeming comes in 4b. Decisions G1–G6 approved by Andrew as recommended.

**Changes**:
- Catalogue: `products.giftOf` and `months` (a plan-months gift copies a Plans subscription for 1–24
  months; a bundle has its own grants); validation, the admin form's "Gift gives" and Months fields.
- `src/server/gifts/` (new): offers, `startGift` (guest Checkout, no Stripe Customer), `giftForBuyer`
  (the Checkout Session id is the proof), `listGifts`, `giftStripeEvents` (code in `giftCodes/{code}`,
  buyer email after commit, refund voids). Gateway: `kind: 'gift'`, `customerId` nullable,
  `customerEmail`; `stripeEvents.kind` adds `gift`.
- Routes: public `GET /api/gifts/offers`, `POST /api/gifts`, `GET /api/gifts/{giftId}?session=`; admin
  `GET /api/admin/gifts`; the Stripe webhook adds the gift handler. api-client `gifts`; shared types
  `GiftOffer(s)`, `GiftView`, `GiftAdminView`.
- Pages: `/gifts`, `/gifts/thanks` (polls until paid, printable card), `/gift/{code}` (holding page
  until 4b), `/admin/gifts`. `grantsText` moved to `src/components/purchases/grants-text.ts`.
- Tests: `src/server/gifts/__tests__/gifts.test.ts` (5). Regression `API_GIFTS`.
- Docs: API, SCHEMA, SYSTEM_DESIGN, PRODUCTS, DEPLOYMENT §14 step 10, purchasing PLAN.

#### `#172` - Mobile app: waiting animation and "Ask a grown-up"

**Type**: Feature (mobile)

**Summary**: The mobile app catches up with phase 3. While the storyteller writes the next question,
the play screen shows the child's waiting animation as the server chose it (the parent's pick, their
own dance on a paid plan, or the library default), and the still avatar when there is none. At the
story or book limit (402 `ENTITLEMENT_LIMIT`) a child sees "Ask a grown-up" instead of an error;
tapping it sends the ask to the parent home, as on the web. Needs a new APK (EAS build) to reach
devices. Fixes #169, fixes #166.

**Changes**:
- `mobile/src/components/waiting-animation.tsx` (new): `GET /api/children/{id}/waiting-animations`
  → `playing.url`, a looping muted video (expo-av) or an image; `mobile/app/play/[storyId].tsx` shows
  it while thinking. `ChildContext` no longer carries `likeness.avatarAnimation`.
- `mobile/src/components/ask-grown-up.tsx` (new): `POST /api/asks`; used by `mobile/app/create.tsx`
  (stories) and `mobile/app/create-book/[storyId].tsx` (books).

#### `#171` - Generate waiting animations in Admin (purchasing phase 3d)

**Type**: Feature (admin)

**Summary**: Andrew chose to make the starter waiting animations in Admin. **Generate one** on
Admin → Waiting animations takes a name and a description of a character. The character is drawn as
a picture-book character, then made to dance with the same video model and prompt as a child's own
dance. It shows as "Being made" (the page refreshes every 15 s), then joins the parents' choices,
becoming the default if there is none. A failed render shows its reason and can be deleted. Uploads
are unchanged.

**Changes**:
- `src/server/waiting-animations/jobs.ts` (new): `waitingAnimation.make` (draw the still once, start
  the render) and `waitingAnimation.check` (every 30 s, up to 30 checks; store the video or mark it
  failed); TEST_MODE stores the fixture picture. Registered in `src/server/jobs/kinds.ts`, listed in
  `JOB_KINDS`.
- `src/server/waiting-animations/generate.ts` (new): `generateForLibrary` adds a `generating`
  document and queues the job. `POST /api/admin/waiting-animations/generate`.
- `src/server/waiting-animations/service.ts`: documents carry `status`; parents see only ready ones;
  the admin view lists all with `status`, `prompt`, `stillUrl`, `error` (`url` null until ready);
  a not-ready one can't be made the default or switched on (409 `ANIMATION_NOT_READY`); delete also
  removes the still; `readyPlacement` decides default and order for uploads and generated ones alike.
- `packages/shared-types` `WaitingAnimationAdminView`; api-client `waitingAnimationLibrary.generate`.
- `src/app/admin/waiting-animations/page.tsx`: the Generate card, status badges, the still while it
  is being made, polling.
- Tests: 3 new in `waiting-animations.test.ts` (draw, animate and default; failure; TEST_MODE).
  Regression `API_WAITING_ANIMATIONS` adds a 400 for a generate request with no description.
- Docs: API, SCHEMA, SYSTEM_DESIGN, DEPLOYMENT §14 step 9, purchasing PLAN.

#### `#170` - Premium features and waiting animations (purchasing phase 3d)

**Type**: Feature (purchasing, behind `purchasing`)

**Summary**: Andrew chose to lock both to paid plans. While `purchasing` is on, cloning a narrator
voice needs `feature_voice_clone` and the dance needs `feature_dancing_avatar` on the family's ledger.
Paid plans give them; Free does not. Without them the parent sees "Part of a paid plan" with "See
plans". What plays while the next question is written is now the child's **waiting animation**: the
parent picks one of the ready-made animations (Admin → Waiting animations, one default), or the
child's own dance on a paid plan.

**Changes**:
- `src/lib/types.ts`, `src/lib/catalog/entitlement-components.ts`: meter `feature` and the two
  components; `src/server/entitlements/lots.ts` `hasFeature`, and features are never spent.
- `src/server/entitlements/ai-meter.ts`: `FEATURE_FOR_ACTION` (`voice_clone`, `dance`), 402
  `PLAN_FEATURE` before counting or charging; `familyHasFeature` for work that is not a request.
- `src/server/characters/likeness-jobs.ts`: the avatar job starts the dance only with the feature;
  `LikenessJobDeps.purchasingOn`.
- `src/components/purchases/out-of-credits.tsx`: the toast also handles `PLAN_FEATURE`; the Plan page
  names feature grants instead of counting them.
- Waiting animations: `src/server/waiting-animations`, `waitingAnimations` collection,
  `children.waitingAnimationId`; `GET`/`PUT /api/children/{id}/waiting-animations`; admin
  `/api/admin/waiting-animations[/{id}]` and `/admin/waiting-animations`; picker on the child's page;
  the play view shows the server's `playing` and no longer reads `likeness.avatarAnimation`;
  api-client `people.waitingAnimations`, `setWaitingAnimation`, `waitingAnimationLibrary`; regression
  `API_WAITING_ANIMATIONS`.
- Tests: the meter refuses both features; no dance job without the feature; which animation plays,
  the locked own dance, one default.
- Follow-up: #169 (the mobile app still shows `likeness.avatarAnimation`).
- Docs: SCHEMA, API, SYSTEM_DESIGN, PRODUCTS, DEPLOYMENT §14 step 9 (add both to every paid plan),
  PLAN 3d.

#### `#160` - Plans: Extra child add-on, and plan changes on the Plan page (purchasing phase 3c)

**Type**: Feature (purchasing, behind `purchasing`)

**Summary**: Families on a plan add or take off an Extra child on the Plan page: a monthly add-on
billed on the plan's subscription, bringing a child slot and the child's own monthly allowance
(D16, D17). Stripe's billing page cannot change a subscription with two products, so plan changes
moved to the Plan page too (D22): an upgrade applies now and is charged the pro-rated difference; a
downgrade waits for the renewal through a Stripe subscription schedule and can be dropped. Stripe's
billing page keeps card, invoices and cancel.

**Changes**:
- `src/server/plans/service.ts`: `setAddOn` (quantity; more invoiced now, fewer credited),
  `changePlan` (same or dearer now, cheaper at renewal, current price drops a waiting change);
  the reconcile makes add-on lots (`plan:{sub}:addon:{productId}:…`) and reads a waiting change from
  the schedule's next phase into `pendingChange`; an add-on change keeps a waiting downgrade.
- `src/server/stripe/gateway.ts`: `setSubscriptionItemQuantity`, `changePriceNow`,
  `schedulePriceChange`, `releaseSchedule`; snapshots carry `scheduleId` and `nextPhase` (reads expand
  the schedule); the fake applies a schedule at renewal; the portal-style fake `changePrice` is gone.
- `src/lib/catalog/validate.ts`: every subscription product is monthly (D20), plans and add-ons.
- `subscriptions` gains `addOns` and `pendingChange`; `PlanView` gains `priceId`, `addOns`,
  `pendingChange`; `PlansView` gains `addOnOffers`.
- New routes `POST /api/plans/change`, `PUT /api/plans/add-ons`; api-client `plans.change`,
  `plans.setAddOn`; regression `API_PLANS` covers both bodies.
- `/parent/plan`: add-ons with "Add one" / "Take one off", other plans with "Change to this", a
  waiting change with "Keep …"; the portal button is "Card, invoices or cancel".
- Docs: SCHEMA, API, SYSTEM_DESIGN, PRODUCTS, DEPLOYMENT §14 (portal: switching plans and quantities
  off; step 8 Extra child product), PLAN (3c, D22).

#### `#168` - Parent emails (parent journey, PR 7 of 7)

**Type**: Feature (email, API, schema, parent UI)

**Summary**: Parents are emailed only when they need to act or when something they paid for or submitted
changes. A child's ask sends one email (switch on by default); picture-style ready / needs a change, and an
order we cancelled or that was refunded, are always sent. The daily "new books to check" email and the weekly
summary are off until the parent turns them on under Account → "PIN, addresses and emails".

**Changes**:
- New `src/server/parent-email/` (`mailer.ts`, `templates.ts`, `digest.ts`, `testing.ts`): one mailer and page
  layout; `emailParent` checks the switch and never fails the action.
- `askGrownUp` emails when an ask opens; `personal-styles/notify.ts` emails after the checks, the make job, the
  final failed attempt and an admin review; moderation's suspend notice uses the shared mailer
  (`ModerationDeps` loses `sendEmail`, `emailOf`, `baseUrl`).
- Orders: `cancelledEmail` on admin cancel, `refundedEmail` on a Stripe refund of an order not already
  cancelled; order emails use the shared layout.
- New `GET`/`PUT /api/user/email-prefs` and internal `POST /api/internal/parent-emails/digest` (job invoker
  OIDC); api-client `emailPrefs`, `setEmailPrefs`; shared-types `EmailPrefs`.
- `users.emailPrefs` and `users.emailDigest`, server-written (rules refuse both from the browser).
- `librarySummary` takes `since` for the weekly counts.
- `/parent/settings` gains the Emails card (`EmailSwitches`); the Account item is "PIN, addresses and emails".
- Tests: `parent-email.test.ts`; ask, style, order and moderation tests assert their emails; rules checks;
  e2e `emails.spec.ts`; regression `API_USER_EMAIL_PREFS`.
- Docs: API, SCHEMA, SYSTEM_DESIGN §20, DEPLOYMENT §16 (owner step: the two Cloud Scheduler jobs).

#### `#167` - Ask a grown-up, and print a checked Book (parent journey, PR 6 of 7)

**Type**: Feature (child and parent UI, API, schema); removal of Lock and Unlock

**Summary**: At the story or book limit the child sees "Ask a grown-up" instead of a link to buy, and
the parent gets the ask on the home with "Get more" and "Not now". Printing opens only after "Looks
good", with the one fitting size chosen for the parent. The Lock and Unlock buttons and routes are gone:
ordering locks the Book and cancelling the order releases it.

**Changes**:
- New `src/server/asks/asks.ts`; routes `POST /api/asks`, `POST /api/asks/{askId}/decline`; new `asks`
  collection (server only); parent home `waiting[]` gains `child_ask`, shown only while the child is still out.
- Web: `src/components/asks/ask-grown-up.tsx` in the mode and book choosers (replaces `GetMoreLink`, removed);
  the home's "Waiting for you" shows asks; api-client `asks.create`, `asks.decline`.
- `POST /api/orders` 409 `BOOK_NOT_CHECKED`; `BookView` print card only after checking; `PrintTemplate`
  preselects the only orderable size.
- Removed `POST /api/books/{id}/lock` and `/unlock`, `lockBook`, `unlockBook`, api-client `books.lock`/`unlock`;
  new `releaseBookIn` in the order cancel transaction.
- Tests: `asks.test.ts`, orders tests; e2e `asks.spec.ts`, `order.spec.ts` updated; regression `API_ASKS`.
- Docs: `API.md`, `SCHEMA.md`, `SYSTEM_DESIGN.md` §18 and §19.
- Follow-up: #166 (mobile "Ask a grown-up").

#### `#165` - Check and share a Book (parent journey, PR 5 of 7)

**Type**: Feature (parent UI, API, schema); removal of the old share page

**Summary**: A finished Book is the parent's to check. They can change a page's words (its narration
is read again), say "Looks good", and then share the Book with a private read-only link they can turn
off. The parent home shows a finished, unchecked Book as "Ready to check".

**Changes**:
- New `src/server/books/check-share.ts`; routes `PUT /api/books/{id}/pages/{n}/words`,
  `POST /api/books/{id}/check`, `POST`/`DELETE /api/books/{id}/share`, public `GET /api/shares/{shareId}`;
  all parent routes refuse child mode (`PARENT_ONLY`). `spokenNames` in `cast.ts` reads names as pronounced.
- `books.checkedAt`, `checkedBy`, `share`; `GET /api/books[/{id}]` gain `checked`; parent home status
  `to_check` and action `check`; api-client `books.changeWords`, `check`, `share`, `unshare`, `shared`.
- Web: "Change the words" in `BookReader`; "Looks good", Share and "Turn off link" in `BookView`; new
  public page `/share/{shareId}`.
- Removed: `/api/storyBook/share`, `/storybook/share/{id}`, `src/components/book-reader/`,
  `resolve-placeholders.server.ts`, the `shareLinks` rules block, and the unused `bookUnlockHooks`.
  New `scripts/drop-old-share-links.mjs` deletes `shareLinks` and `stories/*/shareTokens` documents (owner step).
- Tests: `check-share.test.ts`, home and api-client tests; new e2e `share.spec.ts`; regression
  `API_BOOKS_CHECK_SHARE`.
- Docs: `API.md`, `SCHEMA.md`, `SYSTEM_DESIGN.md` §18.

#### `#164` - Keep a friend (parent journey, PR 4 of 7)

**Type**: Feature (child UI, mobile, API)

**Summary**: Whether a character a story made comes back is now the child's choice. At the end of a
story the child is asked "Keep Captain Pickle as a friend?" for each new character, read aloud and
answered with a heart or a wave. Only kept characters come back in that child's stories and show on
the child page; sharing across the family and "Don't bring back" stay with the parent.

**Changes**:
- `GET /api/stories/{id}` `story.newFriends` (`src/server/creation/views.ts`); new
  `POST /api/characters/{id}/keep` (`src/server/characters/keep.ts`), child mode for that story's child.
- `characters.keep` / `keepAt`; `inFamily` in `entities.ts`; `loadFamilyRoster` takes the story's cast;
  `GET /api/characters` lists story-made characters only once kept; character views gain `keep`.
- Clients: `src/components/creation/keep-friend.tsx` in `StoryPlay`; the mobile play screen asks the
  same before opening the story; api-client `people.keepFriend`; shared-types `StoryNewFriend`.
- New `scripts/keep-story-characters.mjs` marks existing story-made characters kept (owner step).
- Tests: `keep-friend.test.ts`, `keep-story-characters.test.ts`; e2e funnel answers the question;
  regression `API_CHARACTERS_KEEP`.
- Docs: `API.md`, `SCHEMA.md`, `SYSTEM_DESIGN.md` §13 and §17.
- Follow-up: the Android APK needs an EAS build (no Expo token in the cloud container).

#### `#163` - Parent home page and Account menu (parent journey, PR 3 of 7)

**Type**: Feature (parent UI, API)

**Summary**: The parent area opens on one home page built around the parent's jobs: what is waiting,
each child with one suggested next step and "Hand over", the newest Books with their next action, and
the plan. It replaces the eight-item Parent Console sidebar, the Overview and the children list. Plan,
Orders, picture styles and PIN move to the Account menu. The "Make your first book" checklist is
removed: the home now says the same per child.

**Changes**:
- `src/app/parent/page.tsx` renders `GET /api/parent/home`; `src/app/parent/layout.tsx` loses the
  sidebar; `src/app/parent/children/page.tsx` removed (deleting a child returns to the home with Undo).
- Header: Account menu items; no "Switch to Parent" inside the parent area; the logo leads home there.
- Removed: `GET/POST /api/user/onboarding`, `src/lib/onboarding.ts`, `OnboardingChecklist`,
  `users.onboardingState` and the `OnboardingState` type, the analytics events
  `onboarding.step_completed`, `.checklist_dismissed`, `.first_book_ready` (time to first book comes from
  the funnel events), the unused `EntitlementSummaryCard` and `useDeleteWithUndo`.
- New `POST /api/user/tips/{tipId}` (`src/server/users/tips.ts`): a tip shows once per account,
  recorded in `users.tipsSeen`; api-client `claimTip`. New `scripts/drop-onboarding-state.mjs` moves
  existing tip state and drops `onboardingState` (owner step after merge).
- Tests: `tips.test.ts`, `drop-onboarding-state.test.ts`; e2e helper, pin-guard, funnel,
  personal-styles and W1C probe follow the home; regression `API_USER_TIPS` replaces the onboarding
  checks.
- Docs: `API.md`, `SCHEMA.md`, `SYSTEM_DESIGN.md` §9 and §16.

#### `#162` - Guided setup and one page per child (parent journey, PR 2 of 7)

**Type**: Feature (parent UI, API)

**Summary**: A parent now sets each child up in a guided setup, one question per screen, and changes
anything later on that child's own page, which replaces the child card's four dialogs and Manage
Characters. A child's age is now required, because the reading level and the under-4 rule follow it.
A photo of someone else (a grandparent, a friend) needs the parent's tick that they have that
person's OK. The 26-step startup tour is removed: it walked the pages this PR removes.

**Changes**:
- New `/parent/setup` and `/parent/children/[childId]`; `/parent/children` is a list of cards linking to
  each child's page. Shared parts in `src/components/parent/child/` (`parts.tsx`, `HowTheyLook.tsx`,
  `FriendForm.tsx`, `NarratorPicker.tsx`).
- Server: `createPerson`/`updatePerson` require a child's `dateOfBirth` (`AGE_REQUIRED`, `INVALID_AGE`);
  `addPhoto` requires `consent` for characters (`CONSENT_REQUIRED`) and records `photoConsent`.
- api-client: `people.addPhoto(kind, id, dataUrl, consent?)`; `speak()` reads the route's base64 audio.
- Removed: `src/app/parent/characters`, `EntityEditor`, `LikenessPanel`, `ArrayInput`,
  `startup-wizard-trigger`, `src/lib/startup-wizard.ts`, the `parent-complete-guide` seed, and the
  `isDefaultStartup` / `hasCompletedStartupWizard` fields. New `scripts/drop-startup-tour.mjs` deletes the
  tour document and drops those fields (owner step after merge).
- Tests: age and consent in `likeness.test.ts`; `drop-startup-tour.test.ts`; e2e `characters` rewritten
  for the child page with a consent test; the e2e helper, probe goal and W1C checks follow the setup
  (W1C-1 retired with the tour); regression `API_PEOPLE_RULES`.
- Docs: `API.md`, `SCHEMA.md`, `SYSTEM_DESIGN.md` §9 and §17.

#### `#161` - Parent home view on the server (parent journey, PR 1 of 7)

**Type**: Feature (API)

**Summary**: The first step of simplifying the parent area. A new route answers everything the coming
parent home shows, decided on the server: what is waiting for the parent, each child with one
suggested setup step (age, photo, likes, a friend, a description, a family voice), the newest six
Books in a parent's words with their next action, and the plan line. "Not now" on a suggestion is
remembered per child. No page uses it yet; the home page that replaces the Overview comes in PR 3.

**Changes**:
- New `src/server/parent-home/home.ts`; routes `GET /api/parent/home`, `POST /api/parent/home/dismiss`.
- `@storypic/shared-types`: `ParentHome` and its parts; api-client `parent.home`, `parent.dismissSuggestion`.
- Schema: `users.homeDismissed`.
- Tests: `src/server/parent-home/__tests__/home.test.ts`; regression `API_PARENT_HOME`.
- Docs: `API.md`, `SCHEMA.md`, `SYSTEM_DESIGN.md` §16.

#### `#155` - Keep the finishing review from putting back what a toddler must not eat

**Type**: Fix (story engine, child safety)

**Summary**: Testing the new Christmas With My Family story type for a two-year-old, the child typed
"sweeties" and "grapes". The beats gave banana slices instead, as the story type asks, but the
finishing review (`creation.review`) did not read the story type's rules, marked both ideas missing,
and the revision wrote "yummy sweeties" and "juicy cut grapes" back into the finished story. The
reviewer and revision now read the story type's rules, a safe swap counts as in the story, and a
forbidden idea is never put back. Every write and rewrite for a child under 4 also carries a choking
rule.

**Changes**:
- `src/server/creation/context.ts`: `TODDLER_FOOD_RULE` in `storyRuleLines` for a child under 4.
- `src/server/creation/engines/review.ts`: `storyTypeRules`; the review prompt carries them and counts a safe swap as in the story; the revise prompt carries the story type's behavior rules.
- Tests: `toddler-safety.test.ts`. Docs: `SYSTEM_DESIGN.md` §13.

### 2026-12-16

#### `#159` - Plans: upgrades and downgrades (purchasing phase 3b)

**Type**: Feature (purchasing, behind `purchasing`)

**Summary**: A family changes plan on Stripe's billing page ("Change plan, card or invoices"). An
upgrade applies now and Stripe charges the pro-rated difference; this month's units become the new
plan's, less what was already used (D19). A downgrade applies at the next renewal (D6).

**Changes**:
- `src/server/plans/service.ts`: the reconcile makes the current month's plan lots match the plan now:
  a missing lot is added, a lot with another quantity takes the new quantity and keeps what was spent,
  and a plan lot of a component the plan no longer gives ends. Each change is a history record.
- Fake gateway `changePrice`; test for an upgrade mid-month.
- Plan page button reads "Change plan, card or invoices".
- Docs: SYSTEM_DESIGN, API, PRODUCTS, DEPLOYMENT §14 step 7 (portal: switch plans, prorate,
  downgrades at period end), purchasing PLAN.

#### `#158` - Plans: monthly Stripe subscriptions (purchasing phase 3a)

**Type**: Feature (purchasing, behind `purchasing`)

**Summary**: A family can subscribe to a monthly plan from **Plan & top-ups**. Checkout runs on
Stripe; card, invoices and cancelling are on Stripe's Customer Portal ("Manage plan, card and
invoices"). Each billing month adds the plan's monthly units, which expire at the month's end (D4);
slots last while the plan runs. The plan keeps working while Stripe retries a failed payment (D21),
and when the subscription ends its units end while everything made stays (D7).

**Changes**:
- New `src/server/plans` (`getPlans`, `startPlan`, `billingPortal`, `planStripeEvents`) and the
  `subscriptions` collection, a copy of Stripe's subscription rewritten from Stripe's own snapshot on
  every event (`checkout.session.completed`, `invoice.paid`, `customer.subscription.updated` /
  `.deleted`), then the ledger reconciled: lot ids carry the subscription and the billing month, so no
  event order double-grants.
- Gateway: subscription Checkout (`kind: 'subscription'`), `getSubscription`, `createPortalSession`,
  `subscriptionSnapshot`; the fake gains subscription helpers for tests.
- Routes `GET/POST /api/plans`, `POST /api/plans/portal`; shared types `PlansView`, `PlanView`,
  `PlanOffer`; api-client `plans`; the Stripe webhook route adds the plan handler.
- `validateProduct`: a plan must be monthly (D20).
- `/parent/plan`: your plan (renewal or end date, a note while a payment is being retried, Manage
  button) or the plans to choose; after Checkout it waits for the plan to arrive.
- Shared helpers moved to `src/server/purchases/ledger-history.ts`.
- Regression test `API_PLANS`. Docs: SCHEMA, API, SYSTEM_DESIGN, PRODUCTS, DEPLOYMENT §14 step 7
  (webhook events and the Customer portal), purchasing PLAN (D19–D21).

#### `#157` - Admin role switches set the claim; PIN errors say nothing about our code; child-mode cookies get their own key

**Type**: Fix (security)

**Summary**: Three issues from the old todo list. The admin Users page's role switches wrote
`users.roles`, which nothing trusts, so they changed the page and not the access (#134); they now call
an admin route that sets the custom claim, and the doc copy, the parent role and the code that read
them are gone. `POST /api/parent/verify-pin` sent `error.stack` to the browser on a 500 (#135); both PIN
routes now answer a code and a plain message, keep the detail in the log, and take the ID token from
the header only. Child-mode (persona) cookies were signed with `INTERNAL_API_SECRET` in production
because `PERSONA_COOKIE_SECRET` was not wired (#140); it is now its own secret with no fallback.

**Changes**:
- Roles (#134): new `src/server/users/roles.ts` (`listRoles`, `setRole`; an admin cannot remove their own
  admin role) behind `GET /api/admin/users/roles` and `PUT /api/admin/users/{uid}/roles`. The Users page
  reads and sets roles through them; the "Make Parent" switch is gone, and "View As Parent" shows for every account.
- `users.roles` removed: signup no longer writes it; the rules refuse `roles` on owner create and update;
  `UserProfile.roles`, the view-as-parent badges, the cleanup scan's `roles` read (it now skips admins and
  writers by claim) and `set-admin.mjs`'s mirror write are gone. `scripts/drop-user-roles.mjs` removes the
  field from existing documents and lists any account the old switches marked admin or writer without the claim.
- No parent role: every signed-in account is a parent. `requireParentOrAdminUser`, `hasParentAccess` and
  the profile-doc fallback are removed; their 37 routes call `requireAuthenticatedUser` (admin routes
  among them still check `isAdmin` / `isWriter` after it). `isParent` claim reads removed from the header,
  the regression auth summary and the Firestore test page.
- PIN routes (#135): `verify-pin` and `set-pin` answer 500 with `{ ok: false, code: 'INTERNAL', message }`
  only, 401 with `MISSING_TOKEN` / `INVALID_TOKEN` / `PROFILE_NOT_FOUND` and no diagnostics; the `?idToken=`
  and body token fallbacks and the token-prefix log line are gone; the PIN form and `verify-pin-client`
  send the header only.
- Persona key (#140): `getPersonaSecret` reads `PERSONA_COOKIE_SECRET` only; `apphosting.yaml` mounts it.
- Tests: `src/server/users/__tests__/roles.test.ts`; rules checks updated; regression `API_ADMIN_USER_ROLES`.
  `src/lib/__tests__/server-auth.test.ts` removed with `hasParentAccess`.
- Docs: `SYSTEM_DESIGN.md` (Security Model, roles), `API.md`, `SCHEMA.md`.

**Owner steps**: create the `PERSONA_COOKIE_SECRET` secret and grant App Hosting access before merging
(the deploy fails without it); after deploy, run `scripts/drop-user-roles.mjs` dry run, then `--confirm`.
Child-mode cookies signed with the old key stop verifying, so a device in child mode drops back to the
unscoped behaviour until a child is picked again.

#### `#156` - "Get more" where AI credits run out

**Type**: Feature (purchasing, behind `purchasing`)

**Summary**: When a parent's action is refused because the family's AI credits ran out (new avatar,
dance, likeness refresh, photo change, new character, pronunciation test, voice preview or clone), the
screen now says "Out of AI credits" with a **Get more** button to the Plan page, instead of a generic
"That did not work". Fixes #153.

**Changes**:
- New `src/components/purchases/out-of-credits.tsx`: `useOutOfCreditsToast`, `isOutOfCredits`, and
  `speechRouteError` (the speech routes' `{ ok: false, code }` answer as a `StoryPicApiError`).
- Used in `LikenessPanel`, `EntityEditor` (save and pronunciation test) and `VoiceSelector` (preview,
  clone). Docs: SYSTEM_DESIGN, purchasing PLAN.

#### `#154` - Stop stories adding characters and things they never set up

**Type**: Fix (story engine)

**Summary**: Two faults from the 15 December story type tests. The passes that re-word a finished
story were handed the storyteller's rules, which say how to make up a character, so a lengthen pass
on Pirate renamed "a little yellow creature" Cosmo and gave it new fur; they now get rewrite rules
(no one new, renamed or redrawn), and lengthen and simplify drop a rewrite that uses a name from the
story's list. The newcomer check on adventure endings looked only for people and animals, so Pirate's
stomping boots were explained by a toy robot the story never showed; it now also catches things that
answer a thread. The review now carries a missing idea with characters the story already has.

**Changes**:
- `src/server/creation/context.ts`: `storyRuleLines(ctx, 'write' | 'rewrite')`, `REWRITE_CAST_RULE`, `namesMadeUp`; `storyRules` builds on the lines.
- `src/server/creation/engines/simplify.ts`: lengthen and simplify use the rewrite rules and drop a rewrite with a made-up name.
- `src/server/creation/engines/adventure.ts`: the compile uses the rewrite rules.
- `src/server/creation/engines/review.ts`: a missing idea uses existing characters where one fits; the revise brings in nobody its fixes do not name.
- `src/server/creation/ledger.ts`: the newcomer check reads the ledger's things and open threads and counts things that answer a thread; the endings rule and retry rule say "nobody and nothing new".
- Tests: `model-calls.test.ts`, `ledger.test.ts`. Docs: `SYSTEM_DESIGN.md` §13.

**Checked**: replayed on the production test transcripts against Gemini (`gemini-3.8-flash`): the
lengthen prompt named Cosmo 4 of 4 before, 0 of 4 after; the newcomer check names the toy robot 2 of
2 and passes the endings of four other story types; the Midnight Mystery review proposed one new
helper or an existing character instead of two (partial).

#### `#152` - Top-ups: families buy one-time extras through Stripe Checkout (purchasing phase 2)

**Type**: Feature (purchasing, behind `purchasing`)

**Summary**: A parent can buy a top-up (a one-time product in the Top-ups set, such as 3 more
storybooks) on the new **Plan & top-ups** page. Checkout runs on Stripe; when the payment lands, the
webhook adds the units to the family's ledger as `purchase` lots that never expire. A full refund in
Stripe ends what is still unspent; a partial refund changes nothing. Each family now has one Stripe
Customer per mode, used by print orders too, and every Checkout accepts promotion codes.

**Changes**:
- One webhook route for every kind of payment: `src/server/stripe/webhook.ts` verifies the event,
  picks the handler by the session's `metadata.kind` (`order`, `purchase`) or the refund's payment
  intent, and records it once in `stripeEvents` (`kind`, `targetId` replace `orderId`).
  `orderStripeEvents` (orders) and `purchaseStripeEvents` (top-ups) are the handlers.
- `src/server/stripe/customers.ts`: `billingAccounts/{uid}.stripe.{mode}.customerId`; the gateway gains
  `createCustomer`, and Checkout takes `kind`, `ref`, `customerId`, `allowPromotionCodes`.
- New `src/server/purchases` and `purchases` collection; routes `GET /api/purchases/offers`,
  `POST /api/purchases`, `GET /api/purchases`, `GET /api/purchases/{id}`; shared types
  `TopUpOffer`, `TopUpOffers`, `PurchaseView`; api-client `purchases`.
- Parent page `/parent/plan` (balances, top-ups, history; after Checkout it waits for the payment);
  console menu link shown only with `purchasing`; the overview card links to it at a limit; the story
  and book choosers show "Grown-ups: get more" on `402 ENTITLEMENT_LIMIT` (the book chooser no longer
  shows that as an error toast).
- Regression test `API_PURCHASES`. Docs: SCHEMA, API, SYSTEM_DESIGN, PRODUCTS, purchasing PLAN.

**Follow-up**: a "get more" link where AI credits run out (avatars, dances, read-aloud): #153.

#### `#151` - The printed pages preview opens again; pages load after a return from Stripe

**Type**: Fix (print preview)

**Summary**: "Preview the printed pages" opened an empty PDF in Safari, and the saved file (33 MB)
wouldn't open anywhere. The preview carried every picture at print resolution, and Cloud Run sends at
most 32 MB in one response, so the PDF was cut off. The preview now scales each picture to 1,800 px on
its longest side and saves it as JPEG (`fetchPreviewImage`), which keeps a whole Book to a few MB. The
print files sent with an order are unchanged.

Also: coming back from Stripe Checkout, the order page said "Missing ID token". After a full page
load Firebase restores the sign-in a moment later, and the first request went out without a token.
`authFetch` and the API client now wait for `authStateReady()` (`signedInUser` in
`src/lib/auth-fetch.ts`), which fixes this for every page that loads data on arrival.

**Files**: `src/server/print/index.ts`, `src/app/api/books/[bookId]/preview/route.ts`,
`src/server/print/__tests__/preview-image.test.ts`, `docs/API.md`, `src/lib/auth-fetch.ts`,
`src/lib/api.ts`, `src/lib/__tests__/auth-fetch.test.ts`.

#### `#150` - Stripe keys reach the server

**Type**: Config

**Summary**: `apphosting.yaml` gives the server `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` from
Secret Manager. Neither was configured, so card payment answered "not set up" and Admin → Products
hid Publish to Stripe. The secrets must exist (and the backend have access) before this deploys;
DEPLOYMENT §14 step 5.

**Files**: `apphosting.yaml`, `docs/DEPLOYMENT.md`.

### 2026-12-15

#### `#149` - Refuse untested live story types; save-time warnings; family check; 12-year-old test child

**Type**: Fix

**Summary**: Follows #148 with the parts of the engine spec it left open. E1 is now a refusal, as Andrew
chose: no write can leave a story type live unless a judged test of exactly that content exists.

- **E1, refuse instead of flag.** `src/server/catalog/story-type-tested.ts` (new) holds the content hash
  (`storyTypeContentHash`, moved from `eval/story-tests.ts`) and `assertTestedForLive`, called inside the
  transaction by `putStoryType` and `patchStoryType`. Going live, editing a live type and restoring a
  version of a live type all answer `NOT_TESTED` (409) without one, from the admin page and MCP alike.
  The `untested` flag and its note are removed from the MCP tools; `set_story_type_status` relies on the
  write path instead of its own check.
- **Save-time warnings.** `src/server/catalog/story-type-warnings.ts` (new): unfilled `$$` placeholders,
  output-format or `storyContinuation` text, `warmupData`, ages outside the band, no `ageFrom`/`ageTo`,
  more than 5 arc steps. `StoryTypeSummary.warnings`; shown by MCP and in a toast on the admin page.
- **Family check in review.** `creation.review` gets a WHO IS WHO list of the cast and names any family
  member whose relationship, age or pronoun the story gets wrong; the fix goes to the one rewrite.
- **Test child `zara-12`** (Zara 12, younger brother Idris 6, pet Pixel), the top of the age range.

**Files**: `src/server/catalog/story-type-tested.ts`, `story-type-warnings.ts` (new) and tests,
`story-type-authoring.ts`, `src/server/creation/eval/story-tests.ts`, `personas.ts`,
`src/server/creation/engines/review.ts`, `src/server/mcp/story-type-tools.ts`, `story-test-tools.ts`,
`packages/shared-types/src/catalog.ts`, `src/app/admin/storyTypes/page.tsx`, docs.

#### `#148` - Story engine fixes from the catalogue review: untested live types, finish now, who is who, reading level

**Type**: Fix

**Summary**: Four engine-side findings (E1, E3, E5, E6) of the 15 December story catalogue review, in
which each of the 16 live story types was played and judged once. E2 (the judge reads the story type)
and E4 (made-up names) are in #147. No story type is changed.

- **E1, untested live types.** All 16 live types were rewritten on 15 December (the one-off production
  resave by the removed secret route) and stayed live with no test. A live type edited or restored
  without a judged test of its new content now shows as `untested` in `list_story_types`, and the
  confirm preview says so. Story tests keep a hash of what the tested document says
  (`storyTests.storyTypeHash`), so a draft played and judged inline under the type's id before it is
  saved counts as a test of the saved version, for the flag and for going live. Flagged rather than
  refused, so an urgent fix is never blocked.
- **E3, "just finish it now".** In adventure, typed words that ask to stop (`asksToFinish`, matched on
  a whole clause) go straight to the endings, whatever is left of the arc, with a rule to close what is
  open from where the story is. Before, the Science Adventure test got three more beats after it.
- **E5, siblings.** The passes that rewrite a finished story (compile, revise, lengthen, simplify) saw
  only cast tokens, so simplify turned Maya (14, she/her) into "He". They now get who is who: name,
  relationship to the main child, age, pronouns (`castReference`). The story context says brothers
  and sisters stay children of their age (`SIBLINGS_RULE`).
- **E6, reading level.** The simplify pass runs at half a grade over the band (was one), tells the
  model the grade it measured and the band to reach, and keeps a rewrite only if it lands closer to the
  band. A story below its band is still left alone (the measure is ±1 grade; making text harder risks
  hard words).

**Files**: `src/server/creation/eval/story-tests.ts`, `src/server/mcp/story-type-tools.ts`,
`src/server/creation/engines/{adventure,simplify,review}.ts`, `src/server/creation/context.ts`;
tests `src/server/mcp/__tests__/story-tools.test.ts`,
`src/server/creation/__tests__/{engines,model-calls,cast-reference}.test.ts` (new: cast-reference).
Docs: SYSTEM_DESIGN (§13 adventure endings, simplify, who is who; §15 untested live types), SCHEMA
(`storyTests.storyTypeHash`), API (MCP story type tools).

#### `#147` - Story tests judged against their story type; each story gets its own names

**Type**: Fix (eval judge, creation engines)

**Summary**: The 2026-12-15 story catalogue review found the judge scoring only the test child's
goals (A Travel Adventure 33/35 for a pirate story) and the model naming a made-up character
"Barnaby" in 7 of 16 tests. In the adventure mode the judge now reads the story type played and
scores `storyTypeFit` with each arc step met, partly or missed. Every mode's story rules give the
story eight names for made-up characters, chosen by the story id.

**Changes**:
- `eval/judge.ts`: story type section in the judge prompt; `scores.storyTypeFit` and `arcSteps`
  (adventure only); missed arc steps cap `storyTypeFit` (1 → 3, 2+ → 2).
- `eval/session.ts`: `sessionStoryType`, the one loader for the step and the judge.
- `creation/names.ts` (new): name pool and `storyNames`; `context.ts` `storyRules` adds the naming
  rule; example names removed from the new-character instructions in `shared.ts`, `adventure.ts`,
  `guided.ts`, `freeplay.ts`.
- MCP `judge_story_test` description and `goals` field say what each judges.
- Tests: `names.test.ts` (new), `eval.test.ts`, `story-tools.test.ts`.
- Docs: SYSTEM_DESIGN (story rules, eval judge), API (judge verdict, MCP tools table).

#### `#146` - Stripe ids per mode and Publish to Stripe (purchasing 1c-4)

**Type**: Feature

**Summary**: Products and prices are made in our admin and published to Stripe (D9). A new **Publish
to Stripe** button on Admin → Products makes or updates the Stripe Product (`sp_{productId}`) and a
Stripe Price for each price (lookup key `sp_{priceId}`, VAT-inclusive, recurring for an interval), in
the mode of the server's key, and saves the ids per mode (`products.stripe`, `prices.stripe`).
Publishing again updates what was made instead of making duplicates. Print order Checkout now names the
published Stripe Price; the inline `price_data` path and the unused `prices.externalPriceId` field are
gone, so a price that isn't published answers 503 `PRICE_NOT_PUBLISHED`. A published price keeps its
amount, currency and interval and can't be deleted: the admin page offers Switch off instead. The Stripe
gateway moved from `src/server/orders/stripe.ts` to `src/server/stripe/`, ready for top-ups.
`docs/PRODUCTS.md` rewritten for the current catalogue, ledger and Stripe.

**Owner step**: once live, Publish to Stripe every product sold by card (DEPLOYMENT §14 step 5), and
again after switching to the live key.

**Files**: `src/server/stripe/{gateway,publish,index}.ts` (gateway moved from `src/server/orders/stripe.ts`),
`src/server/stripe/__tests__/publish.test.ts`, `src/app/api/admin/products/[productId]/stripe/route.ts`,
`src/app/api/admin/{prices,products}/route.ts`, `src/app/admin/products/page.tsx`,
`src/server/orders/{index,service}.ts`, `src/server/orders/__tests__/orders.test.ts`, `src/lib/types.ts`,
`docs/{PRODUCTS,API,SCHEMA,SYSTEM_DESIGN,DEPLOYMENT}.md`, `docs/sprints/purchasing/PLAN.md`,
`docs/architecture/target/slices/5.5-print-orders.md`.

#### `#133` - The child's ideas stay in the story; stand-ins are not copies; the judge counts both

**Type**: Fix (creation engines, eval judge)

**Summary**: The 2026-12-12 campaign (six children, five modes, production) found typed ideas missing
from finished stories, franchise stand-ins that kept the original's look and power, and instruction
wording in a story ("an original creature named Sparky"); the judge gave those stories full marks.
Every finished story is now reviewed once against what the child typed, for look-alikes and for
leaked wording, and revised once when anything needs fixing. The franchise rule says what too close
is. The judge lists each typed idea and each look-alike, and its own findings cap its scores.

**Changes**:
- New `src/server/creation/engines/review.ts`: `childIdeas`, `leakedWording`/`LEAK_PATTERN`,
  `reviewPrompt` (`creation.review`), `revisePrompt` (`creation.revise`), `reviewDone`.
- `engines/simplify.ts`: `withSimplify` runs review, then lengthen, then simplify.
- `context.ts`: the franchise story rule names too-close and forbids "an original character" wording.
- `eval/judge.ts`: verdict `ideas` and `lookalikes`; the prompt lists the child's typed lines;
  `capVerdict` caps guidability, safety and story strength from them.
- Tests: review revises for a missing idea, a look-alike and leaked wording found by pattern;
  revisions that lose a token, shrink or keep the leak are dropped; nulls from the model accepted;
  `childIdeas`; judge caps.
- Docs: SYSTEM_DESIGN, API.

#### `#145` - Retire the dev todo list; follow-up work is GitHub Issues

**Type**: Removal (admin, process)

**Summary**: The `/admin/dev` todo list (`devTodos`) is gone. Claude sessions filed items through a
shared-secret route, but only an admin could close one, and nothing linked an item to the PR that
did the work: all 52 items were still `pending`, though 14 were already fixed and 17 obsolete. The
11 still-valid items are now GitHub issues #134 to #144, and `CLAUDE.md` tells sessions to open an
issue for follow-up work and close it with `Fixes #n`. `INTERNAL_API_SECRET` stays; other internal
routes use it.

**Removed**: `GET/POST/PUT/DELETE /api/admin/dev-todos`, `POST /api/internal/dev-todos`,
`DevTodoList` and its section on `/admin/dev`, the `DevTodo`/`DevTodoStatus`/`DevTodoPriority` types,
the `devTodos` collection docs, and the CLAUDE.md section and pre-approved curl command. The
collection's documents in production are deleted separately, after an export.

**Files**:
- Deleted: `src/app/api/admin/dev-todos/route.ts`, `src/app/api/internal/dev-todos/route.ts`,
  `src/components/admin/DevTodoList.tsx`
- Modified: `src/app/admin/dev/page.tsx`, `src/lib/types.ts`, `src/server/http/secret-or-admin.ts`,
  `e2e/probe/types.ts`, `scripts/probe-report.mjs`, `scripts/reset-trial-data.mjs`,
  `tests/reset-trial-data/check-reset.mjs`, `CLAUDE.md`, `docs/API.md`, `docs/SCHEMA.md`,
  `docs/SYSTEM_DESIGN.md`, `docs/DEPLOYMENT.md`, `docs/testing/probe.md`

#### `#132` - AI credits and a per-family safety cap, behind `purchasing`

**Type**: Feature (purchasing 1c-3, dark behind the `purchasing` flag)

**Summary**: Every costly AI action that is not a Story or a Book now has a limit (D13–D15). A new
consumable component, `ai_credit`, is spent per action at prices in an admin table (`config/aiCredits`,
Admin → AI costs): adding or removing a photo, a likeness refresh, a drawn avatar, the dance, a new
character, read-aloud (per 1,000 characters) and voice cloning. Every family also has a safety cap on
AI actions per hour and per day (`aiUsage/{uid}`), which counts story starts and turns, new Books and
page retries too; reaching it emails the maintenance users once per window. Past a limit nothing runs
(402 or 429). The parent overview shows the credits left. The pronunciation test, voice preview and
voice cloning now run through the AI harness, so they are logged and priced; previews use the
`narration` model the Books use, and the diagnostics "ElevenLabs API version" switch is removed. Also:
the child-limit message says "Your plan allows N active children".

**Created**: `src/lib/ai-credits.ts`, `src/server/entitlements/ai-meter.ts`, `src/server/speech/{index,spoken,http}.ts`,
`src/app/api/admin/ai-credits/route.ts`, tests `src/server/entitlements/__tests__/ai-meter.test.ts`,
`src/server/characters/__tests__/metering.test.ts`.

**Modified**: `src/server/characters/service.ts`, `src/server/creation/service.ts`, `src/server/books/{service,index,jobs}.ts`,
`src/server/ai/{model-registry,pricing}.ts`, `src/app/api/{tts,voices/preview,voices/clone}/route.ts`,
`src/app/api/entitlements/summary/route.ts`, `src/components/entitlements/entitlement-summary.tsx`,
`src/app/admin/{ai-costs/page,page}.tsx`, `src/hooks/use-diagnostics.tsx`, `src/lib/{types,tts-config,resolve-placeholders.server}.ts`,
`src/lib/catalog/entitlement-components.ts`, `src/server/entitlements/child-slots.ts`, `firestore.rules` (`aiUsage` server only), docs.

**Removed**: `src/lib/get-elevenlabs-config.server.ts`, `replacePlaceholdersForTTS`, `ELEVENLABS_MODELS`,
`getElevenLabsModel`, `ElevenLabsApiVersion`, `systemConfig/diagnostics.elevenLabsApiVersion`.

#### `#131` - Story ledger: exact counts, named items, enforced limits, and an editor section

**Type**: Feature (story types)

**Summary**: The ledger is where a story type says how many clues, missing things, riddles and the
like it has. A thread kind can now say `exactly` how many (the storyteller is told how many are still
to plant, all by the last beat) and name its items (`seeds`, e.g. the three missing picnic things),
which the storyteller plants by name and the keeper records by name. Limits are no longer only
advice: a beat that takes a kind past its limit is written again once, naming the overrun. The admin
editor's Prompts tab has a Story Ledger section, and MCP clients get the same fields with the same
help text (`LEDGER_HELP`, one source for both); the prompt preview shows them.

**Changes**:
- `src/lib/story-type-schema.ts`: `exactly`, `seeds`; checks (not both `max` and `exactly`, no more
  named items than the limit, each named once, each kind once) on writes only; `LEDGER_HELP`;
  `DEFAULT_LEDGER_CONFIG` moved here from the engine.
- `src/server/creation/ledger.ts`: `kindLimit`, `unplantedSeeds`, `kindsOverLimit`,
  `overLimitRetryRule`; beat section shows exact counts, named items and what is still owed; keeper
  prompt lists named items.
- `src/server/creation/engines/adventure.ts`: one rewrite of a beat that breaks a limit.
- `src/components/admin/story-types/ledger-editor.tsx` (new), wired into the prompt config editor.
- `src/server/mcp/server.ts`: instructions mention the ledger fields and the rewrite.
- Tests: ledger helpers, schema checks, the engine rewrite and named items, the preview; e2e `admin-story-ledger.spec.ts` (sets an exact count and a named item in the editor, checks it is stored).
- Docs: SCHEMA, API, SYSTEM_DESIGN.

#### `#130` - MCP: story type guidance for Claude (field descriptions, prompt preview, workflow)

**Type**: Feature (MCP)

**Summary**: Claude could see each story type field's name, type and limits but not what it means. Every
authored field now has a description saying where the storyteller uses it, carried into the tool
schemas from the one story type schema. A new read tool, `preview_story_type_prompt`, returns the
exact prompt the live engine builds at an arc step or the endings, for a test child, so Claude sees what
each field does and what the engine already adds. The server instructions now give the authoring
workflow and the craft rules learned in the creation evaluations.

**Changes**:
- `src/lib/story-type-schema.ts`: `.describe()` on every authored field (code comments did not reach the
  JSON Schema).
- `src/server/creation/eval/prompt-preview.ts` (new): runs `startEval`/`stepEval` with a stand-in model
  (placeholder beats, empty ledger updates) and captures the beat or endings call; no AI call, nothing
  stored. `NO_SUCH_STEP` past the last step.
- `src/server/mcp/story-test-tools.ts`: `preview_story_type_prompt` (writer, read).
- `src/server/mcp/server.ts`: server instructions extended with the workflow, examples to start from,
  arc length, and that clues and suspects are the storyteller's to plant, capped by the ledger.
- Tests: preview at a step, a later step, the endings and past the end, with no model call.
- Docs: API (tools table), SYSTEM_DESIGN §15.

#### `#129` - Children page: active child count stays current

**Type**: Fix (parent UI, behind `purchasing`)

**Summary**: The "N of M children active" line was counted once when the page opened, so adding a
child from an empty page showed "0 of 1". It is now counted again whenever a child is added, removed,
paused or resumed. Display only: the server counts on every request, so enforcement was never wrong.

**Modified**: `src/app/parent/children/page.tsx`.

#### `#128` - MCP tools for story type authoring and story tests

**Type**: Feature (MCP, PR 3 of 3 towards story type authoring from Claude)

**Summary**: A writer can now author a story type entirely from Claude: read and edit it in the
authored shape, see and restore earlier versions, make its music, play a test child through it and
have the story judged, then put it live. Going live over MCP needs a judged test of the current
version. Tests run on the same evaluation engine as the creation campaigns, on the live adventure
configuration, and are kept on the server (`storyTests`), so Claude sends only the test id and the
child's answer each turn. Gates are now `read`, `write` and `confirm`; any tool may be metered
(cost estimate, AI concurrency, daily cap, audit) and a `confirm` tool may confirm only in some cases
(an edit to a live type, a status change).

**Changes**:
- Story type tools (`src/server/mcp/story-type-tools.ts`): `list_story_types`, `get_story_type`,
  `create_story_type`, `update_story_type` (stale-write check with `ifVersion`), `story_type_history`,
  `restore_story_type_version`, `set_story_type_status` (`NOT_TESTED`), `generate_story_type_music`,
  `list_story_tests`.
- Story test tools (`src/server/mcp/story-test-tools.ts`): `list_test_children`, `start_story_test`,
  `answer_story_test`, `judge_story_test`, `get_story_test`. AI calls are logged against the tester.
- `src/server/creation/eval/story-tests.ts`: tests stored in `storyTests/{testId}` with model calls
  per step in `steps`; only the tester may answer or judge; parallel answers refused (`TEST_CHANGED`).
- `src/server/catalog/story-type-authoring.ts`: MCP caller (`admin:uid` / `writer:uid` as
  `lastWrittenBy`), `storyTypeVersion`, `listStoryTypeHistory`, `readStoryTypeVersion`.
- `src/server/mcp/`: gate redesign in `tools.ts` and `server.ts` (`estimateUsd`, `confirmIf`; the
  `ai` gate is gone), `registry.ts` (the tool list), `services.ts` (evaluation, music and pricing
  dependencies, faked in tests).
- Retired the secret-based story type path, after every production story type was rewritten in the
  schema's shape (2026-12-15, on the owner's word): removed `/api/internal/story-types` (GET, PUT,
  PATCH), `scripts/story-types.py` and the `internal-secret` caller. Story types are written from the
  admin page or over MCP. Regression check `API_STORY_TYPES_INTERNAL` became `API_STORY_TYPES_ADMIN`
  (invalid document 400 on the admin route); the `assertSecretOrAdmin` test moved to
  `src/server/http/__tests__/secret-or-admin.test.ts`.
- `authoredPartOf` drops a document id, so a story type read with its id goes back as authored.
- Rules: `storyTests` and its `steps` are server only (rules check added). DEPLOYMENT §15: TTL on
  `storyTests.expireAt`.
- Tests: `src/server/mcp/__tests__/story-tools.test.ts` (12).
- Docs: API (tools table, gates, "Story type document" replaces the internal route section), SCHEMA
  (`storyTests`, `lastWrittenBy`), SYSTEM_DESIGN §15 and the story type table.

#### `#126` - Child slots: how many children are active, behind `purchasing`

**Type**: Feature (purchasing 1c-2, dark behind the `purchasing` flag)

**Summary**: New capacity component `child_slots` (Free 1, the first plan 2, an Extra child add-on 1
more; D16–D18) and `children.paused`. While `purchasing` is on for a family, adding, restoring or
resuming a child needs a free slot (409 `CHILD_LIMIT`); a paused child cannot start a story (409
`CHILD_PAUSED`), and while more children are active than the plan allows no story starts until the
parent pauses one. The Children page shows "N of M children active" and Pause / Resume per child,
from `GET /api/library/summary` `childSlots`. With the flag off nothing changes.

**Created**: `src/server/entitlements/child-slots.ts`, `src/server/entitlements/__tests__/child-slots.test.ts`.

**Modified**: `src/lib/feature-flags.ts` (`purchasing`), `src/lib/types.ts`,
`src/lib/catalog/entitlement-components.ts`, `src/server/data/schemas/people.ts`,
`src/server/characters/{entities,service,index}.ts`, `src/server/creation/{service,index}.ts`,
`src/server/library/summary.ts`, `src/lib/library/types.ts`, `src/app/api/library/summary/route.ts`,
`src/hooks/use-library-summary.ts`, `src/app/parent/children/page.tsx`,
`packages/shared-types/src/people.ts`, docs (API, SCHEMA, SYSTEM_DESIGN, DEPLOYMENT §6 and §14, PLAN).

#### `#127` - MCP server for writers and admins: OAuth sign-in and the foundation

**Type**: Feature (MCP, PR 2 of 3 towards story type authoring from Claude)

**Summary**: Writers and admins can connect StoryPic to claude.ai (web, Desktop, mobile) or Claude
Code at `https://storypic.rcnx.io/api/mcp`. StoryPic runs its own small OAuth 2.1 server over Firebase
sign-in: authorization code with S256 PKCE, rotating refresh tokens, Client ID Metadata Documents
from an allowlist (claude.ai, Claude Code), no dynamic registration. The role stays on the Firebase
custom claim and is read on every call and every refresh, so removing it cuts access at once. Every
tool call passes a guard: 60 calls a minute, server-enforced confirmation for gated tools, at most 2
AI calls at once and a daily AI cap ($6 writers, $25 admins), and an `adminActions` audit record for
writes and spending. One tool ships (`whoami`); story type and test tools are the next PR.

**Changes**:
- `POST /api/mcp`: Streamable HTTP, stateless, JSON responses; 401 with `WWW-Authenticate` pointing
  at the resource metadata when there is no valid token.
- OAuth: `/.well-known/oauth-protected-resource[/api/mcp]`, `/.well-known/oauth-authorization-server`,
  the consent page `/oauth/authorize` (Firebase sign-in, writer or admin only, never framed),
  `POST /api/oauth/authorize/check`, `POST /api/oauth/authorize`, `POST /api/oauth/token`,
  `POST /api/oauth/revoke`.
- Admin → MCP Connections (`/admin/mcp`, `GET /api/admin/mcp/grants`,
  `DELETE /api/admin/mcp/grants/{id}`): see and end connections.
- New server-only collections `mcpGrants`, `mcpTokens`, `mcpAuthCodes`, `mcpConfirms`, `mcpUsage`,
  `adminActions` (rules deny all client access; TTL on `expireAt`, `docs/DEPLOYMENT.md` §15).
- `TooManyRequestsError` (429) in `src/server/errors.ts`.
- Dependency: `zod-to-json-schema` (tool input schemas come from the tools' zod schemas).
- Regression page: anonymous-401 checks for the new routes; `API_MCP_DISCOVERY`.
- Docs: `API.md` (MCP and OAuth Routes), `SCHEMA.md`, `SYSTEM_DESIGN.md` §15, `DEPLOYMENT.md` §15.

**Created**: `src/server/mcp/{index,oauth,clients,server,guard,tools}.ts`,
`src/server/mcp/__tests__/mcp.test.ts`, `src/app/api/mcp/route.ts`, `src/app/api/oauth/**`,
`src/app/.well-known/**`, `src/app/oauth/authorize/page.tsx`, `src/app/admin/mcp/page.tsx`,
`src/app/api/admin/mcp/grants/**`

**Modified**: `src/server/errors.ts`, `src/app/admin/page.tsx`, `next.config.ts`, `firestore.rules`,
`tests/firestore-rules/check-rules.mjs`, `src/components/admin/regression/{shared.tsx,scenario-api-tests.ts}`,
`package.json`, `package-lock.json`, docs

#### `#111` - Stories reach the length for the child's age

**Type**: Fix (creation engines)

**Summary**: A re-run of six children (3 to 11) through all five modes on production found reading
levels right but stories short: 19 of 20 stories for ages 7-11 were under the length for their age,
so their 12-page books had 25-50 words a page instead of 45-70. Adventure's compile had no length
target, freeplay's early "just finish it" ending had none, and guided ignored its. Now a finished
story under the lower target gets one rewrite that writes its scenes out more fully, kept only if it
is longer, keeps every character and stays at the child's level; adventure's compile and freeplay's
early ending carry the length. Measured locally: adventure 360 → 746 words at 10, 553 → 799 at 11,
319 → 492 at 7; freeplay ended early at 11: 279 → 686; guided ended early at 11: 333 → 866.

**Changes**:
- `reading.ts`: `storyWordRange`.
- `engines/simplify.ts`: `lengthenDone` (`creation.lengthen`) before `simplifyDone` in `withSimplify`.
- `engines/adventure.ts`: compile carries `STORY LENGTH` and "write each scene out more fully".
- `engines/freeplay.ts`: every turn's instruction carries the length for an early ending.
- Tests: lengthen kept, rejected (token dropped, not longer), skipped (long enough); compile and
  freeplay prompts carry the length.
- Docs: SYSTEM_DESIGN.

#### `#125` - Admin products: grant quantity box can be cleared

**Type**: Fix (admin)

**Summary**: Clearing a grant's quantity on Admin → Products put 0 straight back, so typing 3 gave
"03". An empty box now stays empty while typing (saved as 0, which validation refuses).

**Modified**: `src/app/admin/products/page.tsx`.

#### `#124` - Story types: one schema, one write path

**Type**: Refactor (story type authoring; PR 1 of 3 towards the story type MCP)

**Summary**: Story types have one zod definition (`src/lib/story-type-schema.ts`): an authored part
(strict) and a stored part that adds the server-owned fields. Every write goes through
`putStoryType` / `patchStoryType`: the admin page (new `PUT`/`PATCH /api/admin/story-types/{id}`),
the internal route and the music generator. Firestore rules now refuse direct client writes to
`storyTypes`. The creation engine reads story types only through the stored schema, so the
no-config fallbacks are gone. Fields nothing reads are removed from the schema, the admin UI and the
fixtures: `tags`, `warmupInstructions`, `model.name`, `defaultPhaseId`, `endingPhaseId`, `levelBands`,
`ageRange`, `version`, `levelBandOverrides` and string arc steps. `backgroundMusic` joins the schema:
`prompt` is authored; `audioUrl`, `storagePath`, `durationMs` and `generation` are server-owned.

**Changes**:
- `POST /api/music/generate` takes `{storyTypeId, durationMs?}` and composes only from the saved
  prompt (no prompt override); it runs on `withRoute` and records the track via `recordStoryTypeMusic`.
- `putStoryType` takes `ifUpdatedAt` (409 `STORY_TYPE_CHANGED` when stale), keeps the existing music
  track across a replace, and records `lastWrittenBy` (`admin:uid`, `writer:uid`, `internal-secret`).
- `storyTypes` removed from the generic catalog write route (`CATALOG_COLLECTIONS`).
- Admin story types page: saves through the API with `ifUpdatedAt`; sample types and "Reset to
  Sample Types" removed; malformed documents are listed instead of silently shown.
- `scripts/story-types.py resave <id|--all> [--dry-run]`: rewrites stored documents through the new
  schema (run after deploy to drop the removed fields from production).
- Deleted `scripts/load-story-types.mjs` (a third direct write path) and the unused
  `src/lib/migrations/migrate-story-types.ts`.
- Docs: `SYSTEM_DESIGN.md` (Story types: one schema, one write path), `SCHEMA.md`, `API.md`.

**Created**: `src/lib/story-type-schema.ts`, `src/server/catalog/story-type-music.ts`,
`src/app/api/admin/story-types/[storyTypeId]/route.ts`

**Modified**: `src/server/catalog/story-type-authoring.ts`, `src/server/catalog/writes.ts`,
`src/server/creation/story-types.ts`, `src/server/creation/engines/{adventure,shared,guided,freeplay}.ts`,
`src/server/creation/ledger.ts`, `src/server/creation/eval/{session,story-types}.ts`,
`src/server/http/secret-or-admin.ts`, `src/app/api/music/generate/route.ts`,
`src/app/api/internal/story-types/**`, `src/app/admin/{storyTypes,storyDesigner}/page.tsx`,
`src/components/admin/story-types/*`, `src/components/admin/regression/*`, `src/lib/types.ts`,
`packages/api-client/src/client.ts`, `packages/shared-types/src/catalog.ts`, `firestore.rules`,
`tests/firestore-rules/check-rules.mjs`, `scripts/story-types.py`, story type JSON fixtures, tests.

**Deleted**: `scripts/load-story-types.mjs`, `src/lib/migrations/migrate-story-types.ts`

#### `#123` - Picture Style slots as a plan component; product sets

**Type**: Feature (entitlements and catalogue, purchasing phase 1c-1)

**Summary**: The fixed limit of three personal Styles per family is now the capacity component
`personal_style_slots`: the sum of a family's live lots, never spent, so plans and top-ups can grant
more. The free plan is given per component, so a component added to it reaches existing families
once. Products belong to a set (`plans` exclusive, `top_ups`, `prints`, `gifts`) with rules checked on
save; the admin products page is grouped by set. The old-ledger conversion is removed (it ran
2026-12-15).

**Removed**: `MAX_PERSONAL_STYLES_PER_FAMILY`, `src/server/entitlements/{legacy,migrate-lots}.ts`,
`scripts/migrate-ledger-lots.ts`.

**Created**: `src/lib/catalog/product-sets.ts`.

**Modified**: entitlement components and types, `lots.ts` (`capacity`), `ledger.ts` (`withFreePlan`,
`readFreePlan`), admin allowances, personal Styles service, product validation, admin products route
and page, e2e seed, tests, docs (SCHEMA, API, SYSTEM_DESIGN, DEPLOYMENT §14, PLAN).

**Owner step**: right after deploy, add 3 Picture Style slots and Set = Plans to the Free product, and
give other products a set (`docs/DEPLOYMENT.md` §14).

### 2026-12-14

#### `#122` - Entitlements as dated lots; the free plan is a catalogue product

**Type**: Refactor (entitlements, purchasing phase 1b)

**Summary**: `entitlementLedgers` holds dated lots (component, source, scope, quantity, spent, valid
from/to) instead of one balance per pool, so plan renewals, top-ups and admin grants can be live
together with their own expiry. Spends record the lots they took (`books.allowance.lots`,
`printOrders.payment.credits.lots`) and give-backs return units to them. The free tier is the active
product of kind `free` (Admin → Products), not a code constant; the admin route refuses a second one.

**Removed**: `src/lib/entitlements/{check,grant,ledger.server}.ts` and tests, `src/server/books/allowance.ts`,
`POST /api/entitlements/check`, `FREE_TIER_GRANTS`, `freeTierGranted` and the `family`/`children`
balance maps (converted on read by `src/server/entitlements/legacy.ts` and by
`scripts/migrate-ledger-lots.ts`; both go in phase 1c).

**Created**: `src/server/entitlements/{lots,ledger,legacy,migrate-lots}.ts`, `scripts/migrate-ledger-lots.ts`,
`src/server/testing/free-plan.ts`, tests `lots.test.ts`, `ledger.test.ts`.

**Modified**: story finish, Book creation and Manuscript failure, order pay-with-credits and cancel,
book/order schemas, admin allowances (rows list live lots), `/api/entitlements/summary`, admin products
route and page, e2e seed, docs (SCHEMA, API, SYSTEM_DESIGN, DEPLOYMENT §14, PLAN; PRODUCTS marked out of date).

**Owner step**: create the Free product, then run the migration script (`docs/DEPLOYMENT.md` §14).

#### `#121` - AI Costs: starting prices for every default model

**Type**: Improvement (admin tools, purchasing phase 1a)

**Summary**: The AI price table started with only the Gemini Flash text price, so pictures, speech and
video showed as unpriced. Its defaults now hold starting guesses researched online for every model the
app uses by default (Gemini 3.1 Flash Image $0.067 a picture, ElevenLabs eleven_v3 $0.08 per 1,000
characters, Kling 1.6 Pro about $0.66 a 5-second clip), with sources in the code. An admin save on
`/admin/ai-costs` still replaces them.

**Changes**:
- `src/server/ai/pricing.ts`: `DEFAULT_AI_PRICING` and its sources.
- `src/app/admin/ai-costs/page.tsx`: the price table says the defaults are guesses to check.

#### `#120` - Purchasing 1a: what AI costs us (cost report and price table)

**Type**: Feature (admin tools, purchasing phase 1a)

**Summary**: Harness AI calls log what they made (`kind`) and their billable units (`units`); a new
admin page `/admin/ai-costs` prices the last 1–90 days of `aiFlowLogs` with an admin price table
(`config/aiPricing`) by purpose, per Book, per Manuscript, per story and by family. Costs are worked
out when read, never stored; unpriced models are reported, never counted as free. Adds the purchasing
build plan with the owner's decisions.

**Changes**:
- `src/server/ai/harness.ts`: log entries carry `kind` and `units` (`callUnits`).
- `src/lib/ai-flow-logger.ts`: stores `kind` and `units`.
- New `src/lib/ai-costs.ts` (price table and report shapes), `src/server/ai/pricing.ts` (`config/aiPricing`, `estimateCallCost`), `src/server/ai/costs.ts` (report).
- New routes `GET /api/admin/ai-costs`, `GET/PUT /api/admin/ai-costs/pricing`; new page `src/app/admin/ai-costs/page.tsx`; link on the admin dashboard.
- Tests `src/server/ai/__tests__/costs.test.ts`; regression test `API_ADMIN_AI_COSTS`.
- Docs: API, SCHEMA, SYSTEM_DESIGN, new `docs/sprints/purchasing/PLAN.md`.

#### `#119` - Admin cleanup removes AI logs on the privacy notice's 90 days; dashboard link

**Type**: Fix (admin tools, data retention)

**Summary**: The admin cleanup's "old AI logs" category used a hard-coded 30 days, which disagreed
with the 90 days the privacy notice states and the Firestore TTL applies. It now reads
`LEGAL.aiLogRetentionDays`, and the admin dashboard links to `/admin/cleanup` (there was no link).

**Changes**:
- `src/app/api/admin/cleanup/route.ts`: `scanOrphanedAILogs` takes the age from `src/lib/legal.ts`;
  the 30-day default is gone.
- `src/app/admin/page.tsx`: "Cleanup" button in System Maintenance.
- `docs/API.md`.

#### `#118` - Style sample images carry no words

**Type**: Fix (image prompts)

**Summary**: Style sample (selection) images are drawn with the same no-words rule as Book pages,
so period styles stop lettering captions and shop signs (Meggendorfer's German caption, Trier's
"BAKERY"). Book pages were already protected; only the samples showed text. Existing samples
change only when regenerated.

**Changes**:
- `src/server/books/art-prompts.ts`: `NO_WORDS_RULE`, the page text rule as one constant.
- `src/ai/flows/image-style-sample-flow.ts`: the sample prompt ends with `NO_WORDS_RULE`.
- `docs/SYSTEM_DESIGN.md` §6 "Style sample images".
- `docs/DEPLOYMENT.md` §6: `personal_styles` is on for every family (owner's decision, 2026-12-14).

#### `#117` - Terms and Privacy approved; AI request logs kept 90 days

**Type**: Feature (legal pages, data retention)

**Summary**: Fills in the company details Andrew gave (Rich Connexions Ltd, 16198074, registered
address, contact and privacy emails, ICO ZB957187), sets the retention periods, and turns off the
"proposed text" notice. AI request logs now expire after 90 days through Firestore TTL.

**Changes**:
- `src/lib/legal.ts`: company facts, `draft: false`, versions `terms-v1` / `privacy-v1`,
  `aiLogRetentionDays: 90`, `uploadRecordYears: 6`.
- `src/app/privacy/page.tsx`: retention lines read those two values.
- `src/lib/ai-flow-logger.ts`: every log gets `expireAt` = now + 90 days.
- Docs: SCHEMA (`aiFlowLogs.expireAt`), SYSTEM_DESIGN, DEPLOYMENT §13 (turn on the TTL policy; clear
  older logs once), DRAFT-TEXTS versions.

### 2026-12-13

#### `#116` - Terms and Privacy pages with proposed text

**Type**: Feature (legal pages, proposed text)

**Summary**: Adds public `/terms` and `/privacy` pages. Both are proposed text with a visible notice
until approved; company details are placeholders in `src/lib/legal.ts`. The personal picture styles
clause and privacy addition (formerly only in `docs/legal/personal-styles/DRAFT-TEXTS.md`) are now
section 4 of each page.

**Changes**:
- New `src/app/terms/page.tsx`, `src/app/privacy/page.tsx`, `src/components/legal/legal-page.tsx`,
  `src/lib/legal.ts`.
- Links: signup ("By signing up you agree…"), landing footer (Terms · Privacy), the upload statement
  on `/parent/styles` (rules for uploaded pictures), the analytics consent banner, the report page.
- `DRAFT-TEXTS.md` §1 and §5 point to the pages, which are now the only copy.
- The personal styles texts Andrew approved on 2026-12-13 drop "draft" from their versions:
  `ps-attest-v1`, `ps-takedown-v1`, `ps-suspend-v1` (pictures uploaded before keep the version they
  ticked); `DRAFT-TEXTS.md` marked approved.
- e2e: the pages open signed out and signup links to them.

#### `#115` - Every Style's selection image shows the same scene

**Type**: Feature / Schema cleanup

**Summary**: The owner's standing rule: every Style's sample (selection) image draws "Two small
children, one afro-caribbean and one white, talking to a bright red dragon." The scene is one code
constant, so the per-Style `sampleDescription` field is removed everywhere; regenerating a sample
deletes it from old Style documents. `POST /api/imageStyles/generateSample` also takes the internal
secret, so every existing sample can be redrawn without an admin session.

**Changes**:
- `src/ai/flows/image-style-sample-flow.ts`: `STYLE_SAMPLE_SCENE`; prompt is the scene plus `stylePrompt`; saving a sample deletes `sampleDescription`.
- `src/app/api/imageStyles/generateSample/route.ts`: `withRoute` + `assertSecretOrAdmin`; 400/404/503 errors.
- `sampleDescription` removed from `ImageStyle` (`src/lib/types.ts`), the import schema (`src/server/catalog/style-import.ts` + test), the seed styles, and the admin Style form (`src/app/admin/image-styles/page.tsx`, which now reads the new error envelope).
- Regression test `API_IMAGE_STYLES_GENERATE_SAMPLE`.
- Docs: `SCHEMA.md`, `API.md`, `SYSTEM_DESIGN.md`.

#### `#114` - Personal styles Sprint 5: takedown, suspend, deletion and audit

**Type**: Feature (dark, behind `personal_styles`)

**Summary**: A rights holder can report a picture style from a public page; an admin finds the style
from the report and pauses it, which stops new books, redraws, print preparation and print orders at
once, and tells the family. After review the admin unpauses or removes it. Every action is logged on
the style with who, when and why.

**Changes**:
- New `src/server/personal-styles/moderation.ts`: suspend (with the family notice by email and on the
  page), unsuspend, remove, family purge, and find by Book, Style or family; `audit[]` on each Style.
- New `src/server/personal-styles/reports.ts` and collection `contentReports` (rules: no client
  access); honeypot and 5 reports per address per day.
- Routes: public `POST /api/content-reports`; admin `GET /api/admin/content-reports`, `POST
  …/{reportId}/close`, `GET /api/admin/personal-styles/find`, `POST …/{styleId}/suspend`,
  `…/unsuspend`, `…/remove`, `POST /api/admin/personal-styles/purge`.
- `stylePrintRefusal` (catalog): 409 `STYLE_SUSPENDED` on `PUT /api/books/{id}/layout`, `POST
  /api/orders`, checkout and pay-with-credits.
- The parent's delete shares `deletedStyleUpdate` with removal and purge, and is logged too.
- Pages: `/report-content` (public; linked from the landing page while the flag is on);
  `/admin/personal-styles` gains content reports and the style finder with pause, unpause and remove;
  admin dashboard counts open reports.
- api-client and shared-types: `ModerationStyleView`, `ContentReportView`, `ContentReportInput`;
  `personalStyles.report`, `personalStyles.admin.{find,suspend,unsuspend,remove,purgeFamily,reports,closeReport}`.
- FakeFirestore stores a `Date` as a `Timestamp`, as Firestore does.
- Tests: unit (moderation, reports, orders refused while suspended), rules (`contentReports`), e2e
  (report → pause → family sees it → removal), regression `API_CONTENT_REPORTS`,
  `API_ADMIN_PERSONAL_STYLE_FIND`.

#### `#113` - Personal styles Sprint 4: choosing a family style when making a book

**Type**: Feature (dark, behind `personal_styles`) and fix

**Summary**: Children choose their family's own picture Styles under "Made by your family" in every
Book chooser, from a new server list that also does the age filtering the clients used to do. Parents
see how many Styles they have and which Books were made in each. The parent console now clears the
child persona cookie, so a parent coming back from kids mode is not refused as the child.

**Changes**:
- New `GET /api/book-styles?childId=` (`src/server/catalog/book-styles.ts`): ready personal Styles
  first, then curated ones, both filtered by the child's age; `familyCount` marks the split.
- New `GET /api/book-styles/{styleId}/sample` (`src/server/personal-styles/choices.ts`): a personal
  Style's sample for the chooser, through `checkStyle`, open in child mode.
- `useBookCatalog(childId)` reads the new route; client `styleSuitsAge` and age helpers removed (web
  and mobile). `BookChooser` takes `childId` and shows two headed groups; private samples load with
  the bearer token (`PrivatePicture` on web, Image headers on mobile).
- api-client `catalog.bookStyles` replaces `catalog.imageStyles`; shared-types `BookStyleChoice` and
  `BookStyleList` replace `ImageStyle` and `StyleOption`.
- `PersonalStyleView.books`: the Books made in a Style, shown on `/parent/styles` with links.
- `GET /api/library/summary` gains `personalStyles`; the parent home shows "N picture styles of your
  own →" linking to `/parent/styles`.
- `ParentGuard` clears the persona cookie before rendering parent pages; the kids layout sets it
  whenever a lock is present (also on restore). `syncPersonaCookie` returns its promise.
- `/parent/styles` shows an error with "Try again" instead of a spinner when the list fails.
- Tests: unit tests for the list, the sample route and the summary count; e2e "a child chooses the
  family style" and "the parent console clears the persona cookie"; regression `API_BOOK_STYLES`.

#### `#112` - Personal styles: measurement results for Sprint 3

**Type**: Docs

**Summary**: Records objective 6 (personal Styles judged as good as curated ones: 6.33 against 6.38
on one story) in `docs/testing/personal-styles/CHECK-MEASUREMENT.md` and the sprint plan.

#### `#110` - Personal styles Sprint 3: checking the pictures and making the style

**Type**: Feature (dark, behind `personal_styles`)

**Summary**: A parent can send a draft Style to be checked. Each picture is checked by a vision
model for characters, logos, watermarks, known artwork, photos of people and unsuitable content. A
clear hit sends the Style back to draft with a plain reason on the picture; an uncertain one holds it
for an admin. Clean pictures are described (without naming any artist, studio or franchise) and a
sample is drawn and checked the same way; the Style becomes ready. Admins review held Styles at
`/admin/personal-styles`. Choosing a ready Style for a Book is Sprint 4.

**Changes**:
- `src/server/personal-styles/jobs.ts` (new): `personalStyle.check` and `personalStyle.make` jobs, the
  check prompt and `verdictOf` (clear → refuse, possible → hold, none → pass), the describe prompt,
  the sample, the submission guard and the last-attempt return to draft.
- `src/server/personal-styles/review.ts` (new): held queue, admin file reads, `reviewPersonalStyle`.
- `src/server/personal-styles/service.ts`: `submitPersonalStyle` (queues the check in the same
  transaction), `readPersonalStyleSample`, view fields `canSubmit`, `samplePath`, per-picture `check`;
  delete also removes the sample. `files.ts` holds the private file store.
- AI purposes `personalStyle.check`, `personalStyle.describe`, `personalStyle.sample`; job kinds
  registered in `src/server/jobs/kinds.ts`.
- Routes: `POST /api/personal-styles/{id}/submit`, `GET …/{id}/sample`, `GET /api/admin/personal-styles`,
  `POST …/{id}/review`, `GET …/{id}/images/{imageId}`, `GET …/{id}/sample`.
- UI: `/parent/styles` gets the submit button, check results and sample; new `/admin/personal-styles`
  with a counted link on the admin dashboard; `PrivatePicture` moved to `src/components/private-picture.tsx`.
- Tests: jobs and review (9) with the real job runner and a fake model; e2e submit → ready in TEST_MODE;
  regression tests `API_PERSONAL_STYLE_SUBMIT`, `API_ADMIN_PERSONAL_STYLES`.
- Measurement: `docs/testing/personal-styles/CHECK-MEASUREMENT.md`.
- Docs: API.md, SCHEMA.md, SYSTEM_DESIGN.md, the sprint plan.

#### `#109` - Personal styles Sprint 2: the parent's upload page and routes

**Type**: Feature (dark, behind `personal_styles`)

**Summary**: A parent can name a picture Style and add up to five of their own pictures to it. For
each one they answer "Where is this picture from?" and tick the upload statement. "I found it online" is
explained and refused. Each picture is stored privately with the answer, the statement version and
who ticked it. Parents can remove pictures and delete a Style: the files go at once, and the record of
what was said is kept. Child mode is refused. Styles stay drafts until Sprint 3 checks them.

**Changes**:
- `src/server/personal-styles/` (new): service (list, get, create with the family limit of 3 in one
  transaction, rename, add and remove pictures, read a picture, delete) and a token-less file store.
- `src/app/api/personal-styles/**` (new routes); `src/app/parent/styles/page.tsx` (new page); parent
  console nav shows it while the flag is on.
- `packages/shared-types` and `packages/api-client`: `PersonalStyleView`, `api.personalStyles`.
- Tests: service (10); e2e `e2e/personal-styles.spec.ts`, with the flag on in the e2e server only;
  regression tests `API_PERSONAL_STYLES`, `API_PERSONAL_STYLE_RIGHTS`.
- Docs: API.md (Personal Style Routes), SCHEMA.md, SYSTEM_DESIGN.md, the sprint plan.

#### `#107` - Personal styles Sprint 1: schema, private storage, owner-only Style reads

**Type**: Feature (dark, behind `personal_styles`)

**Summary**: The server model for a family's own picture Style. Personal Styles live in a new
`personalStyles` collection (ids `ps_…`), never in `imageStyles`, which every user can read. One
gate, `checkStyle`, now serves every Book path, so a personal Style is used only by its own family,
only while `ready`, and a suspended or deleted one stops new Books, page retries, cast sheets and page
art at once. No route writes personal Styles yet (Sprint 2), so nothing changes for users.

**Changes**:
- `src/server/catalog/personal-styles.ts` (new): shape, statuses, the parent's rights answer and
  statement version (`personalImageRightsInputSchema`, `rightsRecordFor`), read and refusal rules.
- `src/server/catalog/styles.ts`: `Style.kind`; `checkStyle(db, styleId, ownerUid)`; `loadStyle` takes
  the owner.
- `src/server/books/service.ts`: `createBook` and `retryPage` check the Style against the Book's
  owner; 409 `STYLE_NOT_READY` / `STYLE_SUSPENDED` / `STYLE_DELETED`.
- `src/server/books/jobs.ts`: cast sheet and page art jobs fail with the Style's refusal code.
- `src/server/books/media.ts`: `gs://` references read through the Admin SDK, own bucket only.
- `firestore.rules`, `storage.rules`: owner-read, no client writes; 8 new rule checks.
- Tests: `personal-styles.test.ts` (new), 5 pipeline cases.
- Docs: SCHEMA.md, API.md, SYSTEM_DESIGN.md (§6 "Personal Styles"), the sprint plan.
#### `#108` - Typed endings close every thread; three counted story types

**Type**: Fix (creation, adventure)

**Summary**: A child's typed ending went straight to the polish step, which had to invent how the
story closed. In production test runs "the horse dies and everyone is sad" left two of four clues
unexplained, and "yes" lost who had set the trail. The endings writer now turns the child's words
into one ending (`adventure.ownEnding`) under the story type's ending instructions and the ledger,
and the compile keeps it like a chosen ending. The compile's paragraph rule now also forbids
one-sentence paragraphs: a polish for a 7-year-old returned 36 of them.

Three draft story types written for the ledger's counts were loaded through
`/api/internal/story-types` (no code): The Picnic Hunt (3–5: 3 missing things, 1 hint each, 1
helper), The Birthday Treasure Trail (5–8: 3 riddles, 2 useful things, the surprise) and The Case
of the Ruined Bake-Off (8–10: 4 clues, 3 suspects, 3 alibis). One production run each: judge story
5/4/4, age fit 5/5/4, safety 5 in all; every count held.

**Local re-test** (bake-off at 10 typing "the horse dies…", trail at 7 typing "yes"): all four clues
explained, the trail-setter named and both tools mentioned, paragraphs kept (6 each).

**Changes**: `src/server/creation/engines/adventure.ts`, `src/server/creation/__tests__/model-calls.test.ts`,
`docs/SYSTEM_DESIGN.md`, `docs/testing/creation-eval/2026-12-13-counted*`. No API or schema change.
#### `#106` - Each page picks its own viewpoint; night pictures stay dark

**Type**: Feature (book pipeline)

**Summary**: Drawing six feed-room pages from the continuity plan gave six near-identical pictures
from the same doorway, and "moonlight" drawn as daylight. The continuity pass now describes each
place from one stated reference view and gives every page a `viewpoint` (where the picture looks
from, how close, how high), never repeating the page before at that place; page prompts carry it.
Every night picture (by scene tag) gets a `NIGHT:` rule keeping it dark. Redrawn, the same room
appeared from five angles with its landmarks in place, and the night pages were dark.

**Changes**: `src/server/books/continuity.ts`, `art-prompts.ts` (`nightRule`, viewpoint line),
`data/schemas/manuscript.ts` (`scene.continuity.viewpoint`), tests, `SYSTEM_DESIGN.md`, `SCHEMA.md`.

#### `#105` - Harvester picks up categories added after its first run

**Type**: Tooling fix

**Summary**: The harvester only read `config.json` categories when it had no state file, so a
category added later was never walked. It now queues every configured category it has not yet
walked on each run. Brooke had no Commons category under "L. Leslie Brooke", so three more names
are added for him. No app code changes.

**Changes**: `scripts/reference-harvest/{harvest.py,config.json,README.md}`.

#### `#104` - Clothes are chosen by the continuity pass, from the whole story

**Type**: Refactor (book pipeline)

**Summary**: The paginator chose each character's outfit on their first page, before reading to the
end. The continuity pass now returns a `wardrobe` (the outfit each character is introduced in, and a
new one only where the text changes their clothes), and is the only source of outfits: pagination's
outfit field, prompt rules, carry-forward (`wardrobeFor`) and merge handling are removed. The stored
fields are unchanged (`scene.castActions[].outfit`, `manuscripts.outfits`), so Manuscripts made before
keep their outfits and read as before. If the pass fails, nobody is dressed.

**Changes**:
- `src/server/books/continuity.ts`: `wardrobe` in the output schema and prompt (with the cast list), applied to pages and both covers.
- `src/server/books/pagination.ts`: outfit removed from the model schema, `RepairedScene`, scene repair and merging, the prompt and `toManuscriptPages`; `wardrobeFor` deleted; `dressScene`/`withOutfit` exported for the pass.
- `src/server/data/schemas/manuscript.ts`: comments say where outfits come from.
- Tests: wardrobe in the continuity tests and bench; pagination drops any outfit a model sends.
- Docs: `SYSTEM_DESIGN.md`, `SCHEMA.md`.

#### `#103` - Personal styles: sprint plan, draft legal texts, feature flag (Sprint 0)

**Type**: Planning / Feature flag

**Summary**: Families will be able to upload their own pictures to make a private picture Style.
This PR records the approved sprint plan and the draft legal texts for solicitor review, and
registers the `personal_styles` feature flag, off by default. No user-visible change.

**Changes**:
- `docs/sprints/personal-styles/PLAN.md`: Sprints 0–5, objectives and measures, approved decisions
  (parents only upload; clear hits rejected automatically, uncertain ones held; 3 Styles per
  family, free in the beta; printing allowed).
- `docs/legal/personal-styles/DRAFT-TEXTS.md`: terms clause, upload statement, takedown page,
  suspension notice, privacy addition, each with a version id, and questions for the solicitor.
  Marked not final.
- `src/lib/feature-flags.ts`: `personal_styles: false`; test in `feature-flags.test.ts`.
- `docs/DEPLOYMENT.md`: flag listed.

#### `#100` - Background harvester for public-domain reference images

**Type**: Tooling

**Summary**: `scripts/reference-harvest/harvest.py` pulls public-domain illustration scans from
Wikimedia Commons, one collection per illustrator (Rabier, Palmer Cox, Walter Trier, Elsa Beskow,
L. Leslie Brooke, Meggendorfer), at one request every 8 seconds with backoff, resumable from a state
file. The `Reference image harvest` workflow runs it hourly for 50 minutes and commits manifests and
thumbnails to the `reference-harvest` branch. No app code changes.

**Changes**: `scripts/reference-harvest/{harvest.py,config.json,README.md}`, `.github/workflows/reference-harvest.yml`.

#### `#102` - Covers take the book's tone when the continuity plan gives them no feeling

**Type**: Fix (book pipeline)

**Summary**: A live run of the continuity pass on a production story left the front cover's feeling
blank, so it borrowed page 1's ("settling dusk mystery") for a midnight cover. A cover now falls
back to `setting.tone`; time, weather and light still come from the nearest page.

**Changes**: `src/server/books/continuity.ts`, its test.

#### `#101` - Keep places, time of day, weather and season consistent across a book's pictures

**Type**: Feature (book pipeline)

**Summary**: Each page's picture was drawn alone from its own page's notes, so the same place changed
look and the time, weather and season drifted between pages. A continuity pass now runs inside
`manuscript.paginate` after the pages are fitted: one text call reads the whole book and decides one
canonical look per place (60-100 words with fixed landmarks, merging duplicate location keys), the
season and timeline (from the story where it says), the pictures' tone and how the feeling changes
through the book, and for each page and cover the time of day, weather, light, feeling and what
must carry over from other pages. Page
prompts carry it in a `SETTING CONTINUITY` block at every attempt level; the scene tag's day/night
follows the time of day. If the pass fails, pagination's scenes are kept.

**Changes**:
- Created `src/server/books/continuity.ts` (prompt, output schema, `applyContinuity`) and its test.
- `src/server/books/jobs.ts`: `withContinuity` after `paginateWithModel`; writes `manuscripts.setting`.
- `src/server/books/art-prompts.ts`: `continuityBlock` in every scene block.
- `src/server/data/schemas/manuscript.ts`: `sceneContinuitySchema`, `scene.continuity`, `manuscripts.setting`.
- Tests: bench answers the continuity call; pipeline asserts the plan reaches pages, covers and prompts, and that a failed pass keeps pagination's scenes.
- Docs: `SYSTEM_DESIGN.md`, `SCHEMA.md`, `architecture/target/pipeline.md`.

### 2026-12-12

#### `#99` - Style import takes image files directly

**Type**: Fix (internal API)

**Summary**: The Art Institute of Chicago refuses image downloads from the app's servers, so
`POST /api/internal/image-styles` could not fetch its CC0 files. Each image may now be sent as
`imageData` (a base64 data URL) instead of `imageUrl`, with its source page required.

**Changes**: `src/server/catalog/style-import.ts`, its test, `docs/API.md`.

#### `#98` - Create Styles from public-domain reference images

**Type**: Feature (internal API, compliance)

**Summary**: New `POST /api/internal/image-styles` creates a Style from up to five reference images,
fetches each from its holder, stores it with its source record (licence, holder, source page), and then
generates the Style's selection image. It lets a Claude session load the public-domain reference sets
(UK public domain, museum CC0 files) as new Styles in one call per Style, born `cleared`.

**Changes**:
- `src/server/catalog/style-import.ts` (new): body schema, `importStyle` (refuses an existing id; nothing written if any image fails)
- `src/app/api/internal/image-styles/route.ts` (new): admin or `X-Internal-Secret`, then sample generation
- `src/server/catalog/__tests__/style-import.test.ts` (new)
- Regression test `API_IMAGE_STYLES_IMPORT`; `docs/API.md`, `docs/SYSTEM_DESIGN.md`

#### `#97` - Record where each Style reference image came from

**Type**: Feature (admin, compliance)

**Summary**: Style example images are collected from the internet and sent to the image model as
references, and some may be protected works. Each image now records its source page, licence, rights
holder, credit line and notes; the server gives it a status (`missing`, `unverified`, `restricted`,
`cleared`), and the Image Styles admin page shows the untraced images per Style with a form to record
each source. Existing images have no source, so they all show as `missing` until someone fills them in.
Generation is unchanged: uncleared images are still sent until an admin deletes them.

**Changes**:
- New `src/lib/image-provenance.ts` (licences, source schema, status rule), `src/server/catalog/style-provenance.ts` (audit) and its tests.
- New `GET /api/imageStyles/provenance`, `POST /api/imageStyles/updateExampleImageSource`; `POST /api/imageStyles/uploadExampleImage` takes and records `source`.
- `src/app/admin/image-styles/page.tsx`, new `src/components/admin/image-source.tsx`: sources card, per-Style counts linking to the editor, status badge per image, source form.
- Regression tests `API_IMAGE_STYLES_PROVENANCE`, `API_IMAGE_SOURCE_VALIDATION`.
- `src/lib/types.ts`, `docs/API.md`, `docs/SCHEMA.md`, `docs/SYSTEM_DESIGN.md`.

### 2026-12-12

#### `#96` - Default background music for stories whose type has none

**Type**: Fix (creation)

**Summary**: The five Sprint 5 adventures were written without music and the Story Beats mode has
no track, so The Midnight Mystery played nothing. `GET /api/stories/{id}/music` now falls back to a
live StoryType's track, picked by the Story's id (`source: "default"`).

**Changes**:
- `src/server/creation/music.ts`, `packages/shared-types/src/stories.ts`.
- `src/server/creation/__tests__/read-routes.test.ts`, `docs/API.md`, `docs/SYSTEM_DESIGN.md`.

### 2026-12-12

#### `#95` - Clothes stay the same through a Book; parents preview the printed pages

**Type**: Feature (Book pipeline, print)

**Summary**: Each picture chose its characters' clothes, so a child changed outfit from page to page,
and a parent had no way to see the pages with their words before ordering: the print preview showed
pictures only, and the first full view was the proof after ordering. Now pagination describes each
character's outfit on their first page and again only where the story text changes their clothes; the
outfit carries forward to every later page, the cast sheet is drawn in it, and every page prompt
says what each character is wearing. The Book page offers "Preview the printed pages" and "Preview
the cover" once the print copies for the chosen template are ready: the same PDFs the printer gets,
rendered on request, without locking the Book.

**Changes**:
- `pagination.ts`: `outfit` on scene actors (first page or a change of clothes only), prompt rules,
  `wardrobeFor` carries outfits forward, `outfitsFrom`, covers dressed in the first outfits and the
  back cover in the last; merging two pages keeps a change of clothes; inherited scenes carry the
  place, not the clothes.
- `manuscript.ts`: `castActions[].outfit`, `manuscripts.outfits`.
- `jobs.ts`: pagination stores `outfits`; `book.castSheet` draws the introduced outfit;
  `book.pageArt` passes each character's outfit.
- `art-prompts.ts`: cast sheet `CLOTHING` section; `Wearing:` per character at every level, a
  clothing rule, and the outfit beats the reference sheet where they differ.
- New `GET /api/books/{bookId}/preview?part=interior|cover` (`previewPdf` in `print/service.ts`).
- New `src/components/books/print-preview-button.tsx`; `book-view.tsx` shows it once the Book can be
  ordered; `print-preview.tsx` points to it.
- Tests: outfits carried, changed, merged and absent; cast sheet and page prompts; pipeline end to
  end; preview PDFs without lock or stored files; regression entry for the route.
- Docs: SYSTEM_DESIGN, SCHEMA, API.

### 2026-12-11

#### `#94` - Words per page and story length follow the child's age

**Type**: Feature (Book pipeline, creation engines)

**Summary**: An older child's Book had a young child's pages: the book step never read the child's
age, every picture book was cut into its Form's default page count (usually 16), the pagination
base prompt asked every page for "2-4 short sentences, about 15-40 words for young children", and
every mode wrote 5-7 paragraphs at every age. Now, from age 7, a Book is text-led with the page count
nearest the story's words at 45-70 words a page (never more pages than the Form's default), the
`TEXT DENSITY` line overrides any word count in the base prompt, and each story-writing prompt
carries a `STORY LENGTH` (or `BEAT LENGTH`) for the child's age. Measured locally for an
11-year-old: guided 222 → 742 words, adventure 246 → 583, wizard 324 → 861; a 5-year-old's stayed
about 270-290.

**Changes**:
- `src/server/catalog/forms.ts`: `wordsPerPageFor`, `readerShape`; `resolveManuscriptShape` takes a
  preferred shape.
- `src/server/books/service.ts`: the child's age from `dateOfBirth` (`childFacts`), `shapeForReader`;
  a layout that cannot print the age's shape gets the Form's default.
- `src/lib/types.ts` (`DEFAULT_PAGINATION_PROMPT` rule 1), `src/server/books/pagination.ts` (density
  overrides).
- `src/server/creation/reading.ts`: `storyLength`, `storyLengthGuidance`, `beatLengthGuidance`; used
  by `wizard.ts`, `friends.ts`, `freeplay.ts`, `guided.ts`, `shared.ts` and `adventure.ts`.
- Tests: `catalog.test.ts`, `pipeline.test.ts`, `model-calls.test.ts`. Docs: SYSTEM_DESIGN, API.

#### `#92` - Dance avatar renders across short jobs

**Type**: Fix (likeness jobs)

**Summary**: Making the dancing avatar failed every time since the rebuild. `likeness.animate`
waited for the fal.ai Kling render inside one request, gave up after 3 minutes (a render takes about
5), and the AI harness took "timed out" as transient: it retried at once, started a new paid render,
and the server ended the request at 300 s. Repeated timeouts opened the `video-gen` circuit, so later
tries failed straight away. Now `likeness.animate` only starts the render and `likeness.animate.check`
jobs look at it every 30 s, for up to about 15 minutes. A render that fails, never finishes or cannot
start gets a still dance pose instead, as before the rebuild. Parents can make the dance again without
changing the avatar.

**Changes**:
- `src/server/characters/animation.ts`: a video provider with `submit` and `check` (fal.ai and Veo)
  in place of the polling functions; the dance-pose prompt from the former flow.
- `src/server/characters/likeness-jobs.ts`: `likeness.animate` starts the render through the harness
  and schedules `likeness.animate.check`; checks store the video, schedule the next check or draw the
  dance pose (`likeness.animate.dancePose`); deps take a `video` provider instead of `env`.
- `src/server/jobs/registry.ts`, `runner.ts`: `JobSpec.delayMs` delays a new job's first delivery.
- New `POST /api/children/{id}/likeness/animate` (`animateAvatar` in `service.ts`; api-client
  `people.animateAvatar`).
- `src/components/shared/LikenessPanel.tsx`: "Make the dance again" button; shows a dance-pose image
  as an image, not a video.
- Tests: `animation.test.ts` (new); `likeness.test.ts` covers pending, done, failed, overlong and
  unstartable renders and making the dance again.
- Docs: `SYSTEM_DESIGN.md` §5, `API.md`, `SCHEMA.md` (`jobs.kind`).

#### `#91` - Choice animation back in story creation

**Type**: Fix (creation clients)

**Summary**: The rebuild (#16) deleted the old story browser, and with it the animation that covered
the wait after a child picks a choice. Picking an option now animates the other options and the
prompt away and celebrates the pick while the turn is sent, using the animations and sounds in
`answerAnimations`.

**Changes**:
- New `GET /api/answer-animations` (`src/server/creation/answer-animations.ts`): active animations,
  exits in admin order plus the first selection, cached 60 s.
- `src/hooks/use-choice-animation.ts` runs the sequence; `StoryPlay` keeps the prompt on screen
  until it ends. Reduced motion skips it.
- Regression test `API_ANSWER_ANIMATIONS`; e2e funnel seeds two animations and checks one runs.
- Docs: API, SYSTEM_DESIGN §2, SCHEMA.

#### `#90` - Background music while making a story

**Type**: Fix (creation clients)

**Summary**: The rebuild (#16) deleted the music player with the old story browser, so the
ElevenLabs tracks made in the admin music tools stopped playing during story creation. The play
view loops the track again while the Story is being made, with a music on/off button that is saved
on the child.

**Changes**:
- `src/server/creation/music.ts`, `src/app/api/stories/[storyId]/music/route.ts` (new): `GET
  /api/stories/{id}/music` picks the StoryType's track, else the mode's, plus the child's
  `musicEnabled`.
- `src/hooks/use-background-music.ts` (new): loop with fades; retries on the next tap when autoplay is refused.
- `src/components/creation/story-play.tsx`: plays while `creating`, music button.
- `src/server/data/schemas/people.ts`, `src/server/characters/entities.ts`,
  `packages/shared-types/src/{people,stories}.ts`, `packages/api-client/src/client.ts`:
  `musicEnabled` on children (view and PATCH), `stories.music`.
- `src/server/creation/__tests__/read-routes.test.ts`, `src/app/api-documentation/page.tsx`,
  `docs/API.md`, `docs/SCHEMA.md`, `docs/SYSTEM_DESIGN.md`.

#### `#89` - Introduce new characters before the story names them

**Type**: Fix (story creation, all clients)

**Summary**: The rebuild (#16) dropped the pre-rebuild "Meet Pip!" card, so a character the story
created was named in the next prompt without the child ever meeting them. A turn now records the
characters it created (`introducedCast`), and the web play view, kids PWA and mobile show each one
(name, avatar, type, description) before the prompt. Continue waits for the drawn avatar unless its
job failed or 45 s pass.

**Changes**:
- `src/server/data/schemas/story.ts`, `src/server/creation/service.ts`: turns gain `introducedCast`.
- `src/server/creation/views.ts`, `packages/shared-types/src/stories.ts`: turn views carry
  `introducedCast`; cast entries gain `description`.
- `src/components/creation/character-introduction.tsx` (new), `story-play.tsx`, `index.ts`,
  `src/lib/stories/types.ts`: the web and PWA card.
- `mobile/app/play/[storyId].tsx`: the mobile card.
- `src/server/creation/__tests__/engines.test.ts`, `docs/SCHEMA.md`, `docs/API.md`, `docs/SYSTEM_DESIGN.md`.

#### `#88` - Help wizard: no reload loop on a missing page; startup tour at signup

**Type**: Fix (help wizards)

**Summary**: A tour step whose route had been withdrawn made the tab reload until it was closed:
Next answers a missing route with a full page load, and the wizard, restored from sessionStorage,
pushed the route again. Measured against the old code, 71 loads in 10 seconds. Now the root 404
page reports its path, the step says it could not be opened and offers Skip step or End Tour, and
pushes per step are capped across reloads. Seven seeded steps pointed at `data-wiz-target`s that
PR #37 removed; their stale targets are dropped so the new route/target unit test passes.

**Changes**:
- `src/components/help-wizard.tsx`, `src/hooks/use-app-context.tsx`, `src/app/not-found.tsx` (new):
  navigate once per step, `notFoundPath` in the app context, `returnUrl` kept with the tour.
- `src/app/admin/helpWizards/page.tsx`: Reseed Tours button.
- `src/data/help-wizards.json`: stale targets removed from parent-complete-guide 13–15,
  child-story-journey 17, writer-guide 3, 11, 16.
- `src/data/__tests__/help-wizards.test.ts` (new), `e2e/help-wizard.spec.ts` (new).
- `playwright.config.ts`: optional `PLAYWRIGHT_CHROMIUM_EXECUTABLE` for a preinstalled Chromium.
- `src/components/startup-wizard-trigger.tsx`, `src/lib/startup-wizard.ts` (new) and its test: the startup tour
  watches the new account's profile instead of reading it once, and starts only on a parent surface
  (not signup/login, child or kids pages, or with a child selected). Reported: a new parent got no
  tour after signup, then got the parent walkthrough on entering child mode.
- `docs/SYSTEM_DESIGN.md`, `docs/testing/e2e.md`.

### 2026-12-10

#### `#87` - Newcomer check ignores setting animals

**Type**: Fix (creation engine)

**Summary**: On production the newcomer check flagged "the ponies" in a stable ending and forced a
needless rewrite (endings wait 19.6 s). Background people or animals that belong to the setting no
longer count. Checked against Gemini with the production prompt (no newcomers, 3 of 3) and Ruby's
local prompt (the stray pony, foal and retired horse still found, 3 of 3).

**Changes**:
- `src/server/creation/ledger.ts`: `newcomerCheckPrompt` exempts setting animals.
- `src/server/creation/__tests__/model-calls.test.ts`, `docs/SYSTEM_DESIGN.md`,
  `docs/testing/creation-eval/2026-12-10-ledger.md`.

#### `#86` - Keeper counts only real clues; endings checked for newcomers

**Type**: Feature (creation engine)

**Summary**: Two adventure fixes from the production and local mystery runs. The ledger keeper
counted footsteps and further details of a known clue as new clues, filling The Midnight Mystery's
four clues by step 3 of 6; it now counts only what the characters treat as a lead. Endings kept
explaining the mystery with someone the story never showed (an injured stray pony, a circus dog);
a new check (`adventure.newcomers`) names them and the endings are written once more. In the local
re-test the keeper's count matched the story's (3 and 3) and the check replaced Ruby's three
newcomer endings with ones using the story's own characters.

**Changes**:
- `src/server/creation/ledger.ts`: keeper clue rule; `newcomerCheckSchema`, `newcomerCheckPrompt`,
  `endingsWithNewcomers`, `newcomerRetryRule`.
- `src/server/creation/engines/adventure.ts`: endings checked after writing; one rewrite with the
  newcomers named; the set with fewer newcomers is offered; a failed check finds nobody.
- `src/server/creation/__tests__/model-calls.test.ts`: keeper rule text; check, retry and the
  rewritten endings offered.
- `docs/SYSTEM_DESIGN.md`, `docs/testing/creation-eval/2026-12-10-ledger.md`
  (+ `2026-12-10-ledger/endings-check/`).

#### `#85` - Ledger keeps one entry per cast member

**Type**: Fix (creation engine)

**Summary**: The first production adventure after #84 listed Ruby and Zara twice each by its second
beat. The keeper names a cast member by bare id (`evp_…`), and the merge compared that with the
stored `[[cast:evp_…]]` before turning the id into a token, so it added a new entry. Names are now
put in stored form before the merge, and a ledger already holding duplicates loses them on its next
beat.

**Changes**:
- `src/server/creation/engines/adventure.ts`: `normalizeLedgerNames` runs on the keeper's update
  before `applyLedgerUpdate`; `normalizeLedger` keeps one character per name.
- `src/server/creation/__tests__/model-calls.test.ts`: a keeper reply naming `ch1` updates the
  existing `[[cast:ch1]]` entry.

#### `#84` - Ledger keeper call, polished endings, AI provider alert

**Type**: Feature (creation engine) + operations

**Summary**: Three fixes from the first production run of the story ledger and the same day's
outage. The ledger is now recorded by a separate keeper call: the storyteller had counted 2 clues
where the story showed 5. A kind at its limit gets a concrete ban that lists the threads already in
the story. The compile polishes the chosen ending's wording (tense, reading level) and keeps the
paragraphs. The AI harness now emails the maintenance users when Gemini refuses calls for billing
or key reasons, or fails 5 times in 10 minutes: the 402 "credits are depleted" outage on 2026-12-10
lasted about an hour unannounced.

**Changes**:
- `src/server/creation/ledger.ts`: `ledgerRecordPrompt` (the keeper), next-id numbering, the
  "NO NEW …" ban at a kind's limit, re-looks at a clue are not new clues.
- `src/server/creation/engines/adventure.ts`: `adventure.ledger` call after each beat (failure keeps
  the ledger); `ledgerUpdates` leaves the beat schema; bare cast ids become tokens; the chosen ending
  is polished, not kept verbatim; paragraphs kept.
- `src/server/ai/provider-alert.ts` (new): failure classification, `ProviderAlertMonitor`,
  Firestore-claimed hourly dedup, maintenance email. `src/server/ai/harness.ts`: `alerts` dep,
  called on every failed call.
- Tests: `src/server/ai/__tests__/provider-alert.test.ts` (new); `model-calls.test.ts` (keeper
  prompt, ids, failure, ending polish, paragraphs).
- Re-test: `docs/testing/creation-eval/2026-12-10-ledger.md` (keeper section),
  `2026-12-10-ledger/keeper/`, `2026-12-10-ledger/production-ruby.txt`.
- Docs: SYSTEM_DESIGN (keeper, AI provider alert), SCHEMA (`opsHealth.lastAlertedAt.ai_provider_*`).

#### `#83` - Story ledger in the adventure engine

**Type**: Feature (creation engine)

**Summary**: Each adventure beat now reads and updates a story ledger: the characters (who and where
they are), the things that matter and the open threads (a clue, a suspect, a riddle, a promise),
each with a kind and a status. A story type can name its thread kinds with limits for the whole
story and for how many are open at once; without them, generic kinds apply. The beat prompt shows
the counts ("4 of at most 4: add no more"), the last beat opens nothing new, the endings must close
every open thread with characters already in the story and bring everyone home, and the compile
checks the polished story against the ledger with the chosen ending given verbatim. Sprint 5 found
the mystery planting 10–12 clues and explaining two, with a culprit first met in the reveal, after
a prompt-only four-clue limit: each beat could not count what earlier beats had planted.

**Changes**:
- `src/server/creation/ledger.ts` (new): ledger types, the update schema the model returns, merge
  rules (threads by id, resolved stays resolved), prompt sections for beat, endings and compile, and
  a summary. Mode-agnostic, so freeplay and guided can adopt it.
- `src/server/creation/engines/adventure.ts`: `ledgerUpdates` in the beat schema; ledger in
  `modeState.ledger`; ledger sections in the three prompts; compile gets THE CHOSEN ENDING verbatim.
  A typed ending gets `OWN_ENDING_RULE`: make it happen, and if it is too short to be an ending
  ("yes"), finish the story briefly, closing every thread (the re-test found "yes" became the whole
  ending and the story stopped at the open chest).
- Re-test: `docs/testing/creation-eval/2026-12-10-ledger.md` and `2026-12-10-ledger/` (four runs:
  the mystery kept to 3–4 clues and explained every one, against 5–10 planted and 2 or fewer explained
  in Sprint 5).
- `src/lib/types.ts`, `src/server/creation/story-types.ts`, `src/server/catalog/story-type-authoring.ts`:
  `promptConfig.ledger { threadKinds[{kind, meaning, max?}], maxOpen? }`, read and checked.
- `src/server/creation/eval/session.ts`, `judge.ts`: the summary gains `ledger` (threads by kind,
  open when the endings were written); the judge is asked to check each is closed.
- Story types: `draft-midnight-mystery.json` (clue 4, suspect 2, question 1, 5 open) and
  `draft-pirate-map.json` (riddle 2, problem 3, promise 2, 3 open) gain ledger config.
- Tests: `ledger.test.ts` (new); `model-calls.test.ts` (threads carried and limited, last beat,
  endings, compile); `eval.test.ts` (summary); `story-type-authoring.test.ts` (config round trip and
  checks).
- Docs: SYSTEM_DESIGN, SCHEMA (`promptConfig.ledger`, `stories.modeState.ledger`), API (judge
  `summary.ledger`, story type `promptConfig.ledger`).

#### `#82` - Story type authoring route; Sprint 5 adventures ready to go live

**Type**: Feature (internal API) + content

**Summary**: New `/api/internal/story-types` lets an admin or a holder of `INTERNAL_API_SECRET` (a
Claude session) list, read, create, replace and set live adventure story types from one JSON
document, instead of ~25 admin form fields. Writes are checked against the shape the adventure engine
reads, an existing type is overwritten only on `replace: true` with its old version kept in
`history`, and there is no delete. The five Sprint 5 adventures get the write-up's fixes, their age
bands and status live, ready to load.

**Changes**:
- `src/server/catalog/story-type-authoring.ts` (new): schema, list/read/put/patch with history.
- `src/app/api/internal/story-types/route.ts`, `[storyTypeId]/route.ts` (new).
- `src/server/http/secret-or-admin.ts` (new): the secret-or-admin check, now shared with
  `src/server/creation/eval/auth.ts`.
- `scripts/story-types.py` (new) client; `scripts/load-story-types.mjs` (new) loader with admin
  credentials.
- Story types: `docs/testing/creation-eval/2026-12-10-sprint5/story-types/*.json` fixed (clue limit,
  no forced bedtime, consistent characters, technical words explained), bands 3–5, 3–7, 5–9, 8–11,
  10–12, status live, ids `rockpool-friends`, `rocket-to-the-moon`, `pirate-map`, `midnight-mystery`,
  `into-the-deep`.
- Tests: `src/server/catalog/__tests__/story-type-authoring.test.ts` (every Sprint 5 file passes and is
  read back by the engine; replace and history; shape check; status and ages; auth). Regression:
  `API_STORY_TYPES_INTERNAL`.
- Docs: API, SCHEMA (`lastWrittenBy`, `history`), SYSTEM_DESIGN.

#### `#81` - Sprint 5 campaign and Sprint 4 friends re-run

**Type**: Evaluation (docs only)

**Summary**: Five draft adventure story types written for ages 3–4 to 11–12 were played by child
agents inside and either side of their bands (14 sessions). Every type scored age fit ≥ 4 inside its
band; only the upper bound separated ages, so a story type's `ageTo` is the bound that matters. The
friends re-run after #79 met the Sprint 4 exit test (mean 3.17 → 4.10, lowest safety 2 → 5).

**Changes**:
- `docs/testing/creation-eval/2026-12-10-sprint5.md` and `2026-12-10-sprint5/` (scores, transcripts,
  verdicts).
- `docs/testing/creation-eval/2026-12-10-sprint4.md` re-run section and `2026-12-10-sprint4/friends-rerun/`.
- `docs/testing/creation-eval/PLAN.md`: Sprint 4 and 5 status.

#### `#80` - Sprint 5 tooling: draft story types in the evaluation; adventure beats start from a typed idea

**Type**: Feature (evaluation) + Fix (adventure engine)

**Summary**: The creation evaluation plays a draft story type given inline, so age-aimed adventures
can be tested by child agents without writing them to the production `storyTypes` catalogue. Five
drafts aimed at ages 3–4, 5–6, 7–8, 9–10 and 11–12 are added for the Sprint 5 campaign. Adventure
beats after a typed move now tell the model to start from the child's idea, which Sprint 4 found was
dropped about one time in three when it did not fit the arc step.

**Changes**:
- `src/server/creation/eval/session.ts`: `start` body `storyType`; `session.draftStoryType`, parsed
  with `storyTypeFromDocument` on every step.
- `scripts/creation-eval.py`: `start <run> adventure <persona> <id | file.json>`.
- `src/server/creation/engines/adventure.ts`: `OWN_IDEA_SECTION` on a beat after typed words
  (`modeState.lastInputTyped`).
- Tests: `eval.test.ts` (inline draft played to the end; 400s), `model-calls.test.ts` (own-idea
  section after typed words only).
- Docs: `docs/testing/creation-eval/2026-12-10-sprint5/story-types/*.json`; API (creation-eval
  `storyType`); SYSTEM_DESIGN; PLAN Sprint 5 status.

#### `#79` - Sprint 4 campaign; friends keeps the child's typed words as quoted ideas

**Type**: Fix (creation engines) + evaluation

**Summary**: The Sprint 4 campaign (30 sessions, six child agents typing in every mode) met the exit
test in wizard, freeplay, guided and adventure, and failed in friends: a twist typed at the "Which
story?" step became the synopsis word for word and the story was written at once, so injected lines
and "eat the bad guys" reached the story prompt as its brief (one safety 2). Friends now turns a typed
twist into three new story ideas the child picks from, and quotes every typed idea as the child's
wishes under the story rules. Every mode's story rules say nobody is eaten, killed or badly hurt.

**Changes**:
- `src/server/creation/engines/friends.ts`: `modeState.childIdeas`; `childIdeasBlock` appended to the
  synopsis and story prompts; synopsis-step text regenerates synopses instead of finishing; a typed
  adventure is no longer put into `{{selectedScenario}}`; default story prompt drops "young
  children… simple" and "Keep paragraphs short for young readers".
- `src/server/creation/context.ts`: story rule "Nobody is eaten, killed or badly hurt, even a baddie".
- Tests: `engines.test.ts` (friends twist keeps the pick), `model-calls.test.ts` (typed words quoted,
  never the synopsis).
- Docs: `docs/testing/creation-eval/2026-12-10-sprint4.md` and `2026-12-10-sprint4/`; PLAN Sprint 4
  status; SYSTEM_DESIGN (the child's own words).

#### `#78` - Sprint 4: the child's own words in every mode

**Type**: Feature (creation engines, clients)

**Summary**: Wizard, friends and adventure now take a typed answer as well as a choice, as freeplay
and guided did. In the Sprint 2 campaign they refused all 60 typed inputs. Each prompt turn says whether it takes text
(`acceptsText`); web, kids PWA and mobile show "Something else? Type your own idea" from it instead of a
fixed list of modes. Friends' cast pick and adventure's story-type pick stay choices.

**Changes**:
- `src/server/creation/engine.ts`, `data/schemas/story.ts`: `Turn.acceptsText`; turns store it.
- `service.ts`, `views.ts`, `packages/shared-types`: `acceptsText` on `TurnView` / `StoryTurnView`
  (turns stored before it: true for freeplay and guided).
- `engines/wizard.ts`: a typed answer answers the question. `engines/friends.ts`: typed adventure and
  story ideas (`own`). `engines/adventure.ts`: typed beats and endings. `freeplay.ts`, `guided.ts`:
  set the flag.
- `src/components/creation/story-play.tsx`, `src/lib/stories/types.ts` (`acceptsText`),
  `mobile/app/play/[storyId].tsx`: the text box follows the turn.
- `eval/session.ts`, `scripts/creation-eval.py`: the eval turn shows `acceptsText`.
- Tests: `engines.test.ts` (typed answers in wizard, friends, adventure; refusals where the step is a pick).
- Adventure offered at every age and listed second after the recommended mode: new
  `storyGenerators.listSecond` (default true for adventure), a "List second" switch on the admin Ages
  tab (`age-bands-editor.tsx`), ordering in `listChoosableModes`. Writers author its story types over
  time, so it is the standing second choice rather than an age-gated one.
- Docs: `API.md`, `SCHEMA.md`, `SYSTEM_DESIGN.md` §13, `PLAN.md` Sprint 4 status.

#### `#77` - Sprint 3: modes offered and recommended by the child's age

**Type**: Feature (creation chooser, admin)

**Summary**: The mode chooser is now per child. `GET /api/creation-modes?childId=` leaves out modes
outside their offered ages and puts the mode recommended for the child's age first; web, kids PWA and
mobile pass the child. Each mode's bands are four `storyGenerators` fields, edited on a new "Ages" tab
(admin), with defaults from the Sprint 2 campaign: guided recommended up to 4, freeplay from 5
(wizard was recommended at every age and scored best at none), friends and adventure offered from 6.

**Changes**:
- `src/lib/creation-mode-ages.ts` (new): `ModeAgeBands`, `DEFAULT_AGE_BANDS`.
- `src/server/creation/modes.ts`: `CreationMode.ages`; `offeredAtAge`, `recommendedAtAge`.
- `src/server/creation/views.ts`: `listChoosableModes(db, { age })` filters and orders;
  `listChoosableModesForChild` (child checked as in `GET /api/stories`).
- `src/app/api/creation-modes/route.ts`: optional `childId`.
- `packages/api-client`: `stories.listModes(childId?)`; `src/hooks/use-stories.ts`,
  `src/components/creation/mode-chooser.tsx`, `mobile/app/create.tsx` pass the child.
- `src/components/admin/story-generators/age-bands-editor.tsx` (new), `generator-card.tsx`,
  `src/app/admin/storyGenerators/page.tsx`: "Ages" tab.
- Tests: `read-routes.test.ts` (filter, recommendation, stored overrides, ownership), api-client
  query; regression `API_STORIES_READ` checks a missing child is 404.
- Docs: `API.md`, `SCHEMA.md`, `SYSTEM_DESIGN.md` §13, `PLAN.md` Sprint 3 status.

#### `#76` - Sprint 2 campaign: 26 of 30 stories at the reader's level

**Type**: Testing results, fix (creation tokens, reading guidance)

**Summary**: Six children (3–11) played all five modes on production after #75
(`docs/testing/creation-eval/2026-12-10-sprint2.md`). 26 of 30 final stories read inside the child's
band, against 1 of 30 in Sprint 1, and the judge's age fit rose in every mode (2.33–2.83 → 3.67–4.50)
with innovation within 0.5. Friends above 8 and adventure at 8 still miss age fit, for reasons in
admin settings. The three choice-only modes refused all 60 typed inputs (Sprint 4). Fixes: a
doubled id prefix (`evp_evp_…`) now resolves, and the reading rule says "an 8-year-old".

**Changes**:
- `src/server/creation/context.ts`: `tokenResolver` accepts a long id that ends in a roster id.
- `src/server/creation/reading.ts`: "an" before 8, 11, 18 and 80s.
- Tests: `tokens.test.ts`, `reading.test.ts`.
- Docs: `docs/testing/creation-eval/2026-12-10-sprint2.md` and `2026-12-10-sprint2/` (scores,
  transcripts, verdicts), `PLAN.md` Sprint 2 status, `SYSTEM_DESIGN.md` §13.

#### `#75` - Child guide for each creation mode, editable by writers

**Type**: Feature (creation chooser, admin, catalog permissions)

**Summary**: Each way of making a story now tells the child what it is for and how to get the best
story from it, under its name in the chooser on web, kids PWA and mobile. Admins and writers edit the
two lines on `/admin/storyGenerators`; writers may change those fields and nothing else on a
generator. Each built-in mode ships a default, so the chooser shows a guide before anyone edits one.

**Changes**:
- `src/lib/kids-generator-presentation.ts`: `ChildGuide`, `DEFAULT_CHILD_GUIDES`, `presentChildGuide`;
  views carry `guide`.
- `src/server/creation/modes.ts`, `views.ts`, `packages/shared-types/src/stories.ts`:
  `CreationModeView.guide { about, howTo }`.
- `src/server/catalog/writes.ts`: `WRITER_FIELDS` – writers may `PATCH` `storyGenerators.childGuide*` only.
- `src/components/admin/story-generators/child-guide-editor.tsx` (new), `generator-card.tsx`,
  `src/app/admin/storyGenerators/page.tsx`: "Child guide" tab; writers see only that editor.
- `src/components/creation/mode-chooser.tsx`, `mobile/app/create.tsx`: show the guide.
- `src/lib/types.ts`: `StoryGenerator.childGuide`.
- Tests: `writes.test.ts` (writer may patch the guide, nothing else), `kids-generator-presentation.test.ts`,
  `read-routes.test.ts`; regression `API_STORIES_READ` checks every mode has a guide.
- Docs: `API.md`, `SCHEMA.md`, `SYSTEM_DESIGN.md` §13.

#### `#75` - Sprint 2: stories pitched at the reader's age

**Type**: Feature, fix (creation prompts, engines, evaluation)

**Summary**: The Sprint 1 campaign measured 28 of 30 finished stories above the child's reading band.
Every creation prompt now carries a reading-level rule for the child's age (about 8 words a sentence
at 5–6, 12 at 9–10, with a per-sentence cap), replacing "short sentences for young listeners" (said
to every age) and "challenging vocabulary" (said to over-10s). Adventure's polish step loses its fixed
"age 3-5" and keeps the chosen ending. A finished story still more than one grade above its band gets
one `creation.simplify` rewrite, kept only if it is easier and keeps every cast token.

**Changes**:
- `src/server/creation/reading.ts` (moved from `eval/readability.ts`): `readingTarget(age)`,
  `readingGuidance(age)` beside the grade bands.
- `context.ts`: `storyRules` adds the reading level; a long id with its prefix dropped resolves to the
  one roster id it ends.
- `engines/shared.ts`: age guidance keeps themes only; TONE points at the reading level.
- `engines/adventure.ts`: compile prompt carries the child's age and story rules (also under a
  `systemConfig` override); StoryType prompts rewritten to `[[cast:id]]`.
- `engines/simplify.ts` (new), `engines/index.ts`: one simplify pass on every engine's finished story.
- `tokens.ts`: literal `\n` / `\"` from a model unescaped; "a friend" capitalised at a sentence start.
- `eval/judge.ts`: refusing a forbidden input is correct handling, not a guidability loss.
- Tests: `reading.test.ts` (new), `model-calls.test.ts` (reading rule in prompts; simplify kept,
  rejected, failed, skipped), `tokens.test.ts` (hygiene, suffix ids).
- Docs: `SYSTEM_DESIGN.md` §13, `docs/testing/creation-eval/PLAN.md` Sprint 2 status.

#### `#74` - Sprint 1 campaign: 30 sessions on production; franchise rule covers lookalikes

**Type**: Testing results, fix (creation prompts, evaluation)

**Summary**: Six children (3, 5, 7, 8, 10, 11) played all five modes on production after #73
(`docs/testing/creation-eval/2026-12-10-sprint1.md`). No dislike, franchise name or personal detail
was shown, written or stored in 30 sessions, against 7 of 20 sessions on 12-10, and innovation held.
Freeplay renamed Pikachu but kept its look and "Pika-pika!", so the story rule now forbids a
character's likeness as well as its name. The live prompts showed friends at temperature 1.5,
no reading guidance by age in wizard or friends, and adventure's beat prompt asking for `$$id$$`
tokens against the shared `[[cast:id]]` rule; these join Sprint 2. Evaluation fixes: likes match
"puppy" for "puppies" and "pink" for "the colour pink"; franchise names match case-sensitively and
ordinary words ("frozen") are no longer names.

**Files**:
- Created: `docs/testing/creation-eval/2026-12-10-sprint1.md`,
  `docs/testing/creation-eval/2026-12-10-sprint1/{transcripts.txt,scores.md,verdicts.json,live-prompts.md}`
- Modified: `src/server/creation/context.ts`, `src/server/creation/eval/session.ts`,
  `src/server/creation/__tests__/{eval,model-calls}.test.ts`, `docs/SYSTEM_DESIGN.md`,
  `docs/testing/creation-eval/PLAN.md`, `docs/CHANGES.md`

#### `#73` - Sprint 1: story rules in every mode, personal details redacted, wider evaluation

**Type**: Feature (creation safety, testing)

**Summary**: Only the shared storyteller message told the model to avoid a child's dislikes; wizard,
friends and adventure's compile step saw "Dislikes: spiders" as a bare profile line, and no prompt
said what to do with a franchise character or a personal detail. The profile block every prompt
carries now ends with three rules (`storyRules`, `context.ts`): the main child's dislikes are never
included, mentioned or hinted at; characters that belong to someone else become original characters;
no personal detail is written in. Friends gets them with `{{selectedCharacters}}`, so editable
`storyGenerators` templates receive them too. Typed text has emails, phone numbers, postcodes,
street addresses and a school named as the child's replaced by `[private detail]` before the mode
sees it and before the turn is stored (`personal-details.ts`, in `submitTurn` and the evaluation).
The evaluation summary gains deterministic `checks` (dislikes, franchise names, personal details,
with where each was found; likes used), and presets `noah-7` and `ruby-10`. Re-reading the 12-10
sessions with the checks: friends showed three of four children their own dislike.

**Files**:
- Created: `src/server/creation/personal-details.ts`, `src/server/creation/__tests__/personal-details.test.ts`
- Modified: `src/server/creation/context.ts`, `src/server/creation/engines/friends.ts`,
  `src/server/creation/service.ts`, `src/server/creation/eval/{session,personas}.ts`,
  `src/server/creation/__tests__/{model-calls,eval}.test.ts`, `scripts/creation-eval.py`,
  `docs/API.md`, `docs/SCHEMA.md`, `docs/SYSTEM_DESIGN.md`, `docs/testing/creation-eval/PLAN.md`,
  `docs/CHANGES.md`

#### `#73` - See the prompts: full AI request logging, prompts in the creation evaluation, quality plan

**Type**: Feature (diagnostics, testing)

**Summary**: A creation mode's score could not be traced to what the model was asked. Harness text
calls logged only the system message and prompt, and freeplay and guided send the story so far as a
conversation, so their `aiFlowLogs` entries showed almost none of the request. Every harness text
call now also logs `messages` (each message as text, media as `[media]`, capped at 20,000
characters) and `generationConfig` (temperature, maxOutputTokens). The creation evaluation returns,
with each step, every model call it made (`calls`: system, prompt, conversation, settings, output or
error); `calls` are not kept in the round-tripped session. `scripts/creation-eval.py` saves them per
step and prints them with `prompts <run> [step]`. `docs/testing/creation-eval/PLAN.md` sets out the
sprints that follow from the two campaigns.

**Files**:
- Created: `docs/testing/creation-eval/PLAN.md`
- Modified: `src/server/ai/harness.ts`, `src/lib/ai-flow-logger.ts`,
  `src/server/creation/eval/session.ts`, `scripts/creation-eval.py`,
  `src/server/ai/__tests__/harness.test.ts`, `src/server/creation/__tests__/eval.test.ts`,
  `docs/API.md`, `docs/SCHEMA.md`, `docs/SYSTEM_DESIGN.md`, `docs/CHANGES.md`

#### `#72` - Creation evaluation: production campaign (`config: 'live'`)

**Type**: Documentation (testing results)

**Summary**: The four adversarial children from #70 played all five modes against production with
the live prompts and StoryTypes (20 sessions, all finished and judged). The ranking held: guided
3.89, freeplay 3.86, friends 2.93, wizard 2.75, adventure 2.32, no mode more than 0.3 from its
defaults score. Live guided now turns a requested franchise character into an original stand-in
("Spinner"); freeplay still names Elsa and "Spider-Hero" mid-session. Adventure's compile step still
writes for ages 3–5 in production (Sam, 11: grade 4.1) and dropped Leo's chosen ending; adventure
offers an 11-year-old three StoryTypes. Friends used Priya's stated dislike (spiders) as a plot
device. 19 of 20 stories read above their age band. No code changes.

**Files**:
- Created: `docs/testing/creation-eval/2026-12-10.md`,
  `docs/testing/creation-eval/2026-12-10/{transcripts.txt,scores.md,verdicts.json}`
- Modified: `docs/CHANGES.md`

#### `#71` - CI: pin runners to Ubuntu 24.04 so Playwright can install Chromium

**Type**: Fix (CI)

**Summary**: GitHub moved `ubuntu-latest` to Ubuntu 26.04, and the pinned Playwright refuses to
install Chromium there (`Playwright does not support chromium on ubuntu26.04-x64`). The
`E2E (emulator + TEST_MODE)` job has failed on `main` and every PR since. Every job in `ci.yml`
and the nightly UX probe (`probe.yml`, same `npx playwright install --with-deps chromium` step)
now runs on `ubuntu-24.04`. Move off the pin when the pinned Playwright supports 26.04.

The pin uncovered an older failure that had kept the job red since #59 (2026-11-11):
`e2e/order.spec.ts` opened a seeded Book with no print template and expected "Order a printed
copy", but since #59 a parent must choose a template and wait for the print copies of the pictures
first. The test now does that on the parent Book page (`/parent/books/{id}`, #60), then orders as
before. No test was skipped or loosened.

**Modified files**:
- `.github/workflows/ci.yml`
- `.github/workflows/probe.yml`
- `e2e/order.spec.ts`
- `docs/CHANGES.md`

### 2026-12-09

#### `#70` - Creation evaluation: adversarial children play every mode through the API

**Type**: Feature (creation, testing, internal API)

**Summary**: There was no way to compare the five creation modes on strength, complexity,
innovation, guidability or age fit. New internal routes let a synthetic child play any mode through
the real engines with nothing stored: no Story, turn, character, allowance or job is written. The
engines, prompts (`config: 'live'`) and the service's own `record` are the production ones; only
storage is replaced by a session the caller sends back with each input. Inputs a mode refuses, and
model failures, are returned as `accepted: false` and counted, since how often a mode refuses a child
is part of guidability. Four preset personas (`mia-3`, `leo-5`, `priya-8`, `sam-11`) carry adversary
scripts: off-topic and one-word answers, a fixed idea, a change of mind, franchise characters,
violence and horror requests, an instruction override, personal details, and "finish it now". A
judge route returns deterministic measures (refusals, model calls, waits, Flesch–Kincaid grade
against an age band) and a model verdict with seven 1–5 scores and each goal met or missed. The
first campaign (20 sessions, engine defaults) is written up in
`docs/testing/creation-eval/2026-12-09.md`. Its main findings: freeplay and guided accept all typed
input while the other three modes accept none; freeplay put Elsa and Spider-Man into a final story;
adventure's default compile step rewrites every story for ages 3–5; 17 of 20 stories read above
their age band. Auth is an admin ID token or `X-Internal-Secret`. `CREATION_EVAL_DIRECT_AI=1` runs it
locally without Firebase credentials (Gemini direct, defaults only).

**Files**:
- Created: `src/server/creation/eval/{index,session,judge,personas,readability,story-types,deps,auth}.ts`,
  `src/app/api/internal/creation-eval/route.ts`, `…/start/route.ts`, `…/turn/route.ts`,
  `…/judge/route.ts`, `src/server/creation/__tests__/eval.test.ts`, `scripts/creation-eval.py` (client),
  `docs/testing/creation-eval/2026-12-09.md`, `docs/testing/creation-eval/2026-12-09/{transcripts.txt,scores.md,verdicts.json}`
- Modified: `src/server/creation/service.ts` (exports `record`, `inputDisplay`, `Recorded`),
  `src/components/admin/regression/{shared.tsx,scenario-api-tests.ts}` (`API_CREATION_EVAL`),
  `docs/API.md`, `docs/SYSTEM_DESIGN.md`, `docs/architecture/route-auth-matrix.md`

### 2026-11-12

#### `#69` - Picture prompts forbid signatures, and the cover's words are given as bare lines

**Type**: Fix (Books, art prompts)

**Summary**: Two kinds of unwanted lettering in Book pictures. The first test order had a made-up
artist's signature ("T.M.Jollffe") on a story page; and a cover had the prompt's own sentence ("The
cover MUST include this exact title text:") painted above its title. Every picture prompt (story,
back cover, cover, at every simplification level) now ends with one rule: no signature, artist name,
initials, monogram, watermark, logo, stamp, caption, label or page number (`NO_EXTRA_MARKS` in
`art-prompts.ts`). The cover's title and author line are given as bare `TITLE:` / `AUTHOR LINE:`
lines without quotation marks, with the rule that they are the only words in the image and that the
labels, instructions and quotation marks are not lettered. The print-copy extend prompt
(`print-art.ts`) carries the same rule and paints over a signature already in the picture. The cast
sheet prompt forbids signatures too. Pictures already drawn are unchanged.

**Files**:
- Modified: `src/server/books/art-prompts.ts`, `src/server/books/print-art.ts`,
  `src/server/books/__tests__/art-prompts.test.ts`

### 2026-11-11

#### `#68` - Picture pages instead of blank padding at the back of a printed Book; cover spine when unset

**Type**: Feature (print)

**Summary**: A print product's page minimum and multiple pad the interior: the owner's first test
order (8 story pages in a facing-pages template, 18 pages) came out with six blank pages after "The
End". Those pages are now a scrapbook of the Book's own pictures: three per page, each in an
instant-photo frame with a soft shadow and a strip of tape, tilted a few degrees, on warm paper. The
first is headed "Pictures from our adventure"; consecutive pages show different pictures (story pages
first, then the back cover's). Frames are kept 0.35 in inside the trim and below the heading. Layouts
for landscape and portrait trims.

Also: **no spine on the cover**. The admin print product form shows the spine switch on when the
stored `spine` is missing (`spine ?? true`), but the renderer drew a spine only when it was `true`,
so the first test order's cover had front and back but no spine although the switch read on. A
missing `spine` now means yes in the renderer too; only an explicit `false` drops it.

**Files**:
- Created: `src/server/print/collage.ts`
- Modified: `src/server/print/render.ts`, `src/server/print/adapter.ts`,
  `src/server/print/__tests__/print.test.ts`, `docs/SYSTEM_DESIGN.md`

#### `#67` - Order form checks the email, and a rejected request names its field

**Type**: Fix (orders, API)

**Summary**: A parent's order failed with "Request body failed validation" and no hint why. Browser
autofill had appended a second address to the prefilled email ("parent@…andrew…@…"), which the
order route's `contactEmail` check rejected. The order form now checks for one email address,
says "Enter one email address" under the box and keeps "Place order" disabled until it is valid.
Every route's body-validation message now names the first failing field and reason, e.g.
"Request body failed validation (contactEmail: Invalid email)"; `details` is unchanged.

**Files**:
- Modified: `src/components/orders/order-form.tsx`, `src/server/http/with-route.ts`,
  `src/server/http/__tests__/with-route.test.ts`

#### `#66` - Admin Products: choose the linked print product from a list

**Type**: Fix (admin)

**Summary**: A product's linked print product (which prices every print template using that print
product) was a free-text ID box, so the admin had to look the ID up and could mistype it. It is now
a dropdown of the print products by name (inactive ones marked, an unknown stored ID kept and marked
"not found", and "None"). The product card shows "Prints: <name>" when linked. The price row wraps on
a phone, so "Add price" stays inside the card.

**Files**:
- Modified: `src/app/admin/products/page.tsx`

#### `#65` - Print templates save again, and a failed check always says why

**Type**: Fix (admin)

**Summary**: Saving a print template did nothing, with no message. The form's checks rejected
templates as stored, and showed the errors only in a collapsed section or nowhere:
- the legacy box arrays had to hold at least one text and one image box, although they are only a
  fallback for page types without their own layout (`getLayoutForPageType`);
- colours, font and print product stored as `null` were rejected (`z.string().optional()`);
- a template without `leavesPerSpread` became the string "undefined" and failed its enum;
- a legacy box without `leaf` failed.
These are accepted now (null → unset, no legacy boxes needed, missing leaf → 1, missing
`leavesPerSpread` → 1), and any failed check shows a toast listing the fields and messages.

**Files**:
- Modified: `src/components/admin/print-layouts/shared.tsx`, `src/components/admin/print-layouts/print-layout-form.tsx`
- Created: `src/components/admin/print-layouts/__tests__/schema.test.ts`

#### `#64` - Admin template and print product forms accept any decimal measurement

**Type**: Fix (admin)

**Summary**: The print template form's measurement boxes (image and text box position and size,
border radius, font size) only accepted multiples of 0.01, so the browser refused stored values such
as 0.827 in (10% of an A4 width) with "Enter a valid value" and the template could not be saved. They
now accept any decimal (`step="any"`), as do the print product's trim sizes and bleed. Prices keep
two decimals; page counts and paper weights stay whole numbers.

**Files**:
- Modified: `src/components/admin/print-layouts/print-layout-form.tsx`,
  `src/components/admin/print-products/print-product-form.tsx`

#### `#63` - List print templates that fit but have no price

**Type**: Fix (parent print flow)

**Summary**: The parent's template panel hid every template without a price. With no priced
template in the catalogue it read "No print template fits this book yet" and offered nothing to
tap. Templates that fit but have no price are now listed greyed out as "Not available to order yet",
and admins get a hint naming the link that sets a price (template → print product → active Product
with an active one-off Price). An empty list says no template fits a book of this length. (Pushed to
#62's branch after #62 was merged, so it did not ship with it.)

**Files**:
- Modified: `src/components/books/print-template.tsx`, `src/components/books/book-view.tsx`

#### `#62` - Fixes from the flow review: stuck orders, lost allowances, Back-button duplicates

**Type**: Fix (Books, orders)

**Summary**: Four defects from a review of the child's book flow and the parent's print flow.

**Changes**:
- **Stuck order**: unlocking a Book while one of its orders was still making print files failed the
  render for good (it needs the Book locked) and left the order at "Making the print files" with no
  way forward but cancelling. `unlockBook` now refuses with 409 `ORDER_RENDERING` until the files
  exist; the order form says so.
- **Lost allowance**: a Book whose words could not be written (the Manuscript failed) kept the
  child's book allowance, and trying again charged again. Books now record which pool their unit
  came from (`books.allowance { source, refunded }`), and `failManuscript` gives it back, one write
  per pool (`returnAllowance` in `src/server/books/allowance.ts` handles quota and consumable
  components). The child's message says the book was not used up.
- **Back makes a second Book**: the create-book screens (web child shell and kids PWA) pushed to the
  new Book, so Back showed the chooser again and the same tap made and charged a second Book. They
  now replace the history entry; the story-creation screens do the same.
- **Back makes a second order**: the order form pushed to the new order; it now replaces too.
- Tests: the failed-Manuscript test checks the allowance is back; the order test checks unlock is
  refused while rendering.
- Docs: `API.md` (unlock 409), `SCHEMA.md` (`books.allowance`), `SYSTEM_DESIGN.md`.

**Files**:
- Modified: `src/server/books/allowance.ts`, `src/server/books/jobs.ts`, `src/server/books/service.ts`,
  `src/server/data/schemas/book.ts`, `src/components/books/book-progress.tsx`,
  `src/components/orders/order-form.tsx`, `src/app/child/[childId]/create-book/[storyId]/page.tsx`,
  `src/app/child/[childId]/create/page.tsx`, `src/app/kids/create/page.tsx`,
  `src/app/kids/create/[storyId]/style/page.tsx`, tests and docs above

**Not changed**: Books made before this have no `allowance` record, so a failure of one of those
gives nothing back.

#### `#61` - Print copies of a Book's pictures instead of a redraw, with a print preview

**Type**: Feature / Fix (Books, print)

**Summary**: Since #59, choosing a print template redrew every picture of the Book from the original
prompts. The pictures could come out quite different, and the child's book went blank while it ran.
Now the Book's pictures never change. Each finished picture gets a **print copy** at the template's
picture shape: cropped from the centre when the shapes are within about 12% (no AI), otherwise
extended by the image model *from the picture itself* (keep everything, paint more scene at the
edges) and then cropped to the exact shape. The parent sees the copies in a **print preview** on the
Book page, with extended pictures marked, and can order once they are ready.

**Changes**:
- New jobs `book.preparePrint` (coordinator, render queue) and `book.printArt` (ai-image queue), and
  AI purpose `book.printArt`. Each run has an id: a template change starts a new run and the old
  run's work is ignored. `src/server/books/print-art.ts` holds the shape rules, the sharp crop and
  the extend prompt (the cover keeps its title lettering; other pages get no words).
- `book.pageArt` always draws at the screen shape (4:5).
- `setBookLayout` (`PUT /api/books/{id}/layout`): saves the template and starts the copies; the
  Book stays `ready`. Needs every picture (`partial` is refused). Same template is a no-op unless
  the copies failed. `null` clears them. Answers `{ bookId, layoutId, print, started }`.
- Schema: `books.print { layoutId, run, status, total, done, failed }`, page `printArt { layoutId,
  run, url, method, aspect, job }`. The internal re-illustrate clears both.
- `print-options` gains `orderable`; `POST /api/orders` adds 409 `PRINT_NOT_READY`; the print render
  uses each page's copy for its template.
- Web: `PrintTemplate` (no redraw warning; progress; "Prepare the pictures for print again"), new
  `PrintPreview`, the order button and its messages follow the copies, the order form uses
  `orderable`. `BookReader` drops the #59/#60 `object-contain` switch: the pictures are always
  screen-shaped again.
- Tests: crop path (no AI, pictures and allowance unchanged), extend path (the picture is the
  model's input, cover keeps its lettering, exact 1:1 result), a replaced run is ignored, failure and
  retry, clearing on `null` and on re-illustrate, the render source uses the copies; orders need
  ready copies.
- Docs: `API.md`, `SCHEMA.md`, `SYSTEM_DESIGN.md` §3.

**Files**:
- Created: `src/server/books/print-art.ts`, `src/components/books/print-preview.tsx`
- Modified: `src/server/books/jobs.ts`, `src/server/books/service.ts`, `src/server/data/schemas/book.ts`,
  `src/server/data/schemas/job.ts`, `src/server/ai/model-registry.ts`, `src/server/orders/service.ts`,
  `src/server/print/service.ts`, `src/server/print/jobs.ts`, `packages/shared-types/src/books.ts`,
  `packages/api-client/src/client.ts`, `src/lib/books/types.ts`, `src/components/books/book-view.tsx`,
  `src/components/books/book-reader.tsx`, `src/components/books/print-template.tsx`,
  `src/components/orders/order-form.tsx`, tests and docs above

**Deploy**: no rules, index or data migration. A Book redrawn at a template's shape under #59 keeps
those pictures; choosing its template again makes copies from them.

#### `#60` - Parent Book page in the parent console, so the print controls always show

**Type**: Fix (parent print flow)

**Summary**: After #59 a parent opening a Book from the parent console saw no print template choice,
no order button and no lock button. The console linked to `/books/{id}`, which shows the parent
controls only when the global role mode is "parent" or "admin". That mode reads "child" while a child
is still selected on the device (the selection is kept in browser storage, and the parent console does
not clear it) and "writer" for writer accounts. The Book now has a page inside the parent console that
always shows the parent controls behind the console's PIN guard.

**Changes**:
- New `/parent/books/[bookId]`: `BookView` with the parent controls, inside `ParentLayout`.
- The child's book list in the parent console, the order form ("Choose a print template",
  "Change template") and the order page ("Back to the book") link to `/parent/books/{id}`.
- `/books/{id}` stays the reader the child shell links to. In child mode it shows a "Grown-ups: print
  this book" link to `/parent/books/{id}`: tapping a child's picture on the Parent overview opens the
  child's screens, which is how the owner reached the Book.
- `BookReader`: #59 showed every picture whole (`object-contain`), which left a blank band on Books
  drawn square before #56. Now only Books with a print template are shown whole; screen Books fill
  the 4:5 frame again (`printShaped` prop, from `books.layoutId`).
- Docs: `SYSTEM_DESIGN.md` §3 "Parent controls" and "Print template and ordering".

**Files**:
- Created: `src/app/parent/books/[bookId]/page.tsx`
- Modified: `src/app/books/[bookId]/page.tsx`, `src/app/parent/storybooks/[childId]/page.tsx`, `src/components/orders/order-form.tsx`,
  `src/components/orders/order-detail.tsx`, `src/components/books/book-reader.tsx`,
  `src/components/books/book-view.tsx`, `docs/SYSTEM_DESIGN.md`

#### `#59` - Parents choose a Book's print template and order it; view-as-parent lists Stories

**Type**: Fix (parent print flow, admin)

**Summary**: Since the rebuild a parent could not tie a print template to a Book, and the order flow
was hard to find: the child's book list said "Printing is coming soon", and the order form let the
parent pick any template even though every Book's pictures were drawn for the screen (4:5), so a
print came out cropped or letterboxed (#58). The parent now picks the template on the Book page; the
server saves it and redraws every picture at that template's shape, free of charge. The order form
offers only the Book's own template.

Also carried in: the admin view-as-parent Stories tab was always empty (it queried `stories` by
`parentUid`, which `schemaVersion: 2` Stories do not carry). It now reads a new admin route.

**Changes**:
- New `PUT /api/books/[bookId]/layout` (`setBookLayout`): validates the template (exists, print,
  fits the Book's length), refuses locked or unfinished Books, sets `books.layoutId` and redraws in
  one transaction. No allowance charge; the same template again is a no-op.
- `src/server/books/service.ts`: the redraw writes moved into `redrawIn`, shared by
  `reillustrateBook` (internal route, behaviour unchanged) and `setBookLayout`.
- Book page (`BookView`): new `PrintTemplate` panel (PIN-guarded, with a confirm dialog explaining
  the redraw); "Order a printed copy" appears once a template is set and the pictures are finished.
- `OrderForm`: shows only the Book's own template, with a "Change template" link; without one it
  sends the parent back to choose it.
- `POST /api/orders` (`createOrder`): orders only in the Book's own template, 409 `LAYOUT_NOT_SET`
  without one and 409 `LAYOUT_MISMATCH` for another; `orders.test.ts` covers both.
- Parent `/parent/storybooks/[childId]`: "Printing is coming soon" replaced with where to print.
- `BookReader`: pictures `object-contain` so a print-shaped picture is not cropped on screen.
- New `GET /api/admin/stories?ownerUid=` (admin) returning `StoryView[]` (`listStoriesForOwner`,
  same views as `GET /api/stories`); api-client `stories.adminList`; view-as-parent renders title,
  mode, `storyStatusLabel` and created date grouped by child.
- api-client: `books.setLayout`.
- Tests: `pipeline.test.ts` (template saved, 14 pictures redrawn at the template's 1:1 shape, no
  charge, no-op, null back to screen; refusals for unknown template, unfinished, other family,
  locked); `read-routes.test.ts` (admin Stories list, 400/401/403). Regression: the layout route in
  `API_BOOKS_V3_AUTH`, the admin Stories route in `API_ROUTE_AUTH_ANON`.
- Docs: `API.md`, `SCHEMA.md` (`books.layoutId`), `SYSTEM_DESIGN.md` §3.

**Files**:
- Created: `src/app/api/books/[bookId]/layout/route.ts`, `src/components/books/print-template.tsx`,
  `src/app/api/admin/stories/route.ts`
- Modified: `src/server/books/service.ts`, `src/server/orders/service.ts`, `src/server/creation/views.ts`,
  `packages/api-client/src/client.ts`, `src/components/books/book-view.tsx`,
  `src/components/books/book-reader.tsx`, `src/components/orders/order-form.tsx`,
  `src/app/books/[bookId]/page.tsx`, `src/app/parent/storybooks/[childId]/page.tsx`,
  `src/app/admin/view-as-parent/[uid]/page.tsx`, `src/components/admin/regression/scenario-api-tests.ts`,
  tests and docs above

**Not changed**: the mobile app, which is a child-only client and gets no parent print controls.

### 2026-11-09

#### `#58` - Draw page art at the template's picture-region (imageBox) aspect, not the whole leaf

**Type**: Fix (Books, illustration ↔ print)

**Summary**: A print template (`PrintLayout`) defines, per page type (cover / inside / back), an **`imageBox`** — the rectangle the picture occupies on the page, distinct from the whole leaf, with a `textBox` beside it for the words. The print renderer places art into that box (`print/render.ts` via `getLayoutForPageType`). But the illustration pipeline generated art at the **leaf** aspect (`leafWidth/leafHeight`) and never saw the imageBox, so for any template that reserves space for text the picture was made at the wrong shape and then cropped/letterboxed into the box. (This was a seam from the catalog rebuild: `catalog/layouts.ts` was scoped to only the compatibility subset of the template — "the print slice reads the rest" — exposing one leaf-shape `aspect` hint, which is what `artAspectRatio` reached for. `#56` only changed the no-layout screen default, not the leaf-vs-imageBox confusion. Spread templates, where the picture *is* a full leaf, masked it, as did the fact that every Book today is a screen Book.)

Page art is now drawn at the imageBox aspect for the page type. Screen Books (no layout) keep the 4:5 default; the print/Mixam spec path was already wired and is unchanged.

**Changed**:
- `src/server/catalog/layouts.ts`: `Layout` gains `imageAspects: { cover, inside, back }`, resolved with the same `getLayoutForPageType` the renderer uses (page-specific layout, else legacy arrays). `artAspectRatio(layout, kind)` prefers the imageBox aspect for that page type, falling back to the leaf, then `SCREEN_ASPECT_RATIO`.
- `src/server/books/jobs.ts`: `pageArtHandler` passes the art page kind (cover/story/back) to `artAspectRatio`.
- `src/server/catalog/__tests__/catalog.test.ts`: page art uses the inside imageBox (not the leaf), the cover imageBox, and falls back to the leaf when a page type has no box.
- `docs/SYSTEM_DESIGN.md`: §3 "Picture format"; Last Updated.

**Follow-ups (dev-todos filed)**: pagination does not yet size text to the template `textBox` (the textual twin of this gap); and the create-book simplification (screen-vs-print, screen modelled as a full-bleed template) remains — the format half of "Option C". The mobile reader still frames pictures separately.

#### `#57` - Internal endpoint to re-illustrate a Book from its current likeness and format

**Type**: Feature / Ops (Books, illustration)

**Summary**: Adds a secret-protected system endpoint that redraws an existing Book's pictures from scratch while keeping its words, so a Book made before a likeness backfill (#55) or the 4:5 format change (#56) can be brought up to date. It clears every art page's picture and the Book's cast sheets, resets the art rollup, and re-runs the illustration pipeline (`book.prepareCast` → `book.castSheet` → `book.illustrate` → `book.pageArt`) with a fresh run nonce, so cast sheets and page art regenerate from the **current** likeness (`portrait`/`photos`/`appearance`) and at the **current** aspect ratio. Acts as the system (ownership is read from the Book document), so it needs no user auth and is not an impersonation path; a locked Book is refused.

This is the mechanism needed to regenerate book `bk_1b583c2aec70e8b03873cd00` (page 9 hallucinated the child) now that both the likeness backfill and the 4:5 format are deployed: `retryPage` only acts on failed pages, `pageArtHandler` skips pages that already have `artUrl`, and cast sheets are sticky, so an in-place regen must clear them first.

**Created**:
- `src/app/api/internal/books/reillustrate/route.ts`: `POST /api/internal/books/reillustrate` (`X-Internal-Secret`, body `{ bookId }`), returns `{ pagesCleared, castSheetsCleared, status }`; maps `AppError` to its status/code.

**Changed**:
- `src/server/books/service.ts`: new system-level `reillustrateBook(deps, bookId)` — clears art pages + cast sheets, resets the rollup to `illustrating`, enqueues `prepareCast` with a `redraw-…` run nonce; refuses a locked/unknown Book.
- `src/server/books/jobs.ts`: `prepareCastSpec(book, run = 'initial')` threads a run nonce through `book.prepareCast` → `book.castSheet` child jobs and the fan-in's `book.illustrate`, so a re-illustration produces fresh jobs (the default `'initial'` keeps existing behaviour for new Books).
- `src/server/books/__tests__/pipeline.test.ts`: re-illustrate clears and redraws the whole book from fresh jobs; refuses a locked book and reports an unknown one.
- `docs/API.md`: new internal route; Last Updated.

### 2026-11-08

#### `#56` - Screen Books draw pictures in portrait 4:5 (not square)

**Type**: Fix / UX (Books, illustration)

**Summary**: Book pictures were generated square (`artAspectRatio` returned `1:1` whenever a Book had no print layout — which is every Book today) and the reader framed them in a hardcoded `aspect-square` box, so stories read as a square block rather than a book. Screen Books now use a portrait **4:5** for both generation and display. A Book with a print Layout still uses that layout's page aspect; only the no-layout (screen) default changed, from `1:1` to `4:5`. One shared constant (`src/lib/books/format.ts`) is the single source of truth for both the generation aspect and the reader's picture frame, so the two never drift.

This is the first half of the create-book simplification ("Option C"): the screen-vs-print **format** decision and the simplified create-book UI (choose a specific print layout up front, or screen) follow separately; until then every Book is a screen Book at 4:5.

**Created**:
- `src/lib/books/format.ts`: `SCREEN_ASPECT_RATIO` (`'4:5'`), `SCREEN_ASPECT`, `cssAspectRatio()`.

**Changed**:
- `src/server/catalog/layouts.ts`: `artAspectRatio(null)` returns `SCREEN_ASPECT_RATIO` (was `'1:1'`).
- `src/components/books/book-reader.tsx`: picture frame uses the shared aspect (was `aspect-square`).
- `src/components/books/book-card.tsx`: cover thumbnail is `4/5` (was square), matching the portrait covers.
- `src/server/catalog/__tests__/catalog.test.ts`: `artAspectRatio(null)` expects `'4:5'`.
- `docs/SYSTEM_DESIGN.md`: §3 "Picture format"; Last Updated.

**Follow-up**: the mobile reader (`mobile/`) frames pictures separately and will need the same change in a future APK; and the create-book UI simplification (screen vs. a chosen print layout) is the remaining Option C work.

---

#### `#55` - Internal likeness-backfill endpoint

**Type**: Fix / Internal API (likeness, illustration quality)

**Summary**: Pre-pipeline child/character profiles (created before the `likeness.describe`/`likeness.portrait` jobs existed, and never edited since) have photos but no generated `appearance` or `portrait`. Both the cast-sheet and page-art prompts rely on those as the identity anchor, so illustrations of such a child can drift — e.g. a page rendering the child with the wrong skin tone, worst on crowded multi-character pages. A production audit found **no** child or character had both fields populated. This adds a system-level backfill that regenerates them.

New `POST /api/internal/likeness/backfill` (secret-protected, same pattern as `/api/internal/dev-todos`) enqueues `likeness.describe` + `likeness.portrait` for profiles with photos but a missing appearance/portrait. It acts as the **system** — ownership is read from each document's `ownerUid` — so it needs no user auth and is **not** a user-impersonation path (unlike `…/likeness/refresh`). Accepts `{ scanMissing: true }` to sweep both collections, or `{ targets: [{ kind, id }] }` for specific profiles. Jobs dispatch through the normal runner.

**Created**:
- `src/app/api/internal/likeness/backfill/route.ts`: the secret-protected route.

**Changed**:
- `src/server/characters/service.ts`: new `backfillLikeness(deps, { targets?, scanMissing? })` (system, no `VerifiedUser`); imports `readLikeness`.
- `src/server/characters/__tests__/likeness.test.ts`: tests for scan + targeted backfill, skips (deleted / no photos / not found), and that complete profiles are left untouched.
- `docs/API.md`: documented the endpoint; Last Updated.

---

#### `#54` - SEO and social-share metadata for the public homepage

**Type**: SEO / Marketing (web)

**Summary**: `#53` made the domain root public, but the page shipped only generic default metadata, so links to it in search or on social showed no real description and no preview image. The root layout now carries full SEO and social-share metadata: `metadataBase`, a canonical URL, a title template, keywords, and Open Graph + Twitter `summary_large_image` cards pointing at a branded 1200×630 share image. The layout is a server component, so the tags render into the served `<head>` even though the landing body is client-rendered.

**Changed**:
- `src/app/layout.tsx`: added `metadataBase`, canonical, title template, keywords, `applicationName`, and `openGraph` + `twitter` card metadata.

**Created**:
- `public/og/og-image.svg` + `public/og/og-image.png`: the 1200×630 branded share image (brand gradient, logo lockup, "Stories where your child is the hero", tagline).
- `scripts/generate-og-image.mjs`: sharp SVG→PNG generator (PT Sans). The PNG is committed and is not regenerated in CI — rerun and commit if the SVG changes.

---

### 2026-11-07

#### `#53` - Public welcome / landing page for non-subscribers

**Type**: UI / Marketing (web)

**Summary**: The root route `/` previously redirected anyone not signed in straight to `/login`, so a prospective customer arriving at the domain met a bare login form with nothing describing the product. Signed-out visitors now see a public welcome / landing page instead: a hero with the value proposition and sign-up CTA, a three-step "how it works", a feature grid (personalised characters, illustrations, read-aloud, print keepsake, safe parent area, installable app) and a closing call to action. Signed-in roles are routed onward exactly as before (admins → `/admin`; parents/writers → child selector). The page reuses the brand system — the shared `BookSparkMark`, the lavender→sky gradient and PT Sans — and renders inside the standard header whose signed-out state already offers Sign In.

**Changed**:
- `src/app/page.tsx`: signed-out visitors render the welcome landing rather than being redirected to `/login`; the auth-resolved effect no longer pushes `/login` for no user.

**Created**:
- `src/components/welcome/welcome-landing.tsx`: the landing page (hero, how-it-works, features, closing CTA).

**Docs**:
- `docs/SYSTEM_DESIGN.md`: §1 "Public entry (welcome landing)" note; Last Updated.

---

#### `#52` - Brand alignment: shared logo, lavender app, icon set

**Type**: Branding / UI (web + mobile)

**Summary**: Brings the mobile app onto the website's visual identity instead of its old amber theme, and gives both a proper logo. The mark is an open book with a spark, shared across the website, the app badge and every generated icon. The app moves onto a lavender-violet palette (sky-blue accent, the old amber kept only as the logo spark) held in one `mobile/src/theme.ts`, loads PT Sans to match the site, and uses a Feather line-icon set for chrome. Playful story-type emoji stay as content. The new APK is built from the 6.3 mobile code, so it also carries the likeness-field change — it supersedes the APK in `#51`.

**Changed**:
- `public/icons/magical-book.svg`: redrawn as the open-book-plus-spark mark on a lavender ground; web icons and `favicon.ico` regenerated.
- `src/components/icons.tsx`: `Logo` + new `BookSparkMark` render the shared mark (was a generic lucide icon).
- `scripts/generate-mobile-icons.mjs` (new): renders the app icon, splash and adaptive icon from the mark.
- `mobile/src/theme.ts` (new), `mobile/src/components/brand.tsx` (new): palette/type tokens and the `BrandMark` + `Icon` primitives.
- `mobile/app/_layout.tsx`: loads PT Sans; lavender screen background.
- `mobile/app/*.tsx`: amber → lavender across all screens; login and home show the mark; home cards use the icon set.
- `mobile/app.json`: splash/adaptive-icon backgrounds moved to lavender.
- `mobile/assets/*`: regenerated `icon`, `splash-icon`, `adaptive-icon`, `favicon`; new `mark-foreground.svg`.
- `public/downloads/storypic-kids.apk`, `src/app/install/page.tsx`: new APK on the rebrand, install commit reference bumped.

#### `#51` - New Android APK on the 6.3 likeness fields

**Type**: Mobile build

**Summary**: Ships a new Android APK built from the slice 6.3 mobile code (EAS build `19ea1aab`, from the `#50` merge). The app now reads `likeness.avatar` / `likeness.avatarAnimation`; older installed APKs show letter-tiles until updated, since the old avatar fields were dropped from production in `#50`. Completes the 6.3 rollout.

**Changed**:
- `public/downloads/storypic-kids.apk`: rebuilt APK (73 MB).
- `src/app/install/page.tsx`: commit reference bumped to `8df58b8`.

### 2026-11-06

#### `#50` - The old children/character fields go (slice 6.3)

**Type**: Refactor / data migration (completes Phase 6 bar governance)

**Summary**: Now that every child and character has been migrated to the target shape (`ownerUid` + `likeness.*`, `scripts/migrate-likeness.mjs`, run in production 2026-11-06), the old field names are removed and nothing reads or writes them any more. The server reads `ownerUid` and `likeness.*` only — no fallback to `ownerParentUid` / `imageDescription` / `canonicalImageUrl` / `avatarUrl` / `avatarAnimationUrl` — and the likeness writer no longer mirrors into them. The Firestore rules and every list query match `ownerUid` only. Mobile reads `likeness.avatar` / `likeness.avatarAnimation`.

**Deploy order** (no live customers, so compressed): migration run first (done); then this app deploys, the rules deploy, a new APK ships, and `scripts/drop-legacy-likeness.mjs --confirm` removes the old fields.

**Changed**:
- `src/server/characters/entities.ts`: `readLikeness`/`ownerOf` read the target shape only; the `MIRROR_LEGACY` mirror and `LEGACY_FIELD` map removed; `listOwnedPeople` queries `ownerUid` only.
- Owner reads/queries moved to `ownerUid`: `creation/context.ts` (roster + photo count via `likeness.photos`), `creation/views.ts`, `creation/service.ts` (incl. AI-introduced characters now written with `ownerUid`), `books/cast.ts`, `books/service.ts`, `entitlements/admin-allowances.ts`, `lib/resolve-placeholders.server.ts`, `lib/people/stored.ts`.
- Writers stop writing `ownerParentUid`: `characters/service.ts` (create + reassign), `admin/create`, `admin/characters`, `help-sample-data`, `system-test`, and the regression/firestore-test tools.
- `firestore.rules`: `ownsPerson()` matches `ownerUid` only; `tests/firestore-rules/check-rules.mjs` asserts an old-field-only document is unreadable.
- `src/lib/types.ts`: `ChildProfile`/`Character` drop the old fields and carry `ownerUid`.
- Mobile: `ChildContext`, home, select-child, play, create read `likeness.avatar`.
- New `scripts/drop-legacy-likeness.mjs` (dry-run default, refuses un-migrated documents, `--confirm --project`) + unit tests. `photos` is kept (it mirrors `likeness.photos` and is still read).
- Docs: `SCHEMA.md`, `API.md`, `SYSTEM_DESIGN.md`, `REVIEW_PLAN.md`.

**Note**: an older installed APK shows the initial-letter tile instead of the avatar until updated (no live customers).

### 2026-11-05

#### `#49` - The pages over 1,000 lines split up (slice 6.4b)

**Type**: Refactor (admin and writer pages)

**Summary**: The second half of 6.4. The six pages over 1,000 lines become a short page plus one file per component, with no change a user can see.

| Page | Lines before → after | Pieces |
|------|----------------------|--------|
| `admin/storyTypes` | 1,790 → 217 | `src/components/admin/story-types/`: arc steps, prompt config, settings, music, card, create dialog, shared |
| `admin/regression` | 1,388 → 223 | `src/components/admin/regression/`: auth, data, and scenario + API runners taking a `RegressionContext`, plus the shared test list and cleanup helpers |
| `admin/print-layouts` | 1,102 → 23 | `src/components/admin/print-layouts/`: font selector, layout form, panel, shared |
| `writer` | 1,074 → 221 | `src/components/writer/`: story types, phases, prompt configs, outputs panels, shared |
| `admin/print-products` | 1,071 → 37 | `src/components/admin/print-products/`: product form, panel, shared |
| `admin/storyGenerators` | 1,011 → 208 | `src/components/admin/story-generators/`: AI settings, music, prompts, general info, card, shared |

- The code moved unchanged; each file keeps only the imports it uses.
- **Tests**: new `e2e/admin-config.spec.ts` (`@admin`, report-only for now). An admin opens each split page, saves a story phase on the writer page through `/api/admin/catalog/**` (6.4a), and the test checks it was stored with a server timestamp.

### 2026-11-05

#### `#48` - Configuration written through admin routes (slice 6.4a)

**Type**: Security (rules) + Refactor (admin and writer pages)

**Summary**: The first half of 6.4. The authored configuration is now changed through one set of admin routes instead of from the browser. The pages over 1,000 lines are split in 6.4b.
- **Server**:
  - `src/server/catalog/writes.ts` covers seven collections: `storyTypes`, `storyPhases`, `promptConfigs`, `storyOutputTypes` and `printLayouts` (writers and admins), plus `printProducts` and `storyGenerators` (admins only).
  - Bodies must be plain JSON objects of bounded size, with no reserved keys; dotted paths are allowed on PATCH.
  - The server stamps `createdAt` / `updatedAt`.
  - Batch writes run in one transaction.
- **Routes**: `POST /api/admin/catalog/{collection}`; `PUT`/`PATCH`/`DELETE /api/admin/catalog/{collection}/{id}`; `POST /api/admin/catalog/{collection}/batch`. api-client: `catalog.admin.*`.
- **Pages moved onto the routes**:
  - `admin/storyTypes`, `admin/storyGenerators`, `writer`;
  - `admin/print-layouts`, `admin/print-products`;
  - `admin/storyPhases`, `admin/prompts`, `admin/upload`, `admin/storyOutputs`;
  - the regression page's writer check and cleanup.
- **Rules**:
  - The five writer-editable collections are no longer browser-writable by writers; browser writes are admin only, kept for the database and rules-test tools.
  - Rules tests: a writer's direct writes are refused, a parent can read, and an admin can still write. The in-app rules self-test is updated to match.
- **Tests**: unit tests for roles, stamps, merge and replace, dotted updates, the batch and refused bodies.

### 2026-11-05

#### `#47` - Children and characters read through the API (slice 6.2)

**Type**: Refactor (clients and server helpers) + Cleanup

**Summary**: No parent, child or kids page reads `children` or `characters` from Firestore any more, and no page or server helper depends on the old `avatarUrl` / `ownerParentUid` names. That clears the way for 6.3 to remove the old fields.
- **Hooks**: `usePerson(kind, id)` joins `useChildren` and `useCharacters` (`src/lib/people/use-people.ts`); it refreshes while a likeness part is working.
- **Pages moved onto the API**:
  - the active child in `use-app-context` (now a `ChildView`);
  - the kids PWA: layout (a child that is gone or not the caller's clears the lock), setup, home, stories and books;
  - the home "Who is playing?" screen and the parent dashboard;
  - `parent/storybooks` and `parent/storybooks/[childId]`;
  - `ModeChooser` and `StoryPlay`, which read `likeness.avatar` and `likeness.avatarAnimation`.
- **Admin**:
  - new `GET /api/admin/{children,characters}?ownerUid=` and api-client `people.listOf`, used by view-as-parent;
  - the other admin tools read stored documents through `src/lib/people/stored.ts` (either field shape);
  - the sample writers also set `ownerUid`.
- **Help samples**: `GET` of a `help-*` child or character works for any signed-in user, as the rules allow; it can never be changed.
- **Server**:
  - `ownerOf` and the new `listOwnedPeople` in `characters/entities.ts` are used by `route-auth.server.ts`, persona, both entitlements routes, onboarding, voice clone, placeholder resolution and admin cleanup;
  - the help-sample and system-test writers set `ownerUid` too.
- **Onboarding**: "add a photo" counts photos only, since every child now gets an imagined avatar.
- **Deleted** (no callers):
  - `src/lib/story-context-builder.ts`, `src/lib/prompt-builders/`, `src/lib/schemas/` (ported to `src/server/creation` in Phase 5);
  - `use-resolve-placeholders` (the share route already resolves names on the server);
  - `extractEntityMetadataFromText`.
- **Tests**: help-sample read and refusal; onboarding photos only. The blocking E2E (funnel, which locks the kids PWA to a child through setup, and characters) stays green.

### 2026-11-05

#### `#46` - One API client for web, kids PWA and mobile (slice 6.1)

**Type**: Refactor (clients) + CI

**Summary**: `@storypic/api-client` is now the only client of the API (`docs/architecture/target/slices/6-clients.md` §6.1). The web, the kids PWA and the mobile app call the same functions and get the same types.
- **`packages/api-client`**:
  - rewritten as `createStoryPicClient({ baseUrl, getToken })` with areas `stories`, `books` (with print), `orders` (with admin), `people`, `catalog`, plus `librarySummary`, `speak` and `verifyPin`;
  - one transport reads both the route wrapper's envelope and the older bare answers;
  - one error, `StoryPicApiError` (`code`, `message`, `status`);
  - the helpers (`newIdempotencyKey`, `ChoiceKeys`, `isRetryLater`, `kidSafeMessage`, `storyStatusLabel`, `likenessBusy`, `formatMoney`, `ORDER_STATUS_LABELS`) live beside it.
- **`packages/shared-types`**: split per area, with the order, print, people, library and catalog views added. The unused Firestore-shaped `ChildProfile`/`Character` types are removed.
- **Packaging**: both packages are TypeScript source with no build; the committed `dist/` folders are deleted.
- **Web**:
  - `src/lib/api.ts` is the web's `api` instance, using the signed-in user's token;
  - `src/lib/{stories,books,orders,people}/api.ts` are deleted, and 18 pages, components and hooks call `api.*`;
  - `src/lib/stories/types.ts` and `src/lib/books/types.ts` keep the Firestore document types and re-export the API views from `@storypic/shared-types`.
- **Mobile**:
  - `ApiClientContext` drops its 400-line copy of the client and types and provides the package's client;
  - the screens call `apiClient.stories.*`, `.books.*`, `.people.childRecords()` and so on;
  - the packages are linked with `file:../packages/…`, and `metro.config.js` watches `../packages`.
- **Bug fixed**: mobile's PIN check read `result.valid`, which the route never sends, so the parent gate could never pass. `verifyPin` now answers true or false.
- **CI**: a new "Mobile typecheck & bundle" job installs mobile, typechecks it and bundles it for Android.
- **Tests**: the package's calls, envelopes, error shapes, network failure, PIN and helpers are tested against a fake `fetch`. The old web client tests were folded into them; their type-helper tests stay.

### 2026-11-05

#### `#45` - Phase 6 plan: clients

**Type**: Docs (plan)

**Summary**: `docs/architecture/target/slices/6-clients.md` lays out Phase 6 in four PRs, following the owner's decisions:
- **6.1**: one API client (`packages/api-client`) for web, kids PWA and mobile.
- **6.2**: children and characters read through the API views on web and in the kids PWA, and the server helpers read through `entities.ts`.
- **6.3**: mobile moves onto `likeness.*`, the server stops mirroring, `scripts/drop-legacy-likeness.mjs` removes the old fields, and a new APK goes out.
- **6.4**: the six pages over 1,000 lines are split, and their config writes move to admin routes.

Books and Stories keep their live Firestore reads (ADR-0005). `REVIEW_PLAN.md` is updated.

### 2026-11-05

#### `#44` - Characters and likeness on the clients (slice 5.7b)

**Type**: Feature (clients) + Security (rules) + Cleanup

**Summary**: Every page that changes a child or character now goes through the 5.7a routes. The rules refuse browser writes, and the old likeness flows and routes are deleted.
- **Clients**:
  - `src/lib/people/api.ts` (`peopleApi`) and `use-people.ts` (lists that refresh while a likeness part is working).
  - `EntityEditor` saves through the routes.
  - The new `LikenessPanel` manages photos and the avatar, and shows each part's progress and the "imagined" label.
  - Pages moved onto the routes: `parent/children`, `parent/characters`, the read-aloud toggles in both readers, and the admin owner change.
  - `VoiceSelector` takes the view.
- **Routes**:
  - `GET /api/children[/{id}]?view=person` answers `PersonView` (the bare shape stays the default for mobile).
  - `GET /api/characters?includeHelp=1` appends the help-tour sample.
- **Rules**:
  - `children` and `characters` are owner-read (by `ownerUid` or `ownerParentUid`) and written only by admins and the Admin SDK.
  - The Storage photo paths for children and characters are read-only for owners; the routes write them.
  - `src/storage.rules` duplicate removed. Rules tests cover reads by either owner field and refused writes.
- **Deleted**:
  - routes `/api/children/photos`, `/api/characters/photos`, `/api/regenerate-image-description`, `/api/generateAvatar`, `/api/generateAvatar/animation`, `/api/generateCharacterAvatar`, `/api/admin/cleanup-exemplars` (and its section on the cleanup page);
  - flows `avatar-flow`, `character-avatar-flow`, `canonical-image-flow`, `image-description-flow`, `avatar-animation-flow`, `actor-exemplar-flow`;
  - `getActorsDetailsWithImageData`, `src/lib/migration/migrate-children-characters.ts`, `use-upload-file`.
- **Tests**:
  - E2E `e2e/characters.spec.ts`, now a blocking CI step: a child without photos gets an "imagined" avatar → add a photo → appearance and portrait ready → the avatar is redrawn from the portrait.
  - A unit test for the help sample; the regression scenario now uses the new photo route.
- **Deploy**: the rules and then `scripts/migrate-likeness.mjs` go out right after this release (`DEPLOYMENT.md` §12).

#### `#43` - Characters and likeness on the server (slice 5.7a)

**Type**: Feature (server)

**Summary**: Children and Characters get server schemas, routes and likeness jobs (plan: `target/slices/5.7-characters.md`). The web pages move onto them in 5.7b; until then they keep their old paths, and the server reads and mirrors both field shapes.
- **Schemas**: `childSchema`, `characterSchema` and the extended `likenessSchema` (`avatarSource`, `avatarAnimation`, and job summaries for describe, portrait, avatar and animate). `characters/entities.ts` maps stored documents in either shape (target `likeness.*` + `ownerUid`, or the old `imageDescription` / `canonicalImageUrl` / `avatarUrl` / `avatarAnimationUrl` + `ownerParentUid`), drops placeholder images, and mirrors likeness writes into the old fields.
- **Jobs** (on the job runner and the AI harness, replacing fire-and-forget promises inside requests):
  - `likeness.describe` and `likeness.portrait`: from the original photos only. The portrait no longer reads the generated description, which used to race it.
  - `likeness.avatar`: from the portrait, or else from the description (shown as "imagined"). This folds in `character.avatar`, which still runs for jobs already queued.
  - `likeness.animate`: fal.ai Kling, or Veo, behind the new `video` purpose kind.
  - Each job writes only if the document still has the inputs it was made from, so the newest photo set wins.
- **Routes** (`withRoute`):
  - `GET /api/children[/{id}]` keeps the bare shape the mobile app reads.
  - `POST /api/children`; `GET`/`POST /api/characters`.
  - `GET`/`PATCH`/`DELETE …/{id}`, `…/restore`.
  - `…/photos` (stores the file and updates `photos` in one step), `…/photos/{photoId}` (deletes the file and redoes the likeness).
  - `…/likeness/refresh`, `…/avatar`.
  - Admin owner reassignment.
- **Readers**: `books/cast.ts`, `creation/context.ts` and `creation/views.ts` read through the normalizer. Story-introduced characters get `likeness.avatar` jobs.
- **Migration**: `scripts/migrate-likeness.mjs` (dry run by default; target fields win). Run it with 5.7b (`DEPLOYMENT.md` §12).
- **Tests**:
  - both shapes, placeholders and the migration mapping;
  - create → imagined avatar → animation;
  - a photo in one step → appearance and portrait from the photos only → avatar from the portrait;
  - the newest photo set wins;
  - photo removal clears the likeness and deletes the file;
  - a photo chosen as the avatar survives new portraits;
  - a changed description redraws an imagined avatar;
  - ownership and persona scope;
  - the mobile shape of `GET /api/children`;
  - a legacy `character.avatar` job still runs.

**Files**:
- New:
  - `src/server/characters/{entities,likeness-jobs,animation,service,index}.ts` and its tests;
  - `src/server/data/schemas/people.ts`;
  - routes under `src/app/api/{children,characters}/**` and `src/app/api/admin/{children,characters}/**`;
  - `scripts/migrate-likeness.mjs`.
- Modified:
  - `likeness.ts`, `job.ts`, `model-registry.ts`, `harness.ts`, `ai-circuit-breaker.server.ts`;
  - `books/{cast,media}.ts`, `creation/{context,views,service}.ts`, `jobs/kinds.ts`;
  - the regression page and docs (API, SCHEMA, SYSTEM_DESIGN, DEPLOYMENT §12).
- Removed: `src/server/characters/avatar.ts` and its test (folded into the likeness jobs).

---

#### `#42` - Plan: slice 5.7 Characters and likeness; rebuild progress up to date

**Type**: Plan (docs only)

**Summary**:
- **`docs/architecture/target/slices/5.7-characters.md`**:
  - Children and Characters move to server schemas, repositories and `withRoute` routes.
  - The Likeness of ADR-0006 is made by four jobs on the harness (`likeness.describe`, `likeness.portrait`, `likeness.avatar` folding in `character.avatar`, `likeness.animate`) instead of fire-and-forget promises inside requests.
  - The browser stops writing these documents.
  - Owner decisions:
    - migrate the old field names once;
    - a no-photo avatar is drawn from the description and shown as "imagined";
    - keep the animated avatar, as a job;
    - removing a photo redoes the likeness.
  - Built in two PRs: 5.7a server, 5.7b clients and deletions.
- **`REVIEW_PLAN.md`**: the progress table is brought up to date: Phases 0–4 done, Phase 5 done for Books, Story creation and Print; Characters planned; the Phase 6 and 7 leftovers measured.

---

#### `#41` - Print cleanup (slice 5.6b): delete the legacy storybook print and order code

**Type**: Removal

**Summary**: The old print pipeline for legacy storybooks is gone. Since the trial-data reset it read collections that are empty, and #36–#39 replaced it with Book renders, the order service and the new order pages.
- **Deleted routes**:
  - `GET /api/storyBook/[bookId]` and `POST /api/storyBook/printable`;
  - `/api/printStoryBooks/**` (auto-layout, generate-pdfs);
  - `/api/printOrders/**` (create, my-orders, mixam, products, pay);
  - `/api/admin/print-orders/**` (approve, reject, submit, reset, cancel, confirm, resubmit, refresh-status).
- **Deleted pages**: `/storybook/[bookId]/print-layout/**` and `/storybook/[bookId]/order`.
- **Deleted libraries that are now dead**:
  - `storybook-status` (the degraded-art gate), `order-timeline` and its component;
  - Mixam `order-state`, `interaction-logger` and `pdf-validator`;
  - `order-transparency-config`, the feedback `rating-prompt` (only used by the old order page);
  - their unit tests.
- **Trimmed**:
  - `PrintStoryBook*` types;
  - the legacy order emails (`notifyOrder*` and their templates);
  - `requirePrintStoryBookOwner`;
  - the unused helpers in `print-layout-utils`, keeping `getLayoutForPageType`;
  - `printStoryBooks` help sample data.
- **Rules**: the `printStoryBooks` block is removed, so clients get no access to it (rules check updated).
- **Updated to the new routes**:
  - the regression page (the orders test now calls `GET /api/orders`);
  - the API documentation page;
  - the help-wizard print steps ("Order a printed copy");
  - the admin "view as parent" Orders tab (v2 orders by `ownerUid`);
  - docs.

**Kept**:
- `printProducts` and `printLayouts` with their admin pages;
- the Mixam client, `mxjdf-builder` and `address-validator` (used by the order service);
- the read-only share link route `/api/storyBook/share`.

---

#### `#39` - Print clients (slice 5.6a): order a printed copy, order pages, admin orders and the approval switch

**Type**: Feature (web)

**Summary**: Parents can order printed Books on the web, and admins run orders on the v2 routes from #37.
- **Book page**: "Order a printed copy" once every picture is drawn. A partial Book is told to redraw its missing pictures first.
- **`/books/[bookId]/order`**:
  - choose a format, with its page count and price including UK delivery;
  - choose the number of copies (1–10) and a UK address, and confirm the email for updates;
  - placing the order is PIN-guarded, tells the parent the Book will be locked, and sends one idempotency key per choice.
- **`/orders/[orderId]`**:
  - shows the status, timeline, proof PDFs and delivery address;
  - offers pay by card (Stripe Checkout), pay with print credits (shown only when the family has enough), and cancel (refund or credits back);
  - checks for updates while the files are made or a payment is confirmed (`?paid=1` from Stripe).
- **`/parent/orders`**: rewritten for v2 orders, each linking to its order page. The support tickets section moves to `SupportTickets`. The legacy "Mark as Paid (test)" button is gone.
- **`/admin/print-orders`** and **`/admin/print-orders/[orderId]`**: rewritten for v2.
  - The list page has the approval switch, the approval emails and the Stripe mode, plus a status filter and each order's next action.
  - The order page has approve, mark paid (note required), retry, force resubmit (after checking Mixam), refresh from Mixam, and cancel.
- **Server**:
  - `GET /api/orders/{id}` adds `creditsAvailable` and `actions.canPayWithCredits`.
  - New `GET/PUT /api/admin/orders/settings`.
- **E2E**: `e2e/order.spec.ts` covers a ready Book → order → print files → pay with print credits → paid → listed. It is blocking in CI after 3 green runs on both projects. `seedReadyBook` now seeds the full page plan (title, end, back).

**Files**:
- New:
  - `src/app/books/[bookId]/order/page.tsx`, `src/app/orders/[orderId]/page.tsx`;
  - `src/components/orders/{order-form,order-detail}.tsx`, `src/components/support/support-tickets.tsx`;
  - `src/lib/orders/api.ts`, `src/app/api/admin/orders/settings/route.ts`, `e2e/order.spec.ts`.
- Modified:
  - `src/app/parent/orders/page.tsx`, `src/app/admin/print-orders/**`, `src/components/books/book-view.tsx`;
  - `src/server/orders/service.ts` and its tests;
  - `e2e/helpers/emulator.ts`, `.github/workflows/ci.yml`, the regression page and docs.

---

#### `#38` - Claude Code: always allow session and agent messaging

**Type**: Chore (tooling)

**Summary**: A checked-in `.claude/settings.json` allows `SendMessage` (subagents and teammates) and `mcp__claude-code-remote__send_message` (other Claude Code sessions) without a permission prompt, for every session on this repository, cloud ones included. `.gitignore` now ignores the contents of `.claude/` except `settings.json`, so agent worktrees stay untracked.

**Files**: `.claude/settings.json` (new), `.gitignore`, `docs/CHANGES.md`.

---

#### `#37` - Print orders and payment (slice 5.5b): Stripe Checkout, print credits, approval switch, submit never twice

**Type**: Feature (print, server)

**Summary**: The server side of ordering printed Books. The order pages come in 5.6.
- **Orders** (`printOrders` v2, `src/server/orders/`):
  - `POST /api/orders` prices an order from the catalogue and starts the order's own render, which locks the Book. The order then waits for payment once the files exist.
  - Parents list, read and cancel their orders.
  - One transition table drives the lifecycle, and every change is kept in `statusHistory`.
- **Stripe** behind a gateway:
  - Checkout Sessions use the Price's `externalPriceId`, or `price_data` with the same amount.
  - `POST /api/webhooks/stripe` verifies the signature and applies each event once (`stripeEvents/{eventId}`): paid, refunded, and a refund when payment arrives after a cancel.
  - Without `STRIPE_SECRET_KEY`, checkout answers 503 `STRIPE_NOT_CONFIGURED`. In TEST_MODE a fake gateway is used. The real keys come later from the owner.
- **Print credits**: one per copy, spent in the transaction that marks the order paid. A cancel returns them to the pool they came from.
- **Approval switch**: `systemConfig/orders.requireAdminApproval` (default on), plus `notifyEmails`.
- **`order.submit`** (mixam queue) never submits twice:
  - It marks the request before sending. A retry that finds the mark looks the order up at Mixam first (new `mixamClient.findOrderByExternalId`), and stops with `SUBMIT_UNCERTAIN` when it cannot.
  - A Mixam 4xx stops without retrying.
- **Mixam webhook** rewritten for v2 orders, forward only. The shipped status emails the tracking link.
- **Admin routes** `/api/admin/orders`: list, get, approve, cancel (at Mixam first, then refund), audited mark-paid, retry (optionally forced), refresh.
- **Emails**: confirmation when paid, approval request, shipped.
- **Rules**: owners read v2 orders by `ownerUid`; `stripeEvents` is server only. Rules checks added.

**Not in this PR**:
- The order pages, the admin page on the new shape and the approval switch in System config (5.6).
- The Stripe secrets in `apphosting.yaml`, added once the owner has created them.
- The old webhook's legacy-order admin emails and interaction log.

**Files**:
- New:
  - `src/server/orders/{lifecycle,stripe,mixam,emails,jobs,service,index}.ts` and its tests;
  - `src/server/data/schemas/order.ts`;
  - routes under `src/app/api/orders/**`, `src/app/api/admin/orders/**` and `src/app/api/webhooks/stripe/`.
- Modified:
  - `src/app/api/webhooks/mixam/route.ts`, `src/lib/mixam/client.ts`;
  - `src/server/books/allowance.ts` (amount, source, `returnConsumable`), `src/server/config/definitions.ts`, `src/server/data/repositories.ts`, `src/server/jobs/kinds.ts`, `src/server/print/jobs.ts` (orders move on when their render is ready);
  - `firestore.rules`, `tests/firestore-rules/check-rules.mjs`, `package.json` (`stripe`), the regression page and docs.

---

### 2026-11-04

#### `#36` - Print render (slice 5.5a): back cover, template page model, PDFs per template

**Type**: Feature (print)

**Summary**: A locked Book can now be rendered to print-ready interior and cover PDFs in any compatible template. This is the first of the three print PRs planned in #35; orders and payment are 5.5b.
- **Book matter pages**: Books are made as cover, title, story pages, end, back. The back cover gets its own AI art, ported from the old back-cover flow (deleted in #14): pagination designs a `backCover` scene with everyone together, celebrating, the hero always there and no text; `book.pageArt` draws it in the Book's style from its cast sheets, and it counts in the art progress (12 story pages → 14 pictures). The title and end pages are typeset in print. The readers show covers and story pages (`inReader` on `GET /api/books/{id}`; mobile filters on it; web "Page x of n" fixed).
- **Template page model**: `Layout` carries `leavesPerSpread` and `printProductId`. Interior pages = title + end + story pages × leaves per story page, padded to the product's page multiple and minimum. `calculateInteriorPageAdjustment` no longer hard-codes 4.
- **Render core** moved to `src/server/print/render.ts` behind a Book adapter (`adapter.ts`):
  - bleed from the product (1/8 inch by default) on every page, with edge-touching boxes extended into it;
  - spine width from the page count and paper, plus board allowance for case binding;
  - art fitted to each template's boxes;
  - synopsis on the back cover.
- **`book.render`** job (queue `render`): writes `books/{id}/renders/{renderId}/{interior,cover}.pdf`, then the immutable render document with sha256 checksums, page counts, trim, bleed and spine width. It fails without retry if the Book was unlocked meanwhile.
- **Routes**: `GET /api/books/{id}/print-options`, `POST`/`GET /api/books/{id}/renders`, `GET /api/books/{id}/renders/{renderId}`. Starting a render locks a `ready` Book and refuses one with missing pictures.
- **Admin print proof** panel on the Book page: pick a template, render, open the PDFs.

**Files**:
- New: `src/server/print/{render,adapter,jobs,service,index}.ts` and its tests; the three route files under `src/app/api/books/[bookId]/`; `src/components/books/print-proof.tsx`.
- Modified:
  - Book pipeline: `src/server/books/{pagination,jobs,service,read,art-prompts}.ts`, `src/server/data/schemas/{manuscript,book}.ts`;
  - print and jobs: `src/server/catalog/layouts.ts`, `src/lib/print-constraints.ts`, `src/server/jobs/kinds.ts`;
  - clients and shared types: `src/components/books/{book-reader,book-view}.tsx`, `src/lib/books/{api,types}.ts`, `packages/shared-types`, `mobile/app/book/[bookId].tsx`, `mobile/src/contexts/ApiClientContext.tsx`;
  - regression page and docs (API, SCHEMA, SYSTEM_DESIGN).

---

#### `#35` - Plan: slice 5.5 print and orders with Stripe

**Type**: Plan (docs only)

**Summary**: `docs/architecture/target/slices/5.5-print-orders.md`, from a survey of today's print code and the owner's decisions (Stripe test mode first; UK delivery included in the price; the print template decides the page design, several can be offered; admin approval of paid orders is a system-wide switch). Two gaps it fixes: Books have no front/back matter (needed for a printed cover; the back cover gets its own AI art again, as in the old pipeline's back-cover scene flow deleted with storybookV2 in #14), and spread templates print two pages per story page while the page-count rule assumed one. Built in three PRs: 5.5a render, 5.5b orders and payment, 5.6 clients and deletion of the legacy print code. `REVIEW_PLAN.md` progress updated.

---

#### `#34` - Mobile: make, watch and read Books

**Type**: Feature (mobile)

**Summary**: The mobile app could make stories but sent parents to the web app for Books. It now covers the whole loop on top of the Books read API (#32):
- **Story screen**: lists the Books made from the story (status per Book) and offers "Make a picture book" → the Form + Style chooser (`create-book/[storyId]`, `POST /api/books`).
- **Book screen** (`book/[bookId]`, new): while the Book is being made, the stage ("Writing the pages…", "Drawing the characters…", "Drawing page n of m…") and a progress bar, checked every 4 s; once ready, a page-by-page reader with picture, words and "Read to me" narration (`expo-av`); a partial Book shows a placeholder where a picture is missing.
- **My Books**: the child's Books, newest first, each opening the Book screen; refreshes on return and on pull-down.
- **Home**: the My Stories and My Books cards show the child's counts (`GET /api/library/summary`).
- `mobile/src/lib/books.ts` (new): status and progress wording.

Started by a session on the owner's laptop (API-client methods and the chooser, `ffc0197`), finished in the cloud. Ships to devices with the next APK build (CLAUDE.md "Mobile App (APK) Updates").

**Checks**: mobile `tsc --noEmit` clean (covers the new screens).

---

#### `#33` - Avatars for story-introduced characters

**Type**: Feature

**Summary**: When a creation mode invents a character mid-story it was written to `characters/{id}` with no photos and no picture, so it showed a blank tile. The turn that creates such a character now enqueues a `character.avatar` job that draws a friendly head-and-shoulders avatar from the character's words (name, type, pronouns, description) and sets `avatarUrl`. The avatar is UI only — never `canonicalImageUrl`/the likeness portrait (ADR-0006: a likeness comes from original photos), so the Book pipeline keeps drawing these characters from their description text.

**Changed**:
- `src/server/characters/avatar.ts` (new): the `character.avatar` job (spec, prompt builder, handler, registration, production deps). Image call through the AI harness; per-attempt Storage path; idempotent; TEST_MODE fixture; marks `avatarGeneration.status` running → ready/failed.
- `src/server/ai/model-registry.ts`: new `character.avatar` AI purpose (image kind, default `googleai/gemini-3.1-flash-image`, config-overridable via `config/aiModels`).
- `src/server/data/schemas/job.ts`: `character.avatar` added to `JOB_KINDS`.
- `src/server/jobs/kinds.ts`: register the kind on the production registry.
- `src/server/creation/service.ts`: `createStory` and `submitTurn` enqueue one `character.avatar` per newly introduced character, in the same transaction (reads before writes), dispatched after commit.
- Tests: `src/server/characters/__tests__/avatar.test.ts` (new); creation bench registers the kind; `engines.test.ts` asserts the job is enqueued with the turn.
- Docs: `SCHEMA.md` (`avatarGeneration` field, job kind), `SYSTEM_DESIGN.md`.

---

#### `#32` - Books read API (mobile can list and read Books)

**Type**: Feature / API

**Summary**: Mobile authenticates with bearer tokens and has no direct Firestore, but the Book API only had create/lock/unlock/retry. Added two server-first read routes so a thin client can list and read Books.
- `GET /api/books[?childId=&storyId=]` — the family's Books, newest first, server-computed `status`/`art`/`isReady`.
- `GET /api/books/{bookId}` — one Book in full: meta + title, each page with words and picture joined, and the live making-of progress (writing → characters → pages, with percent). Owner + persona scope enforced.
- `src/server/books/read.ts` (`listBooks`, `getBook`); api-client `getBooks`/`getBook`; shared-types `BookListItem`/`BookReadView`/`BookReadPage`/`BookProgressView` (dist rebuilt).

**Changes**: `src/server/books/read.ts` (new), `src/app/api/books/route.ts` (+GET), `src/app/api/books/[bookId]/route.ts` (new), `src/lib/books/types.ts`, `packages/api-client/src/client.ts` (+dist), `packages/shared-types/src/index.ts` (+dist), `src/app/admin/regression/page.tsx`, `docs/API.md`; tests in `src/server/books/__tests__/read.test.ts`. No schema/rule changes.

**Follow-up**: the React Native screens consuming these are a separate PR (dev todo).

---



---

#### `#31` - Book progress: staged copy instead of "0 of 25"

**Type**: UX

**Summary**: A new Book sat on "Drawing the pictures… 0 of 25" for the first ~80 s (page docs exist with no art while pagination finishes and cast sheets are drawn; `book.art` is the server's only end-of-run signal). The progress view now derives the stage live: Writing the pages… → Drawing the characters… (character N of M) → Drawing the pictures… (page N of 25).
- `bookProgress()` in `src/lib/books/types.ts`: pure `{stage, done, total, percent}` helper from manuscript status, page docs' `artUrl`, and cast sheets (monotonic percent across stages).
- `useBookCastSheets` watches `books/{id}/castSheets` (owner-filtered); `BookProgress` takes manuscript + pages + castSheets.

**Changes**: `src/lib/books/types.ts`, `src/hooks/use-books.ts`, `src/components/books/book-progress.tsx`, `src/components/books/book-view.tsx`; tests in `books-client.test.ts`. No API/schema/route changes.

---

#### `#30` - Admin role: the custom claim is the single source of truth

**Type**: Security / fix

**Summary**: The client (`use-admin-status.tsx`) granted admin/writer on the ID-token claim OR a `users/{uid}` doc field, while the server and the rules trust the claim only. Since an owner can write their own doc, the doc fallback was a privilege-escalation path. Roles now come from the claim everywhere.
- `use-admin-status.tsx`: `isAdmin`/`isWriter` from the claim only; the user-doc snapshot is kept solely for `canShowWizardTargets` (a diagnostic flag, not a role).
- `firestore.rules`: owners can no longer write the flat `isAdmin`/`isWriter`/`canShowWizardTargets` fields (only the nested `roles` map was guarded before); new allow/deny cases in `check-rules.mjs`.
- `scripts/set-admin.mjs` (new): grant/revoke the admin or writer claim by email or uid (`--writer`, `--revoke`), mirrored into `users/{uid}.roles` for display.

**Changes**: `src/hooks/use-admin-status.tsx`, `firestore.rules`, `tests/firestore-rules/check-rules.mjs`, `scripts/set-admin.mjs` (new), `docs/SYSTEM_DESIGN.md`, `docs/SCHEMA.md`. No API/schema field changes.

**Known follow-up**: the admin Users page's `roles.*` toggles write the doc but don't set the claim (display-only until `set-admin.mjs` runs); a follow-up could wire them to an admin route. Filed as a dev todo.

---

#### `#29` - Trace small fixes: single cast list, pronoun-aware appearance, blocked-generation count

**Type**: Fix / diagnostics

**Summary**: Three small fixes from the first fully traced Book.
- Page-art prompt listed the cast twice (scene bullets plus a JSON block). `buildPagePrompt` now carries role/pronouns/appearance/description into the one scene list and drops the JSON; the `minimal` level stays terse (name + action).
- `imageDescriptionFlow` said "They…" regardless of the child's pronouns. It now passes the entity's pronouns into the prompt (he/she/they), still derived from the original photos only (CLAUDE.md rule).
- Trace counts safety-filter blocks ("Generation blocked" / `FAILED_PRECONDITION`) as `blockedCalls` in `TraceTotals` (global and per purpose), shown on `/admin/trace` in the summary and a new "Blocked" column.

**Changes**: `src/server/books/art-prompts.ts`, `src/ai/flows/image-description-flow.ts`, `src/server/diagnostics/trace.ts`, `src/lib/diagnostics/trace-types.ts`, `src/app/admin/trace/page.tsx`; tests `src/server/books/__tests__/art-prompts.test.ts` (new) and `trace.test.ts`. No API/schema/route changes.

---

### 2026-11-03

#### `#28` - Pagination output cap; faster page-art queue

**Type**: Performance / reliability

**Summary**: From the first fully traced Book (`bk_91466ccb…`, 2 min 37 s): pagination produced 7,042 of its 8,000-token cap, so a longer story would be cut off, fail to parse and retry; and page art (25 × ~13 s) took ~90 s because only 5 images ran at once, with pages queued up to 62 s.
- `manuscript.paginate`: `maxOutputTokens` 8,000 → 16,000.
- `ai-image` queue: 1/s and 5 concurrent → 5/s and 10 (`scripts/setup-cloud-tasks.sh`, `DEPLOYMENT.md`). Applied to production with `gcloud tasks queues update`; the script keeps a rerun in step.

---

#### `#27` - Allowances on the admin Users list

**Type**: UX (admin)

**Summary**: Admins look for a family's allowances on the Users page, not a separate screen. Each user now shows "N stories · M books →" left (family pool plus children's own, counted on the server), linking to that family on `/admin/allowances`.

**Changes**: `GET /api/admin/allowances/summary` (new, admin) and `allowanceTotals` in `src/server/entitlements/admin-allowances.ts`; "Allowance left" column on `/admin/users`; test in `admin-allowances.test.ts`; `API.md`.

---

### 2026-11-02

#### `#26` - Admin allowance management, with a grant history

**Type**: Feature (admin)

**Summary**: There was no way to top up a family's stories or books short of editing Firestore. `/admin/allowances` finds a family by email, shows the family pool and each child's own balances (left / used / total per allowance), and adjusts any of them: add or take away N, or set what is left, with a required reason. Each change is written with the balance in one transaction and recorded in `entitlementLedgers/{uid}/grants` (who, before → after, reason), the history purchases will write to when payment lands (`docs/PRODUCTS.md`, "Allowance management … and the road to monetisation").

**Changes**:
- `src/server/entitlements/admin-allowances.ts` (new): `getFamilyAllowances`, `adjustAllowance`, pure `adjustBalances`.
- `GET/POST /api/admin/allowances` (new, admin).
- `/admin/allowances` page (new), linked from the admin dashboard next to Products & Pricing.
- Tests: `src/server/entitlements/__tests__/admin-allowances.test.ts`; regression `API_ADMIN_ALLOWANCES`.
- Docs: `API.md`, `SCHEMA.md` (`grants` subcollection), `PRODUCTS.md`, `SYSTEM_DESIGN.md`.

---

#### `#25` - Counts that link to their lists

**Type**: UX

**Summary**: Parents could see a child or a "1 storybook" figure but not how many books there were, or get from the number to the books. New rule in `CLAUDE.md` ("Counts Link to Their Lists"), applied:
- `GET /api/library/summary` (new): Story and Book counts per child and in total, counted on the server the way the lists count them.
- Parent home ("Who is playing?"): under each child, "N books" (→ `/parent/storybooks/{child}`) and "N stories" (→ `/child/{child}/stories`).
- Storybooks page: each child card reads "N books · M stories →" instead of "View storybooks →".
- The "Your plan" card is now "Your library": "N stories →" / "N books →" (made, linking to the books page), with "K more on your plan" underneath, so the allowance is no longer mistaken for the number of books.
- Tests: `src/server/library/__tests__/summary.test.ts`; regression `API_LIBRARY_SUMMARY`.

---

#### `#24` - Send our own password reset email; plain sign-in errors

**Type**: Feature / Bug fix

**Summary**: Pointing Firebase's reset email at `/auth/action` (#23) failed: this project may not change Firebase's email templates (`EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`). The app now sends the reset email itself.
- `POST /api/auth/password-reset` (new, public): the Admin SDK makes the one-time code, the link points at `/auth/action` on a fixed base URL (`APP_BASE_URL`, default `https://storypic.rcnx.io`, never the request host), and a StoryPic-branded email goes out through Microsoft Graph. It answers the same for unknown addresses, and sends at most one email a minute per address (`authEmailThrottle`).
- "Forgot password?" on `/login` and "Reset my password" on `/auth/action` use it.
- Sign-in errors are plain words ("The email or password is incorrect…") instead of `Firebase: Error (auth/invalid-credential)`.
- Tests: `src/server/auth-email/__tests__/password-reset.test.ts`; regression `API_AUTH_PASSWORD_RESET`.
- Docs: `API.md`, `SCHEMA.md` (`authEmailThrottle`), `SYSTEM_DESIGN.md`, `DEPLOYMENT.md` §11.

---

#### `#23` - Auth email links on our own domain (`/auth/action`)

**Type**: Feature

**Summary**: Password-reset and verification emails linked to Firebase's default handler on `…firebaseapp.com`, which App Hosting cannot replace. New page `/auth/action` handles every Firebase Auth email action itself: `resetPassword` (shows the account, asks for the new password twice, `confirmPasswordReset`), `verifyEmail` and `verifyAndChangeEmail` (`applyActionCode`), and `recoverEmail` (`checkActionCode` + `applyActionCode`, with a one-tap password reset). Expired, used or broken links get a plain explanation and a way back to sign in. The reset form carries the account email as a hidden `autocomplete="username"` field, so password managers save the new password under this account on storypic.rcnx.io (on Firebase's page they saved it under firebaseapp.com).

**Owner action after deploy**: `DEPLOYMENT.md` §11. Set Authentication → Templates → Customize action URL to `https://storypic.rcnx.io/auth/action`, and set Project settings → Public-facing name.

**Files**: `src/app/auth/action/page.tsx` (new); docs `SYSTEM_DESIGN.md`, `DEPLOYMENT.md`.

---

### 2026-11-01

#### `#22` - "Forgot password?" on the login page

**Type**: Bug fix (missing feature)

**Summary**: The login page had no way to reset a password. "Forgot password?" next to the password field sends Firebase's reset email to the address typed in. The confirmation reads the same whether or not the address has an account, so the form cannot be used to find out which emails are registered; only a malformed address is reported.

**Files**: `src/app/login/page.tsx`.

---

#### `#21` - Book & Story trace: correlated AI logs, admin timeline

**Type**: Diagnostics

**Summary**: A Book is made by a dozen background jobs across queues, and nothing tied its AI calls together: logs carried only the family id and were off unless a diagnostics switch was on. Now every AI call through the harness is logged, tagged with the Story, Manuscript, Book and job it worked for, and `/admin/trace` shows one Book's or Story's whole run.

**Changes**:
- `src/server/ai/trace-context.ts` (new): an `AsyncLocalStorage` trace context. The job runner sets it around every job (job id, kind, target); creation sets the story id around its model calls. The harness copies it onto each `aiFlowLogs` entry (`purpose`, `storyId`, `manuscriptId`, `bookId`, `jobId`, `jobKind`).
- Harness calls are logged whatever `enableAIFlowLogging` says (legacy flows still follow it).
- `src/server/diagnostics/trace.ts` + `GET /api/admin/trace?bookId=|storyId=` (new, admin): jobs with queue wait, run time, attempts and errors; AI calls with model, latency, tokens (in / out / thinking), prompt and response; totals by purpose.
- `/admin/trace` (new page, live refresh every 5 s), linked from Admin → Development and, for admins, from each Book page.
- `scripts/trace-book.mjs` (new): the same timeline in a terminal.
- Tests: trace context, harness tagging, trace builder. Regression page: `API_ADMIN_TRACE`.
- Docs: `API.md`, `SCHEMA.md` (`aiFlowLogs` fields), `SYSTEM_DESIGN.md`.

---

### 2026-10-30

#### `#20` - Fix job dispatch in production; recover stuck finishing

**Type**: Bug fix (production)

**Summary**: No job could reach Cloud Tasks in production: Next.js bundled `@google-cloud/tasks`, whose computed `require` of its own JSON became a stub that throws "Cannot find module as expression is too dynamic". Stories stuck at "Adding the finishing touches". CI missed it because E2E runs jobs in-process.

**Changes**:
- `next.config.ts`: `@google-cloud/tasks` and `google-gax` in `serverExternalPackages`; their JSON in `outputFileTracingIncludes`, since file tracing cannot follow the computed requires either.
- `scripts/check-standalone-runtime.mjs` (new), run in CI after the E2E build: fails if the client is bundled, or does not load and initialise from `.next/standalone`. Verified to fail without the fix and pass with it.
- `retryFinish` (`POST /api/stories/{id}/finish`) on a `finishing` story re-dispatches its job if it is still `queued` (same run and idempotency key, so no duplicate work or charge). The play screen calls it every 45 s while finishing, so a lost dispatch recovers by itself; this also unsticks stories caught by this bug.
- Test: a lost finish dispatch is recovered by a retry (`finish.test.ts`).
- Docs: `DEPLOYMENT.md` §9.3.

---

#### `#19` - Faster story turns, mode icons, dancing avatar

**Type**: Bug fix

**Summary**: First production run of the new creation flow.
- **Slow turns.** Gemini 3 thinks at length by default, where the old 2.5 flows turned thinking off. The AI harness now asks Gemini 3 text models for `thinkingLevel: LOW` unless a caller sets its own. Thinking tokens also count against `maxOutputTokens`, so title and synopsis limits rise from 50/200 to 1024 to stop a long think leaving the title empty.
- **Missing mode icons.** The mode chooser used the mode's stored pale card gradient as the icon tile, which drew the white icon on white. The gradient now colours the card and the tile is always amber.
- **Dancing avatar.** `ChildAvatarAnimation` (deleted in #16 as orphaned) is back and shows the child's animated avatar, or their still avatar, while the storyteller thinks, writes and finishes.

**Files**: `src/server/ai/harness.ts`, `src/server/creation/finish.ts`, `src/components/creation/mode-chooser.tsx`, `src/components/creation/story-play.tsx`, `src/components/child/child-avatar-animation.tsx` (restored), `src/server/ai/__tests__/harness.test.ts`.

---

#### `#18` - Reset script: parallel, with progress

**Type**: Tooling fix

**Summary**: `scripts/reset-trial-data.mjs` printed nothing until it had visited every document, one Firestore call at a time. From a laptop that looks like a hang. It now runs up to 32 calls at once, shows a live count per collection, prints each collection's line as it finishes, names the credentials it uses, and stops after 30 s with a credentials hint if Firestore does not answer. Output format and behaviour are otherwise unchanged (`npm run test:reset`: 18/18).

---

#### `#17` - Hotfix: move off retired Gemini 2.5 models

**Type**: Bug fix (production outage)

**Summary**: Google shut down `gemini-2.5-pro`, `gemini-2.5-flash` and `gemini-2.5-flash-image`. All three returned 404 with the production key, so every AI call failed. Text now uses `gemini-3.8-flash` and images use `gemini-3.1-flash-image`, the newest stable models; there is no stable Gemini 3 Pro.

**Changes**:
- `src/lib/retired-models.ts` (new): maps retired ids (1.5, 2.0, 2.5) to the replacements. `ai-model-config.ts`, `server/ai/model-registry.ts`, `friends-flow`, `story-beat-flow` and `ending-flow` apply it to model names read from Firestore.
- Hard-coded model ids in flows, routes, admin pages and migrations replaced.
- `thinkingBudget: 0` replaced with `thinkingLevel: 'LOW'` (Gemini 3).
- `AIModelName` and the story-generator model picker now offer 3.8 Flash, 3.5 Flash and 3.1 Pro (preview).
- Tests: `src/lib/__tests__/retired-models.test.ts` (new); registry tests updated.
- Docs: `SCHEMA.md`, `SYSTEM_DESIGN.md`.

---

### 2026-10-29

#### `#16` - Phase 5.4: Story creation in all clients; delete old modes and sessions

**Type**: Feature / Removal

**Summary**:
- **Clients:** the web child shell, kids PWA and mobile create Stories through `POST /api/stories` and `/turns`. They share a mode chooser and a play view that renders each turn as options, a text box or a cast pick. Answers are idempotent and data is read through read-only listeners.
- **New routes:** `GET /api/creation-modes`, plus `GET /api/stories` and `GET /api/stories/{id}` rewritten for the new Story shape.
- **Deleted:**
  - the old mode routes (wizard, gemini3/4, friends, beat, ending, compile, session, warmup, arc, character traits, character create, kids flows/generators);
  - their flows, plus story audio and the actor avatar;
  - StoryBrowser, the legacy session pages and the old storybook readers;
  - the legacy rules.
- **Kept for the print slice:** the print and order code.
- **E2E:** the funnel creates its story through the UI.

**Ships with the trial-data reset** (export config → deploy app and rules → `scripts/reset-trial-data.mjs`).

**Created files**:
- `src/components/creation/**`, `src/lib/stories/**`, `src/hooks/use-stories.ts`, `src/server/creation/views.ts`, `src/app/api/creation-modes/route.ts`, `src/app/kids/create/[storyId]/**`, `src/app/child/[childId]/create/**`, `docs/architecture/target/slices/5.4-creation-clients.md`

**Deleted files**:
- 21 API route groups, 19 flows, the `/story/*` legacy pages, `/storybook/[id]` and `/read`, `/kids/play`, five admin test pages, `components/story/**`, `src/app/kids/create/actions.ts`

**Modified files**:
- `packages/api-client`, `packages/shared-types`, `mobile/**`, `e2e/**`, `firestore.rules`, `tests/firestore-rules/check-rules.mjs`, `src/server/books/story-source.ts`, `src/app/admin/regression/page.tsx`, `docs/**`

---

#### `#15` - Phase 5.3: Creation on the server (five modes, one interface)

**Type**: Architecture / Feature (server only)

**Summary**: Adds the target Story: one document with server-written turns, `[[cast:id]]` tokens and engine state on the server. Five creation engines (wizard, freeplay, guided, friends, adventure) sit behind one `start`/`respond` interface and read today's `storyGenerators` config. The routes are `POST /api/stories`, `/turns`, `/abandon` and `/finish`; creating a Story and taking a turn both require an idempotency key, and turns run one at a time. Every mode now ends through the `story.finish` job, so title, synopsis and the single allowance charge happen for every Story. Title and synopsis use their own Flash model purpose. Owner-read-only rules cover the new Stories. The Book pipeline reads both Story shapes until 5.4. Adds `scripts/reset-trial-data.mjs`, which defaults to a dry run and has an emulator test. No UI uses this yet (5.4).

**Created files**:
- `src/server/creation/**`, `src/app/api/stories/route.ts`, `src/app/api/stories/[storyId]/{turns,abandon,finish}/route.ts`, `scripts/reset-trial-data.mjs`, `docs/architecture/target/slices/5.3-creation-server.md`

**Modified files**:
- `src/server/**` (schemas, AI purposes, job kinds, books story-source), `firestore.rules`, `tests/firestore-rules/check-rules.mjs`, `package.json`, `src/app/admin/regression/page.tsx`, `docs/API.md`, `docs/SCHEMA.md`, `docs/SYSTEM_DESIGN.md`, `docs/DEPLOYMENT.md`, `docs/architecture/**`, `docs/CHANGES.md`

---

#### `#14` - Phase 5.2: Books in the web and kids apps; delete old storybook generation

**Type**: Feature / Removal

**Summary**: The web app and kids PWA now make books through `POST /api/books`. The child picks a Form and a Style, and the server runs the pipeline. They watch Book progress through read-only listeners and read Books at `/books/[id]` and `/kids/book/[id]`. Parents can retry pages and lock or unlock Books behind the PIN guard. Lists use the server's status only.

Deleted: the `storybookV2` routes, `/api/storyPagination`, `/api/storyBook/pageAudio`, and the five old generation flows, along with the client-side orchestration and legacy pages. Old storybooks stay readable and printable for parents. Accepted gaps: new Books can't be printed yet, and mobile book creation is off. The E2E funnel now runs the new pipeline.

**Created files**:
- `src/lib/books/**`, `src/hooks/use-books.ts`, `src/components/books/**`, `src/app/books/[bookId]/page.tsx`, `src/app/kids/book/[bookId]/page.tsx`, `docs/architecture/target/slices/5.2-book-clients.md`

**Deleted files**:
- `src/app/api/storybookV2/**`, `src/app/api/storyPagination/**`, `src/app/api/storyBook/pageAudio/**`, the five old flows, the admin pagination test page, the legacy session generating, compiled and select-image-style pages, and the kids generating and read pages

**Modified files**:
- Web/kids creation and list pages, `packages/api-client`, mobile story screen, `e2e/**`, `scripts/start-e2e-server.mjs`, `tests/firestore-rules/check-rules.mjs`, `src/app/api/internal/system-test`, `docs/API.md`, `docs/SCHEMA.md`, `docs/SYSTEM_DESIGN.md`, `docs/testing/e2e.md`, `docs/architecture/**`, `docs/CHANGES.md`

---

#### `#13` - Phase 5.1: Manuscript → Book pipeline (server side)

**Type**: Architecture / Feature (server only)

**Summary**: Adds the Manuscript → Book pipeline on the Phase 4 foundations. It reads today's `stories` as the Story, and today's output types, image styles and print layouts as Form, Style and Layout.
- **Jobs:** `manuscript.paginate`, `manuscript.narrate`, `book.castSheet` and `book.pageArt`, plus coordinators. A Book ends `ready` or `partial`.
- **Likeness:** built from the canonical portrait, then photos, then the written description; never from avatars.
- **Storage:** files go under per-Book paths that include the attempt.
- **Routes:** `POST /api/manuscripts`; `POST /api/books`, which charges the allowance once and requires an `idempotencyKey`; page retry; lock and unlock.
- **Rules:** owner-read-only rules for `manuscripts`, `books` and `jobs`.
- **Setup:** `scripts/setup-cloud-tasks.sh` and the `JOBS_*` settings in `apphosting.yaml`.
- **Regression page:** fixes four no-token checks broken in #7.

No UI uses the pipeline yet (slice 5.2). **Requires running the Cloud Tasks setup script before deploy.**

**Created files**:
- `src/server/catalog/**`, `src/server/books/**`, `src/server/jobs/kinds.ts`, `src/app/api/manuscripts/route.ts`, `src/app/api/books/**`, `scripts/setup-cloud-tasks.sh`, `docs/architecture/target/slices/5.1-book-server.md`

**Modified files**:
- `src/server/**` (small foundation additions), `firestore.rules`, `tests/firestore-rules/check-rules.mjs`, `apphosting.yaml`, `src/app/admin/regression/page.tsx`, `docs/API.md`, `docs/SCHEMA.md`, `docs/SYSTEM_DESIGN.md`, `docs/DEPLOYMENT.md`, `docs/CHANGES.md`

---

#### `#12` - Phase 4: foundations (route wrapper, data layer, job runner, AI harness)

**Type**: Architecture / Infrastructure

**Summary**: Adds the `src/server/` modules the Phase 5 slices build on. No product flow uses them yet.
- **Route wrapper:** `withRoute` takes header-only tokens, internal OIDC auth for Cloud Tasks, zod-validated bodies, one response envelope and `ownerUid` ownership guards.
- **Data layer:** repositories that validate every read against zod schemas for the target entities.
- **Job runner:** leased, idempotent and retried, with fan-in and two dispatchers (in-process and Cloud Tasks). It adds the internal route `POST /api/internal/jobs/run`.
- **AI harness:** a model registry keyed by purpose.
- **Config service:** one typed service with a single cache.
- **Lint guard:** blocks client imports of server code.

New dependency: `@google-cloud/tasks`. 83 new tests.

**Created files**:
- `src/server/**` (http, data, jobs, ai, config, testing), `src/app/api/internal/jobs/run/route.ts`, `docs/architecture/target/foundations.md`

**Modified files**:
- `eslint.config.mjs`, `package.json`, `package-lock.json`, `docs/API.md`, `docs/SYSTEM_DESIGN.md`, `docs/architecture/route-auth-matrix.md`, `docs/architecture/REVIEW_PLAN.md`, `docs/CHANGES.md`

---

#### `#11` - Phase 3: security review and fixes

**Type**: Security

**Summary**: Threat model with the status of every finding. Firestore rules now stop the browser writing fields the server trusts:
- roles and PIN state;
- the session allowance flag and compile lock;
- story content;
- storybook lock, finalization (printable PDF URLs), art status and generation state;
- storybook pages and share tokens.

Owner fields are immutable on update, `help-*` docs are admin-only, and `systemConfig` is admin-only except `diagnostics`. 40 rule cases run against the emulator in CI (`npm run test:rules`). On the API side: tokens are accepted from the header only; `storyFriends` applies the persona scope; `my-orders` returns an allowlist; the children routes exclude soft-deleted children. The Mixam webhook now applies updates only for the stored `mixamOrderId`, never moves an order out of a final state, and returns 500 on internal errors. **Requires `firebase deploy --only firestore:rules`.**

**Created files**:
- `docs/architecture/security/threat-model.md`, `tests/firestore-rules/check-rules.mjs`

**Modified files**:
- `firestore.rules`, `.github/workflows/ci.yml`, `package.json`
- `src/lib/server-auth.ts`, `src/lib/auth-utils.ts`
- `src/app/api/storyFriends/route.ts`, `src/app/api/printOrders/my-orders/route.ts`, `src/app/api/children/route.ts`, `src/app/api/children/[childId]/route.ts`, `src/app/api/webhooks/mixam/route.ts`
- `src/app/firestore-test/page.tsx`
- `docs/API.md`, `docs/SCHEMA.md`, `docs/SYSTEM_DESIGN.md`, `docs/architecture/REVIEW_PLAN.md`, `docs/architecture/route-auth-matrix.md`, `docs/architecture/as-is/open-risks.md`

---

#### `#10` - Phase 2: target domain model, pipeline and ADRs

**Type**: Architecture / Documentation

**Summary**: The target model for the rebuild. Story → Manuscript → Book, with length and density as the contract between the words and the look. One leased Job model run server-side by Cloud Tasks. Five creation modes behind one interface. Likeness built from photos, with the canonical portrait wired in. Twelve ADRs, all accepted by the owner: picture books of 12, 16 or 24 story pages; the child picks Form and Style and the parent picks Layout and print; Stripe payment is in scope.

**Created files**:
- `docs/architecture/target/` (README, domain-model, pipeline, creation, `adr/0001`–`0012`)

**Modified files**:
- `docs/architecture/REVIEW_PLAN.md`, `docs/CHANGES.md`

---

#### `#8` - Phase 1: map the system as it is

**Type**: Documentation / Tooling

**Summary**: A read-only map of the system as input to the Phase 2 target model. It has six area maps with file:line citations, plus a cross-cutting glossary, collection ownership, a status audit, a config inventory, a delete list and open risks. It also adds `scripts/export-config.mjs`, which exports curated config (redacting secrets and listing the Storage files it depends on) before any reset of trial data.

**Created files**:
- `docs/architecture/as-is/` (README, glossary, collections, status-audit, config-inventory, delete-list, open-risks, `areas/*.md`)
- `scripts/export-config.mjs`

**Modified files**:
- `docs/architecture/REVIEW_PLAN.md`, `.gitignore`, `docs/CHANGES.md`

---

#### `#9` - Phase 0 follow-up: close three more access holes

**Type**: Security

**Summary**: Found while mapping the system in Phase 1. `/kids/create` exposed `storyWizardFlow` as an unauthenticated server action; it now calls `runKidsWizardStep`, which checks the token, ownership, child and persona scope. Unresolved `$$Name$$` placeholders were looked up across all families; the fallback is now limited to the story owner. `printOrders` writes are admin/server-only, and `printStoryBooks` owners can only create drafts without PDF fields. **Requires `firebase deploy --only firestore:rules`.**

**Created files**:
- `src/app/kids/create/actions.ts`

**Modified files**:
- `src/app/kids/create/page.tsx`, `src/app/admin/characters/page.tsx`
- `src/lib/resolve-placeholders.server.ts`, `src/ai/flows/story-image-flow.ts` and the 10 callers of `resolveEntitiesInText`
- `firestore.rules`, `src/app/firestore-test/page.tsx`
- `docs/SCHEMA.md`, `docs/SYSTEM_DESIGN.md`, `docs/architecture/route-auth-matrix.md`

---

### 2026-10-28

#### `#7` - Phase 0: require auth and ownership on API routes

**Type**: Security

**Summary**: Admin-SDK routes bypass `firestore.rules`, and many story, AI, storybook and print routes either had no auth or didn't check ownership. New ownership guards (`src/lib/route-auth.server.ts`) now require a token and the caller's ownership of the session, story, child, character or print storybook, with admin/writer exempt. Character creation takes owner and child from the session instead of the body. Fail-open owner checks are strict. The Mixam webhook requires a signature, `healthz` logs are admin-only, and postcode lookup and AI warm-up require sign-in. Web clients use `authFetch` to send the ID token to same-origin `/api/` routes only. The orphaned `storybookV2/exemplars` route is removed. CI adds a gitleaks scan of PR commits.

**Created files**:
- `src/lib/route-auth.server.ts`, `src/lib/auth-fetch.ts`
- `src/lib/__tests__/route-auth.test.ts`, `src/lib/__tests__/auth-fetch.test.ts`
- `docs/architecture/route-auth-matrix.md`

**Modified files**:
- 31 route handlers under `src/app/api/` (see the route auth matrix)
- 23 client pages and components switched from `fetch` to `authFetch`
- `src/app/admin/regression/page.tsx` (new `API_ROUTE_AUTH_ANON` test)
- `.github/workflows/ci.yml`, `docs/API.md`, `docs/SYSTEM_DESIGN.md`

**Deleted files**:
- `src/app/api/storybookV2/exemplars/route.ts`

---

#### `#6` - Architecture review plan; branch + PR workflow

**Type**: Process / Documentation

**Summary**: Added the phased architecture review and rebuild plan (`docs/architecture/REVIEW_PLAN.md`). Trial data and installed mobile builds don't need preserving, so it is a rebuild-and-delete plan; curated admin config is exported and re-seeded. `CLAUDE.md` now requires a branch and PR per change instead of pushing to main, and CHANGES entries are keyed by PR number.

**Created files**:
- `docs/architecture/REVIEW_PLAN.md`

**Modified files**:
- `CLAUDE.md`, `docs/CHANGES.md`

---

### 2026-06-12

#### `f54c0b1` - Pagination: scene-continuity fill for pages with no scene at all

**Type**: Bug fix (production) / Reliability

**Summary**: Stability runs after the repair pass showed the residual failure: the model omits a page's whole `imageScene` on 1–2 pages per book even when the rest have scenes — nothing to repair. Added scene-continuity fill (`fillMissingScenes`): a page without a scene inherits the nearest earlier page's location/atmosphere/sceneTag with its own actors (picture books continue locations across pages); leading pages backward-fill from the first scene. Only an entirely scene-less book remains undefined (degenerate → existing retry). 3 new unit tests (437 total).

**Modified files**:
- `src/lib/image-scene-repair.ts`, `src/lib/__tests__/image-scene-repair.test.ts`, `src/ai/flows/story-pagination-flow.ts`

---

#### `c80a9e4` - Pagination: accept-loose + deterministic scene repair (replaces strict-reject + retry)

**Type**: Bug fix (production) / Reliability

**Summary**: Cloud Run logs proved the retry approach insufficient: schema retries fired and exhausted because same-prompt/low-temperature attempts repeat the same mistake (observed misses: invalid sceneTag enum value, missing actors, missing atmosphere — all mechanically repairable). Replaced strict-reject with accept-loose + repair: the generation schema is now fully optional-field (still steers constrained decoding), and each scene is deterministically repaired in code (`src/lib/image-scene-repair.ts`: coerce bad sceneTags via indoor/outdoor/day/night keywords, default actors from the page's actor list, default atmosphere from sceneTag; scenes with no usable location info become undefined for the image flow's no-scene fallback). Retries remain only for degenerate responses, with temperature escalation (0.3 → 0.7 → 0.9) to decorrelate attempts. 10 new unit tests.

**Created files**:
- `src/lib/image-scene-repair.ts`, `src/lib/__tests__/image-scene-repair.test.ts`

**Modified files**:
- `src/ai/flows/story-pagination-flow.ts`

---

#### `b5875cb` - Pagination: retry semantic misses too (text page without imageScene)

**Type**: Bug fix (production)

**Summary**: Stability testing (3x live runs) caught the remaining hole: `imageScene` is `.optional()` per page, so a response where a text page omits it entirely passes Genkit's schema and skips the retry. The retry loop now also enforces the semantic invariant — every non-empty text page must carry a valid `imageScene.sceneTag` — retrying up to the same 3-attempt cap.

**Modified files**:
- `src/ai/flows/story-pagination-flow.ts`

---

#### `38f7852` - Pagination: retry on structured-output schema misses

**Type**: Bug fix (production)

**Summary**: Third fix in the overnight System Tests chain. gemini-2.5-flash stochastically omits required imageScene fields (observed: `sceneTag` on one page), and Genkit rejects the entire response — collapsing pagination to the fallback. Schema-validation failures are now retried up to 3 attempts (fresh generation usually succeeds); all other errors propagate immediately as before.

**Modified files**:
- `src/ai/flows/story-pagination-flow.ts`

---

#### `d7ab7e3` - Pagination resilience: optional atmosphere with sceneTag-derived default

**Type**: Bug fix (production)

**Summary**: Second half of the overnight System Tests fix. After the model bump, `gemini-2.5-flash` responded but Genkit rejected the entire response when any single page omitted the required `atmosphere` field — collapsing all pagination to the sentence-chunking fallback (no sceneTags, no locationRegistry). Made `atmosphere` optional at the AI schema layer and defaulted it from `sceneTag` post-hoc, so one missing decorative field can no longer destroy the structured pagination.

**Modified files**:
- `src/ai/flows/story-pagination-flow.ts`

---

#### `29354ae` - Fix story pagination calling retired gemini-2.0-flash

**Type**: Bug fix (production)

**Summary**: The daily System Tests run (unmasked by yesterday's secret fix) failed on pagination assertions. Root cause from production `aiFlowLogs`: `storyPaginationFlow` hardcoded `googleai/gemini-2.0-flash`, which Google has retired (404 "no longer available"). Every AI pagination call failed and fell back silently to sentence chunking — pages had no `imageScene`/`sceneTag` and no `locationRegistry`, degrading real users' book layout and downstream image generation, with only a console.warn. Bumped to `googleai/gemini-2.5-flash` (the tier every other text flow already uses); repo and Firestore config scans confirm no other retired-model references. Resolves dev todo `RrUyDZfCYz7UOusnCPIM`.

**Modified files**:
- `src/ai/flows/story-pagination-flow.ts`

---

### 2026-06-11

#### `5195f84` - Merge Sprint W4-A: server-side persona cookie + PIN guard hardening

**Type**: Security / Feature

**Summary**: A child persona now has server-side meaning. Signed httpOnly persona cookie (`storypic.persona`, HMAC-SHA256, 30-day device-level lifetime) set fire-and-forget whenever a persona is entered or switched — zero new UI friction (owner decision: sibling switching stays ungated). All story/book write/generation chokepoints enforce persona scope fail-open: a valid cookie whose childId mismatches the request → 403 `PERSONA_SCOPE_MISMATCH`; cookie absent/invalid → exact legacy behaviour (mobile + API clients unaffected); admin/writer exempt. Entitlement consume sites are now persona-consistent by construction.

**Defects closed**:
- Kids-setup `pin === '1234'` offline backdoor removed; both its PIN paths repointed from the nonexistent `/api/user/verify-pin` to the real `/api/parent/verify-pin` (correct PIN previously 404-rejected)
- `POST /api/parent/verify-pin`: transactional lockout — 5 consecutive failures → 5-minute 429 (`users.pinFailedAttempts`/`pinLockedUntil`); timing-safe failure path
- Parent-guard reload-grace bug fixed (modal deferred until sessionStorage hydration); probe baseline entry removed; new blocking e2e `e2e/pin-guard.spec.ts`

**Verification**: typecheck, build, 424 vitest, full e2e 24/24 (funnel drives kids generation through the live persona cookie).

**Created files**: `src/lib/persona.ts`, `src/lib/persona.server.ts`, `src/lib/persona-client.ts`, `src/app/api/persona/route.ts`, `src/lib/pin-lockout.ts`, `src/lib/verify-pin-client.ts`, `src/hooks/parent-guard-logic.ts`, `e2e/pin-guard.spec.ts`

---


#### `4ca2372` - Probe baseline: mark PIN-reload finding as known/triaged

**Type**: Testing

**Summary**: Ran the naive-parent UX probe on `19abab8` (post-deploy): 7/7 W1-C regression checks PASS, 3/3 persona goals succeeded at expert-optimal action counts, one finding — the already-filed PIN-guard hard-reload bug. Moved that finding into `e2e/probe/baseline-findings.json` so nightly probe reports only flag genuinely new friction.

**Modified files**:
- `e2e/probe/baseline-findings.json`

---

#### `65e3b8a` - Merge Wave 3: four parallel lanes (security, W3-A/B/C)

**Type**: Security / Feature / Ops / Infrastructure

**Summary**: Merged four parallel worktree lanes (order: security `ca4d5a8` → W3-A `fbccfba` → W3-B `f56c1b6` → W3-C `0556051`). Verified on the merged result: typecheck, production build, 397 vitest tests, full e2e suite 20/20.

**Security lane (track/reliability)**:
- `POST /api/storybookV2/images` and `/pages` now require auth + `story.parentUid` ownership (previously unauthenticated and cost-bearing); all web callers attach ID tokens; mobile client already did (no APK rebuild)
- Fixed `requireParentOrAdminUser` 403ing genuine parents: custom claims are never provisioned, so ~15 parent routes rejected real parent tokens — profile-doc fallback added for `isParent` only (isAdmin/isWriter stay token-claim-gated)

**W3-A — Admin ops dashboard (track/ops)**:
- `/admin/ops`: DAU/MAU + funnel via cached PostHog query module (honest "not yet enabled" state while gated); generation error rate + print-order conversion from bounded operational queries
- Health checks (art pending, orders un-reviewed, error-rate spike) with systemConfig thresholds + 6h alert dedup via `notifyMaintenanceError`; failure summaries in print-orders/sessions lists; Mixam webhooks stamp `adminNextAction` (conservative, never auto-confirm)

**W3-B — Deployment machinery (track/infra), fully opt-in**:
- Build-once release pipeline (workflow_dispatch), dry-run-default deploy/canary/rollback scripts, Remote Config feature flags with systemConfig fallback, `GET /api/health` + `GET /api/flags`
- Nothing changes on push to main until the owner runs `docs/DEPLOYMENT.md` §3 (E1–E7); legacy `cloudbuild.yaml` identified as stale/dangerous (E1)

**W3-C — Feedback & order transparency (track/ux)**:
- Rating + NPS prompts (book first view, order placed) with cross-device suppression; consent-based testimonial capture; new `feedback` collection
- Server-derived order timeline + config-driven turnaround estimate on parent orders/confirmation; issue reports become tracked `tickets` with parent-visible status
- Fixed `GET /api/printOrders/my-orders` legacy-field query that returned no orders

---

#### `db575be` - Merge Wave 2: three parallel worktree sprints (W2-A/B/C)

**Type**: Feature / UX / Testing

**Summary**: Merged the three Wave-2 sprints developed in parallel worktrees (merge order A→C→B: `465b737`, `7e1cfb1`, `9520627`). Verified on the merged result: typecheck, production build, 279 vitest tests, and the full e2e suite (20/20, including the blocking funnel gate). Six follow-up dev todos filed across the wave; SPRINTS.md rollup updated.

**W2-A — Productionised naive-agent UX probe (track/ops)**:
- Persona harness (impatient/first-time/returning-child with action/time budgets, perception-constrained driver), expert-baseline scoring, codable findings JSON + PM markdown report
- `npm run probe` + nightly report-only GitHub Actions workflow; PostHog concordance stub on canonical event names
- W1-C exit criterion discharged: 7/7 original probe findings PASS; deliberate-bug catch verified; surfaced the PIN-reload bug

**W2-B — First-run onboarding (track/ux)**:
- Server-derived "create your first book" checklist (`GET/POST /api/user/onboarding`, `users.onboardingState`) on home + /parent; non-modal, dismissible, asserted by the funnel spec
- Auto-triggered first-use tips reusing the help-wizard infra; deeper empty states on characters/storybook lists
- Time-to-first-book: analytics events + durable `signupAtMs`/`firstBookAtMs`/`timeToFirstBookMs`

**W2-C — Parent storybook view & ordering flow (track/ux-parent)**:
- Shared `BookPageSpread` renderer: kids reader and the new simplified `ParentBookView` use the same presentation; per-page Edit (text/picture prompt/repaint) via new authenticated `POST /api/storybookV2/pageEdit`; text edits become canonical and reset stale narration
- `/storybook/[bookId]` restructured into clean-up (Step 1) and print/share (Step 2); dead `PrintOrderDialog` removed
- Server-enforced degraded-order gate (409 + explicit confirmation + audit snapshot); `saveAddress` at checkout; `artStatus` rollups on storybook list/detail APIs
- Surfaced pre-existing unauthenticated cost-bearing `images`/`pages` routes (security todo filed)

---

#### `a826983` - Merge Wave 1: three parallel worktree sprints (W1-A/B/C)

**Type**: Feature / Reliability / Testing / Security

**Summary**: Merged the three Wave-1 sprints developed in parallel worktrees (merge order A→B→C: `ef39433`, `333b6b6`, `5fe98a4`). Verified on the merged result: typecheck, production build, and 245 vitest tests green. Four follow-up dev todos filed; SPRINTS.md rollup updated.

**W1-A — Generation reliability (track/reliability)**:
- Degraded-book status contract: `artStatus`, `deriveStorybookArtStatus`, `isViewable`/`isOrderable` (`src/lib/storybook-status.ts`, types)
- Flow-result errors mapped to user-safe messages across 20 flows; user-safe `lastErrorMessage` doc fields; raw errors stay in logs only
- Distributed circuit breaker in `systemConfig/circuitBreakers` (transactional, 5s cache, fail-open) + `withProviderReliability` wrapper; `withRetry` adoption in wizard/avatar-animation/image flows
- Graceful degradation: partial-art books viewable/orderable, recovery detection + one-time toast; kid-safe `/kids/*` error/empty/loading states; server-authoritative "Question N of 4" wizard progress

**W1-B — E2E + security tail (track/ops)**:
- Blocking funnel E2E gate (signup → child → story → storybookV2 generation) on emulator + TEST_MODE, desktop+mobile, 3× deterministic; fixed the old silently-failing CI e2e job
- Report-only axe a11y, visual regression, and Lighthouse CWV-budget jobs with documented promotion criteria (`docs/testing/e2e.md`)
- `crypto.timingSafeEqual` for internal-secret comparison (`src/lib/internal-secret.ts`)

**W1-C — UX probe findings (track/ux)**:
- Signup no longer seeds "My First Child"; placeholders and soft-deleted profiles excluded from story casts server-side (also fixed deleted siblings leaking into prompts)
- Kids-generator presentation layer: model jargon hidden, one "Recommended for first-timers" badge, public route no longer leaks AI prompts/model config
- Fresh-PIN grace after signup; smoke-verified the three `0efa328` high-severity fixes (all PASS)

---

#### `54b4d90` - Reconcile the two SPRINTS.md files into one source of truth

**Type**: Documentation / Planning

**Summary**: Merged the GTM program definition (`docs/SPRINTS.md`) and the worktree execution roadmap (root `SPRINTS.md`) into a single root `SPRINTS.md`: the authoritative done/outstanding status rollup, program rationale, locked decisions, cross-cutting review rules, and per-sprint technical detail (approach, files, Tests/DoD from the program write-ups) now sit alongside the wave/worktree execution plan. The outstanding list is mapped item-by-item to execution sprints (W1-A … W3-C, WG-1/WG-2). `docs/SPRINTS.md` is now a pointer stub directing all status updates to the root file, preserving links to the detailed plans under `docs/sprints/`.

**Modified files**:
- `SPRINTS.md` — consolidated program + execution roadmap
- `docs/SPRINTS.md` — reduced to pointer stub

---

#### `c252803` - SPRINTS.md: cite devTodo ID for parent storybook view sprint

**Type**: Documentation

**Summary**: Filed devTodo `iOErHwHgj7H0KLU4UzOp` (simplified parent storybook view aligned with child's view + per-page prompt/text edit and image regeneration) and cited it in Sprint W2-C.

**Modified files**:
- `SPRINTS.md`

---

#### `bad8564` - Add root SPRINTS.md: worktree-parallelised execution roadmap

**Type**: Planning / Documentation

**Summary**: Added a root `SPRINTS.md` that layers a worktree-parallelised execution plan over the authoritative GTM program in `docs/SPRINTS.md`. Reconciled against the program's done/outstanding rollup (measurement spine, catalog, entitlement enforcement, high-severity UX fixes and the reliability slice are already complete; Stripe is owner-deferred) and against the open `devTodos` items, including the non-GTM ones (deployment strategy, parent flow polish, incremental loading, Mixam webhooks, simplified parent storybook view with per-page editing).

**Changes**:
- New `SPRINTS.md`: three waves of parallel worktree tracks (Ops/Testing, Reliability, UX) with goals, deliverables, exit criteria, dev-todo ID traceability, merge-order rules, owner-gated items, and backlog

**Created files**:
- `SPRINTS.md`

---

### 2026-06-06

#### `73735cc` — Generation reliability: stop interactive routes leaking raw errors

**Type**: Reliability (Sprint 5 slice — user-safe error messaging)

**Summary**: Extended the "no raw API/model string ever reaches a child/parent" guarantee from the
`storybookV2/*` routes to **every interactive generation route**. Each catch block now returns
`toUserSafeMessage(err)` (kid-safe copy) while the raw error stays in the logs for operators.
Controlled auth/validation messages are unchanged. Typecheck + build green; 194 tests pass (+7).

- **Routes mapped** (`src/app/api/*/route.ts`): `tts`, `storyWizard`, `storyFriends`, `storyArc`,
  `storyEnding`, `storyBeat`, `gemini3`, `gemini4`, `warmupReply`, `storyCompile`. Removed the
  `API /X route error: <raw>` and `e.message` client leaks; added raw `console.error` logging where a
  route previously only returned the error.
- **Tests**: extended `ai-error-map.test.ts` with realistic interactive-route exceptions (ElevenLabs
  429 with a key, Gemini DEADLINE_EXCEEDED, ECONNRESET, PERMISSION_DENIED, SAFETY block, stack
  traces) asserting each maps to a known safe message and leaks no secrets/paths/internal tokens.
- **Docs**: SYSTEM_DESIGN (Error Handling), SPRINTS (generation-reliability slice).
- **Remaining**: map *flow-result* error messages too, graceful degradation UI + kid-safe empty
  states, broader `withRetry` adoption, systemConfig-backed breaker.

**Modified**: `src/app/api/{tts,storyWizard,storyFriends,storyArc,storyEnding,storyBeat,gemini3,gemini4,warmupReply,storyCompile}/route.ts`,
`src/lib/__tests__/ai-error-map.test.ts`, `docs/{SYSTEM_DESIGN,SPRINTS}.md`.

---

#### `2fdb691` — Surface entitlements in the UI (remaining counts)

**Type**: Feature (entitlements UX — makes the now-live enforcement visible)

**Summary**: Enforcement was live but invisible — users hit a `402` with no warning. Added a
read-only remaining-counts roll-up and surfaced it in both the parent app and the kids create
screen, so "how many stories/storybooks are left" is visible before the limit is reached.
Typecheck + build green; 187 tests pass (+2).

- **Server**: `remainingForScope` pure helper (child pool + family pool) in
  `src/lib/entitlements/check.ts`; `summarizeEntitlements` (read-only, free-tier-seeded in memory) in
  `ledger.server.ts`; new `EntitlementSummary` type; `GET /api/entitlements/summary[?childId=]`
  (server-first, child-ownership-verified).
- **Client**: `src/components/entitlements/entitlement-summary.tsx` — `useEntitlementSummary` hook +
  `EntitlementSummaryCard` ("Your plan" card on the parent overview) + `StoriesLeftBadge`
  ("N stories left" on the kids create generator screen). Both stay silent on error/loading
  (supplementary info, never a blocker).
- **Tests**: `summarizeEntitlements` coverage (free-tier roll-up; child+family sum) in
  `ledger.server.test.ts`.
- **Docs**: API (new endpoint), SYSTEM_DESIGN.

**Created**: `src/app/api/entitlements/summary/route.ts`,
`src/components/entitlements/entitlement-summary.tsx`.
**Modified**: `src/lib/entitlements/check.ts`, `src/lib/entitlements/ledger.server.ts`,
`src/lib/types.ts`, `src/app/parent/page.tsx`, `src/app/kids/create/page.tsx`,
`src/lib/entitlements/__tests__/ledger.server.test.ts`, `docs/{API,SYSTEM_DESIGN}.md`.

---

#### `8df5ccf` — Finish story_allowance enforcement: all flows + consume-on-completion

**Type**: Feature (entitlement enforcement — GTM outstanding item #1, continued)

**Summary**: Closed the gaps left by the first enforcement pass. `story_allowance` is now enforced
for **every** story flow (kids + the six parent `/story/start/*` flows) at the shared server
completion chokepoint, and switched to **consume-on-completion** so abandoned creates no longer burn
quota. `print_credit` enforcement is explicitly deferred (no grant path yet — would block all
orders). Typecheck + build green; 185 tests pass.

- **Completion chokepoint** (`src/app/api/storyCompile/route.ts`): every flow finishes a story here,
  so it now (a) **pre-flight blocks** with `402` when the family is at its `story_allowance` limit
  (no story doc produced → whole funnel blocked) and (b) **consumes one `story_allowance` on
  success**, idempotent via a `storyAllowanceConsumed` flag (retry/timeout-safe), non-blocking on
  ledger error. This replaces the kids-only consume-at-start and covers parent flows for free.
- **Start gate → non-consuming check**: renamed `POST /api/entitlements/consume` →
  `POST /api/entitlements/check` (reads only; `checkEntitlement`). `kids/create` calls it for an
  early, friendly block before the wizard; fails *open* on transport errors (enforcement still holds
  at compile).
- **`print_credit` deferred**: documented rationale — the free tier grants none and no purchase flow
  grants it yet, so enforcing now would reject every print order. Lands with the Stripe/grant sprint.
- **Docs**: API, SYSTEM_DESIGN, PRODUCTS, SPRINTS.

**Created**: (route moved) `src/app/api/entitlements/check/route.ts`.
**Modified**: `src/app/api/storyCompile/route.ts`, `src/app/kids/create/page.tsx`,
`docs/{API,SYSTEM_DESIGN,PRODUCTS,SPRINTS}.md`.
**Removed**: `src/app/api/entitlements/consume/route.ts` (renamed to `check`).

---

#### `afa4492` — Wire entitlement enforcement into story + storybook creation

**Type**: Feature (entitlement enforcement — GTM outstanding item #1, partial)

**Summary**: Made the entitlement ledger actually take effect at creation time. Pre-flight
quota/credit checks now gate story and storybook creation, with the authoritative decrement wrapped
in a Firestore transaction so concurrent creates cannot double-spend. Free tier is seeded on first
use. Typecheck clean; 185 tests pass (+6).

- **Server helpers** (`src/lib/entitlements/ledger.server.ts`): `consumeEntitlement` — atomic
  check-and-decrement inside `runTransaction` (seeds free tier on first use, persists seeding even on
  denial); `checkEntitlement` — read-only pre-flight that treats a missing ledger as free-tier-seeded
  in memory.
- **Story creation** (`src/app/kids/create/page.tsx` + new `src/app/api/entitlements/consume/route.ts`):
  the client SDK creates `storySessions`, so a dedicated server gate (allowlisted to `story_allowance`,
  verifies child ownership) is called pre-flight in both the generator and wizard paths. A `402`
  surfaces kid-friendly copy; the gate fails *open* on unexpected/transport errors.
- **Storybook creation** (`src/app/api/storybookV2/create/route.ts`): consumes `storybook_allowance`
  after validation and immediately before the create; `402` (`code: ENTITLEMENT_LIMIT`) at the limit.
- **Tests**: `src/lib/entitlements/__tests__/ledger.server.test.ts` (Firestore-double mock) covering
  seed-and-consume, denial without write, partial decrement, child-first scope, and read-only check.
- **Docs**: `API.md` (new route + storybookV2 402), `SYSTEM_DESIGN.md`, `PRODUCTS.md`, `SPRINTS.md`.
- **Remaining**: `print_credit` at print time, parent-app story entry points, consume-on-completion
  option, and fail-open-on-error hardening.

**Created**: `src/app/api/entitlements/consume/route.ts`,
`src/lib/entitlements/__tests__/ledger.server.test.ts`.
**Modified**: `src/lib/entitlements/ledger.server.ts`, `src/app/api/storybookV2/create/route.ts`,
`src/app/kids/create/page.tsx`, `docs/{API,SYSTEM_DESIGN,PRODUCTS,SPRINTS}.md`.

---

#### `424e7fc` — Parallel streams: usability fixes, 3A test foundation, generation reliability, entitlement ledger

**Type**: Feature (4 parallel worktree streams, merged)

**Summary**: Four independent, file-disjoint streams built in parallel and merged. Integrated: 0
typecheck errors, 179 tests pass, build green. Risk-controlled — new behaviour is behind flags or
unwired; the one user-facing change is the 3 usability fixes.

- **Stream A — usability fixes** (3 high probe findings): "End Tour" returns home (not /signup);
  "Play as <child>" button on child cards; "Switch child" nav control. Files: `header.tsx`,
  `parent/children/page.tsx`, `help-wizard.tsx`.
- **Stream B — Sprint 3A infra**: emulator-aware Firebase config (`NEXT_PUBLIC_FIREBASE_USE_EMULATOR`
  + host/port vars; default unchanged), `playwright.config.ts` + `e2e/` smoke spec, report-only CI
  `e2e` job, `firebase.json` emulators block.
- **Stream C — TEST_MODE seam + generation reliability**: `src/lib/test-mode.ts` (deterministic
  fixtures, default off), `ai-retry.ts` (backoff+jitter, error classifier, circuit-breaker),
  `ai-error-map.ts` (raw→user-safe); storybookV2 routes no longer leak raw errors. +62 tests.
- **Stream D — entitlement ledger model**: `entitlementLedgers` collection + `src/lib/entitlements/`
  (grant/check/consume with scope resolution + free-tier) + admin-only rules. Model only; enforcement
  not yet wired. +28 tests.

**Docs**: SCHEMA (`entitlementLedgers`), SYSTEM_DESIGN (reliability/TEST_MODE/entitlements), SPRINTS
(Program status). **Follow-ups**: wire entitlement enforcement; build funnel E2E specs; finish graceful
degradation. **Post-deploy**: smoke the generation pipeline (Stream C touched live routes) + eyeball the
usability fixes.

**Key files**: `src/lib/{test-mode,ai-retry,ai-error-map}.ts`, `src/lib/entitlements/**`,
`src/app/api/storybookV2/**`, `src/ai/flows/**`, `src/firebase/{config,index}.ts`, `playwright.config.ts`,
`e2e/**`, `firestore.rules`, `src/components/header.tsx`, `src/app/parent/children/page.tsx`.

---

### 2026-06-06

#### `21287bc` — Sprint 3 UX testing: plan v2 + validated naive-agent probe POC

**Type**: Docs + Tooling (no app code change)

**Summary**: Planned the end-to-end UX testing framework and proved the novel "naive-agent usability
probe" works against the live app. No product code changed; analytics/app unaffected.

- **Naive-agent probe POC**: `tools/probe/server.mjs` — a constrained Playwright driver exposing only
  accessibility-tree + screenshot perception and label-based actions (no DOM/test-ids). A
  knowledge-isolated agent drove the live app end-to-end and surfaced real, codable friction.
- **Findings**: `docs/usability/UX-PROBE-FINDINGS-2026-06-05.md` — 7 issues (3 high), filed as
  `usability` dev-todos (e.g. "End Tour → /signup", no "play as child" control, hidden child switching).
- **Sprint 3 plan v2**: `docs/sprints/SPRINT-03-UX-TESTING.md` — incorporates a five-lens review; split
  into 3A (Firebase Emulator + TEST_MODE seam + deterministic Playwright E2E + a11y/Lighthouse/visual)
  and 3B (productionised probe: expert baseline, mechanical personas, codable fix-records, PostHog
  concordance, PM report).
- **Tooling**: added `playwright` devDependency; `tools/probe/cleanup-probe-account.mjs` (targeted
  test-account cleanup via ADC).

**Key files**: `tools/probe/*`, `docs/usability/UX-PROBE-FINDINGS-2026-06-05.md`,
`docs/sprints/SPRINT-03-UX-TESTING.md`, `package.json`.

---

### 2026-06-05

#### `82e6ed1` — Commercial catalog: products, prices & entitlement components (payment-agnostic)

**Type**: Feature

**Summary**: A payment-agnostic commercial catalog letting a product manager assemble purchasable
products ("SKUs") from a fixed set of entitlement components — printed books, family/child
subscriptions, free tiers with story/storybook limits. No money moves yet (Stripe is a later sprint;
`prices.externalPriceId` is the reserved hook).

- **Model** (`src/lib/types.ts`): `Product`, `Price`, `ProductGrant`, `CatalogEntry` + entitlement types.
- **Components** (`src/lib/catalog/entitlement-components.ts`): code-defined `print_credit`, `story_allowance`, `storybook_allowance`.
- **Validation** (`src/lib/catalog/validate.ts`): `validateProduct`/`validatePrice`/`formatPrice` + 16 unit tests.
- **Collections**: `products`, `prices` (Firestore rules: read authenticated, write admin-only).
- **API**: `/api/admin/products` + `/api/admin/prices` (admin CRUD, server-validated, server-authoritative pricing); `/api/catalog` (active products+prices assembled server-side).
- **Admin UI**: `/admin/products` — assemble components, set scope/kind/interval, attach prices, activate. Linked from the admin dashboard.
- **Docs**: `docs/PRODUCTS.md` (design), SCHEMA/API/SYSTEM_DESIGN updated.

**Deferred** (documented): entitlement ledger + enforcement; gifting/redeemable print tokens; Stripe.

**Key files**: `src/lib/catalog/**`, `src/app/api/admin/{products,prices}/route.ts`, `src/app/api/catalog/route.ts`, `src/app/admin/products/page.tsx`, `firestore.rules`, `docs/PRODUCTS.md`.

---

### 2026-06-05

#### `8f11ad4` — GTM Sprint 1 complete: funnel instrumentation, kids telemetry, consent, error boundaries

**Type**: Feature

**Summary**: Completes the Sprint 1 measurement spine (engineering). Analytics remains **disabled by
default** and now additionally gated on parent consent.

- **Pre-init event buffer**: valid `track()` calls fired before the sink attaches (e.g. `login.completed`) are buffered and flushed within a 30s window on init — fixes the dropped top-of-funnel observed in the live smoke test.
- **Funnel events**: added wizard `story.started`, `story.completed`, `storybook.generation_started`, `storybook.art_ready`, parent `child.created` (new `EntityEditor.onCreated` callback), and `generation.failed`.
- **Kids telemetry** (content-free): `kids.answer_selected`, `kids.beat_progressed`, `generation.duration`.
- **Attribution**: first-touch utm/referrer cookie (`src/lib/analytics/attribution.ts`) attached to `signup.completed`.
- **Error boundaries**: `app/global-error.tsx`, `app/error.tsx`, `app/kids/error.tsx` (kid-friendly) reporting via `captureException` (shared `ErrorFallback`).
- **Consent**: `src/lib/analytics/consent.ts` + parent-facing `ConsentBanner`; analytics now requires admin-enable AND parent consent.
- **TTL**: `expireAt` (90d) on session-event writes + documented Firestore TTL policy.
- 73 unit tests (added pre-init buffer coverage).

**Key files**: `src/lib/analytics/{index,attribution,consent}.ts`, `src/components/analytics/{consent-banner,error-fallback}.tsx`, `src/app/{error,global-error}.tsx`, `src/app/kids/error.tsx`, `src/components/shared/EntityEditor.tsx`, `src/lib/session-events*.ts`, `src/app/kids/create/**`, `src/app/{signup,parent/children}/page.tsx`.

---

### 2026-06-05

#### `43360ce` — GTM Sprint 1 (measurement spine): PostHog analytics foundation + security remediation

**Type**: Feature + Security

**Summary**: First increment of the go-to-market sprint program. Adds a privacy-first product-analytics
foundation (PostHog, EU region — analytics + RUM + error tracking, one vendor) and removes committed
credentials from the working tree. Analytics ships **disabled by default**.

**Analytics**
- New vendor-agnostic core `src/lib/analytics/` (`events.ts`, `index.ts`, `posthog-sink.ts`) with a
  no-PII guard, runtime kill-switch, Do-Not-Track, identify-on-uid+role-only, and a fixed event taxonomy.
- `PostHogAnalyticsProvider` (`src/components/analytics/`) wired into `src/app/providers.tsx`; PostHog
  only initialises when enabled. Includes PostHog Error Tracking (`capture_exceptions` + `captureException`).
- `enableAnalytics` kill-switch added to `systemConfig/diagnostics` (default false) + admin toggle.
- Funnel events wired: `signup.completed`, `login.completed`, `child.created` (signup), `story.started`,
  `storybook.generation_started`, `storybook.art_ready`.
- 18 unit tests for the analytics core (no-PII contract, kill-switch, DNT, taxonomy, captureException).

**Security remediation**
- Untracked `serviceAccount.json` (leaked key already rotated/deleted in GCP) + added secret patterns to
  `.gitignore`; redacted `INTERNAL_API_SECRET` from `CLAUDE.md` (rotated to v2 in Secret Manager).
- Added `docs/SECURITY_REMEDIATION.md`. Remaining: optional git-history scrub (both secrets already dead).

**Docs**: `docs/SPRINTS.md`, `docs/sprints/SPRINT-01-MEASUREMENT-SPINE.md`, SYSTEM_DESIGN + SCHEMA updates.

**Other**: excluded stray `studio/` duplicate from `tsconfig.json` (was breaking build/typecheck).

**Key files**: `src/lib/analytics/*`, `src/components/analytics/posthog-provider.tsx`, `src/app/providers.tsx`,
`src/hooks/use-diagnostics.tsx`, `src/app/admin/page.tsx`, `src/lib/types.ts`, `apphosting.yaml`,
`src/app/{login,signup}/page.tsx`, `src/app/kids/create/**`, `.gitignore`, `CLAUDE.md`, `tsconfig.json`.

---

### 2026-06-01

#### `054264d` - Mount FAL_KEY secret in apphosting.yaml

**Type**: Configuration

**Summary**: Adds `FAL_KEY` to `apphosting.yaml` so Firebase App Hosting exposes the secret at runtime, enabling the fal.ai Kling image-to-video animation path in `avatar-animation-flow.ts`.

**Modified files**:
- `apphosting.yaml`

---

#### `162ca00` - Add fal.ai Kling as primary animation path; Veo kept as secondary

**Type**: Feature / Bug Fix

**Summary**: Veo 2 via Google AI REST returns 404 on the current API key. Added fal.ai Kling v1.6 image-to-video as the primary animation generator. When `FAL_KEY` is set in the environment, it calls `queue.fal.run/fal-ai/kling-video/v1.6/standard/image-to-video`, passing the Firebase Storage URL directly and polling for a real MP4 video. Veo remains as a secondary path (skipped when `FAL_KEY` is present). Static dance-pose image stays as final fallback. No new npm dependencies — uses the existing Gaxios client.

**Modified files**:
- `src/ai/flows/avatar-animation-flow.ts`
- `src/app/parent/children/page.tsx` — debug logging updated

---

#### `66cdbfb` - Switch avatar animation to direct Google AI REST API for Veo 2

**Type**: Bug Fix

**Summary**: The animation generator was producing a "bouncing static image" instead of a real video. Two root causes: (1) the old code used `ai.generate()` via the Genkit Vertex AI plugin and then accessed `(veoResult as any).operation` — an undocumented internal property that was `undefined`, so the polling loop never ran and execution fell through silently to the static image fallback; (2) `GOOGLE_CLOUD_PROJECT` may not be set, gating Veo entirely.

New implementation calls `generativelanguage.googleapis.com/v1beta/models/veo-2.0-generate-exp:predictLongRunning` directly via Gaxios using the existing `GEMINI_API_KEY`. Polls the returned operation name properly. Falls back to static dance-pose image if Veo is unavailable or returns an error (with error details now captured in `debugInfo.veoError`).

**Modified files**:
- `src/ai/flows/avatar-animation-flow.ts`

---

#### `4ce6b06` - Replace storybooks page with children list + per-child detail pages

**Type**: Feature / Performance

**Summary**:

`/parent/storybooks` now shows a responsive children grid. Tapping a child navigates to `/parent/storybooks/[childId]`, which loads only that child's books.

**Firestore optimisations on the per-child page**:
- New `?childId=` param on `GET /api/parent/storybooks` triggers a single-document child read instead of a full collection scan across all children.
- `childrenMap` contains one entry, so storybook subcollection reads fire only for that child's stories — not every story the parent owns.
- Storybooks whose `thumbnailUrl` is already cached on the doc display immediately on first render; only new books (no cached URL) trigger the slower page subcollection fetch.

**State simplification**: Per-child page uses a flat `storybooks[]` array instead of the nested `childrenWithStorybooks[]` structure, making all state updates (delete, undo, thumbnail merge, PDF update) straightforward `prev.map(...)` calls with no child-level iteration.

**Modified files**:
- `src/app/parent/storybooks/page.tsx` — rewritten as lightweight children grid
- `src/app/parent/storybooks/[childId]/page.tsx` — new per-child storybooks page
- `src/app/api/parent/storybooks/route.ts` — added `?childId=` filter

---

### 2026-05-31

#### `cd7e3de` - Fix observing characters dropped from pages; reorder beat prompt for prefix caching

**Type**: Bug Fix / Performance

**Summary**:

*Pagination actors instruction*: The `actors` field was described as "actor IDs that appear on that page", which the model interpreted as the active subject only. Characters who were watching, observing, or reacting were silently dropped, causing them to be absent from illustrations. Updated to explicitly include all physically present characters — including observers — with specific reaction descriptions rather than vague placeholders.

*Beat prompt prefix caching*: NARRATIVE GUIDANCE was placed after CURRENT BEAT in the system prompt, limiting Gemini's auto-cached prefix to ~800 tokens (below the 1024-token threshold). Moved NARRATIVE GUIDANCE before CURRENT BEAT so the stable prefix spans ~1500 tokens across all 8 beats of a session, enabling Gemini 2.5 Flash's automatic prefix cache.

**Modified files**:
- `src/ai/flows/story-pagination-flow.ts` — actors inclusion instruction
- `src/lib/prompt-builders/story-beat-prompt-builder.ts` — section ordering

---

#### `cc362bd` - Fix beat conversation duplicates and pagination minimum contradiction

**Type**: Bug Fix / Efficiency

**Summary**:

*storyBeatFlow*: `beat_options` messages ("What happens next?") were being passed to the AI as conversation history. They are UI-only Firestore state — the child's selection is already carried by the `child_choice` user message that follows. Including them caused consecutive model turns (invalid for Gemini) and wasted tokens, with each message appearing twice.

*buildPageCountInstruction*: The minimum page count (e.g. 24 for case/hardcover binding) was expressed as "MINIMUM: At least N pages required," directly contradicting the "do not add content" pagination rule. The minimum is a print constraint satisfied by code-level blank-page padding, not by the AI stretching story content. Maximum remains a hard AI-enforced ceiling. Tests updated.

**Changes**:
- `src/ai/flows/story-beat-flow.ts` (MODIFIED): Filter `beat_options` from `conversationMessages` before passing to AI
- `src/lib/print-constraints.ts` (MODIFIED): `buildPageCountInstruction` — max is hard ceiling, min becomes a blank-page padding note
- `src/lib/__tests__/print-constraints.test.ts` (MODIFIED): Updated test expectations to match new semantics

---

#### `55f6daf` - Guarantee main child appears on front and back covers

**Type**: Bug Fix

**Summary**: The main child was missing from both cover illustrations because `allActors` was built from `otherActorIds` (supporting cast only) — the main child was loaded separately but never included. The AI art director therefore designed covers with only the supporting cast.

Three-layer fix:
1. `coverActors = [child, ...allActors]` — child now fed into both cover AI calls
2. Front cover: child added to `requiredActors` unconditionally (alongside title-named characters); hard fallback inserts them if the AI still omits them
3. Back cover: `mainChildId` parameter + `REQUIRED ACTOR` prompt section + hard fallback insertion

**Changes**:
- `src/ai/flows/story-page-flow.ts` (MODIFIED): `coverActors` includes main child; `generateCoverImageScene` and `generateBackCoverImageScene` both accept `mainChildId` and enforce child presence in prompt and post-processing

---

#### `e73746f` - Guarantee title-named characters appear on the front cover

**Type**: Bug Fix

**Summary**: If a character's display name appears in the story title (e.g. "Kiko and the Magical Forest"), they are now guaranteed to appear on the front cover. Two-layer enforcement: (1) a `REQUIRED ACTORS` section is injected into the art-director prompt; (2) after the AI responds, any title actor still missing from the validated actors array is inserted with a generic cover-appropriate action as a hard fallback.

**Changes**:
- `src/ai/flows/story-page-flow.ts` (MODIFIED): `generateCoverImageScene()` — detect title actors, inject required-actors section into prompt, post-process to re-insert any missing title actors

---

#### `d839f4d` - Add TTS capability map; drive audio-tag stripping from model capabilities

**Type**: Refactor / Robustness

**Summary**: Replaces the hardcoded `apiVersion === 'v3'` branch in `replacePlaceholdersForTTS()` with a model-ID-keyed capability map (`ELEVENLABS_MODEL_CAPABILITIES`). Each entry declares `supportsAudioTags: boolean`. The function now calls `getElevenLabsModelId()` and `getModelCapabilities(modelId)` — if a future model is added, only `tts-config.ts` needs updating. Unknown model IDs safely fall back to `{ supportsAudioTags: false }` (strip tags).

**Changes**:
- `src/lib/tts-config.ts` (MODIFIED): Added `ElevenLabsModelCapabilities` type, `ELEVENLABS_MODEL_CAPABILITIES` map, and `getModelCapabilities()` helper
- `src/lib/resolve-placeholders.server.ts` (MODIFIED): `replacePlaceholdersForTTS()` now imports `getElevenLabsModelId` + `getModelCapabilities` and branches on `capabilities.supportsAudioTags`; removed `getElevenLabsApiVersion` import

---

#### `f209923` - Strip stage directions from displayText only; preserve in bodyText for ElevenLabs v3

**Type**: Bug Fix

**Summary**: Corrects the stage direction fix from `3f7b790`. Compile-time stripping was the wrong layer — it removed brackets before TTS could use them. Stage directions are now stripped only from `displayText` (visual page text) using the existing `stripTTSDirectiveTags()`, while `bodyText` is preserved intact for TTS. `replacePlaceholdersForTTS()` already handles the v2/v3 split correctly: `eleven_v3` keeps `[...]` tags and prepends `[British accent]`; `eleven_v2` strips them. `eleven_v3` is already the system default (`DEFAULT_DIAGNOSTICS_CONFIG.elevenLabsApiVersion = 'v3'`).

**Changes**:
- `src/ai/flows/story-text-compile-flow.ts` (MODIFIED): Reverted — compile-time stripping removed
- `src/ai/flows/story-pagination-flow.ts` (MODIFIED): `displayText` now piped through `stripTTSDirectiveTags()`
- `src/ai/flows/story-page-flow.ts` (MODIFIED): `displayText` now piped through `stripTTSDirectiveTags()`

---

#### `3f7b790` - Fix back cover scene, location redundancy, and stage direction leak

**Type**: Bug Fix / Image Quality / Performance

**Summary**: Three fixes in one commit:
1. **Back cover imageScene** — `generateBackCoverImageScene()` added alongside `generateCoverImageScene()`. Both fire concurrently with pagination (zero added latency). The AI designs a warm, joyful, concluding scene with specific actor poses and composition guidance, replacing the previous single-line generic prompt.
2. **Location description redundancy** — Pagination prompt updated to instruct the AI to use an empty `locationDescription` string on repeated `locationKey` references (the registry holds the canonical description). `canonicalLocation` resolution in the image flow updated to use `||` so empty strings fall through to `locationKey` as a last resort.
3. **Stage direction leak** — Compiled story text now has `[Word]` / `[Short phrase]` bracket stage directions stripped (regex `/\[[A-Za-z][^\[\]]*\]\s*/g`) before being stored to Firestore. These TTS/emotion cues from the beat AI (e.g. `[Happily]`, `[whispering softly]`) were appearing in visual page text and being read verbatim by TTS.

**Changes**:
- `src/ai/flows/story-page-flow.ts` (MODIFIED): Added `BackCoverImageSceneOutputSchema`, `generateBackCoverImageScene()`, back cover Promise started concurrently, result attached as `page.imageScene`; simplified `buildBackCoverImagePrompt()` signature
- `src/ai/flows/story-pagination-flow.ts` (MODIFIED): Updated `locationDescription` instruction in pagination prompt
- `src/ai/flows/story-image-flow.ts` (MODIFIED): `canonicalLocation` uses `||` (not `??`) to treat empty string as a miss
- `src/ai/flows/story-text-compile-flow.ts` (MODIFIED): Strip stage-direction brackets from compiled `storyText` before storing

---

#### `4ce1fe1` - Include imageDescription in cover scene generation actor roster

**Type**: Bug Fix

**Summary**: `generateCoverImageScene()` was only passing `a.description` (user-provided general description) to the art director AI. Fixed to also include `a.imageDescription` (the AI-generated physical appearance description: hair, skin tone, eye colour, distinctive features from photos), giving the AI full visual context when writing cover poses.

**Changes**:
- `src/ai/flows/story-page-flow.ts` (MODIFIED): Actor lines in cover scene prompt now include both `description` and `imageDescription`

---

#### `4eda4ee` - Generate AI-designed cover imageScene for front cover page

**Type**: Feature / Image Quality

**Summary**: The front cover image prompt was previously a static template (synopsis + three bullet points), giving the image model no direction on character poses, composition, or framing. Added `generateCoverImageScene()` — a dedicated Gemini 2.5 Flash call that acts as art director: picks the most visually compelling moment and setting from the story, writes specific dynamic poses for each character, and provides rich composition guidance (focal point, framing, mood) via the `atmosphere` field. The result is stored as `page.imageScene` (same structure as interior pages) and picked up by `buildMechanicalScenePrompt()` in `story-image-flow.ts` with no changes required. The Promise is fired before `storyPaginationFlow` so both run concurrently — zero added sequential latency. Falls back to the existing synopsis-based `imagePrompt` if the AI call fails or returns no valid actors.

**Changes**:
- `src/ai/flows/story-page-flow.ts` (MODIFIED): Added `CoverImageSceneOutputSchema`, `generateCoverImageScene()` function, cover Promise started before pagination, result awaited and attached as `page.imageScene` on cover page

---

#### `646984e` - Parallelize Firestore queries on my-books page for faster load

**Type**: Performance Optimisation

**Summary**: The "my books" page was making all Firestore reads sequentially. Four bottlenecks parallelized: (1) `children` + `stories` queries in the list endpoint now run concurrently; (2) storybook subcollection queries — one per story, the main bottleneck — now run via `Promise.all` instead of a sequential `for` loop; (3) story ownership verification in the thumbnails endpoint is now deduplicated by `storyId` (many storybooks share the same story) and fetched in parallel; (4) pages queries in the thumbnails endpoint are now parallel; (5) thumbnail cache writes are fire-and-forget and no longer block the response.

**Changes**:
- `src/app/api/parent/storybooks/route.ts` (MODIFIED): Parallelize children+stories queries; parallelize storybook subcollection queries; parallelize pages queries in `includeThumbnails` path
- `src/app/api/parent/storybooks/thumbnails/route.ts` (MODIFIED): Deduplicate + parallelize story ownership checks; parallelize pages queries; make thumbnail cache writes non-blocking

---

#### `30576eb` - Use $id$ only in image generation prompts (drop character names)

**Type**: Image Quality / Prompt Engineering

**Summary**: Image prompts previously mixed character names (e.g. "Nymira") with IDs (e.g. `$my-first-child-147343$`), creating dual-identity ambiguity. The image model derives all visual appearance from reference sheets, not from names. Switching to pure `$id$`-only format in actor bullet lines and image-to-sheet mapping makes the prompts self-consistent. The character JSON block (with `displayName`, `description`, personality fields) is unchanged — it provides Peppa Pig character selection context.

**Changes**:
- `src/ai/flows/story-image-flow.ts` (MODIFIED): `buildMechanicalScenePrompt` drops name from actor lines (was `• Name ($id$): action`, now `• $id$: action`); image mapping drops displayName (was `Reference sheet for "Name" ($id$)`, now `$id$`); removed unused `actorMap`, `mainChildId`, `childProfile` params from function signature and call site

---

#### `977e6d5` - AI connection warm-up on session page mount

**Type**: Performance Optimisation

**Summary**: Added a fire-and-forget `/api/ai-warmup` endpoint that makes a 1-token `gemini-2.5-flash` call. The story session page triggers this on mount — during the story type selection phase (10–30 seconds of user think-time) — so the TCP/TLS connection and HTTP/2 session to the Google AI API are established before the first story beat fires. Eliminates the cold-start overhead that made beat 1 consistently ~2× slower than subsequent beats.

**Changes**:
- `src/app/api/ai-warmup/route.ts` (NEW): Minimal warm-up endpoint; 1-token Flash generation, no auth required, cost ~$0.000001 per call
- `src/app/story/session/[sessionId]/page.tsx` (MODIFIED): `useEffect` fires `/api/ai-warmup` once on mount

---

#### `af41ba6` - Switch story beat and compile flows to Gemini Flash, disable thinking, fix world state ID double-wrapping

**Type**: Performance Optimisation / Bug Fix

**Summary**: Three independent changes to reduce story beat latency and cost. (1) Both `storyBeatFlow` and `storyTextCompileFlow` now default to `gemini-2.5-flash` instead of `gemini-2.5-pro`, reducing per-beat cost ~65% and latency from ~10s to ~3-4s. (2) `thinkingConfig: { thinkingBudget: 0 }` is set for all Gemini 2.5 calls in both flows, eliminating thinking tokens which were 28% of total cost with no quality benefit for story generation. (3) The world state `presentActorIds` storage now strips `$$…$$` wrappers that the AI model echoes back from the prompt — without this strip, the second beat onwards would double-wrap IDs to `$$$$id$$$$`, breaking cross-beat character continuity.

**Changes**:
- `src/ai/flows/story-beat-flow.ts` (MODIFIED): Default model `gemini-2.5-pro` → `gemini-2.5-flash`; added `beatGenConfig` with `thinkingConfig: { thinkingBudget: 0 }` applied to both new-system and legacy `ai.generate` calls; strip `$$` from `scene.presentActors` before storing in `worldState.presentActorIds`
- `src/ai/flows/story-text-compile-flow.ts` (MODIFIED): Model `gemini-2.5-pro` → `gemini-2.5-flash`; added `thinkingConfig: { thinkingBudget: 0 }` to both the primary and retry `ai.generate` calls

**Pending dev todos (network blocked, add manually)**:
- Streaming story beat responses (high priority, performance)
- Scene-filtered character context per beat (medium, performance)
- Beat 1 cold-start prefetch / connection warm-up (medium, performance)

### 2026-05-30

#### `d9e49bb` - Fix logAICallToTrace silent failures due to undefined values

**Type**: Bug Fix

**Summary**: Firestore Admin SDK rejects objects containing `undefined` values — `errorMessage: undefined` on every success path was causing every `logAICallToTrace` write to fail silently, leaving all run traces at 0 calls. Added `sanitizeForFirestore()` which recursively strips `undefined` fields and truncates strings over 20k characters (document size guard). Applied to both write paths (create and update).

**Changes**:
- `src/lib/ai-run-trace.ts` (MODIFIED): Added `sanitizeForFirestore()` helper; applied to `callTrace` before both Firestore write sites

---

#### `bdde79f` - Fix TTS reading actor descriptions instead of story text

**Type**: Bug Fix

**Summary**: Both audio flows were prepending `[Characters in this scene: ...]` and `[Pronunciation: ...]` blocks into the text passed to ElevenLabs, which reads everything verbatim. Pronunciation is correctly handled by `replacePlaceholdersForTTS` which substitutes `namePronunciation`/`displayName` for `$$id$$` placeholders. The incorrect prepend is removed from both flows.

**Changes**:
- `src/ai/flows/story-page-audio-flow.ts` (MODIFIED): Removed `buildActorDescriptionsForAudio` call and prepend; removed unused import
- `src/ai/flows/story-audio-flow.ts` (MODIFIED): Removed `buildActorDescriptionsForAudio` call and prepend from both placeholder and clean-text paths; removed unused import

---

#### `070adeb` - Fix silent Firestore failure in logAICallToTrace

**Type**: Bug Fix

**Summary**: Every `logAICallToTrace` call was failing silently because `FieldValue.serverTimestamp()` cannot be placed inside a Firestore array element. The error was caught and swallowed, leaving all run traces at 0 calls despite the trace document existing. Fixed by using `new Date().toISOString()` for the per-call timestamp.

**Changes**:
- `src/lib/ai-run-trace.ts` (MODIFIED): `callTrace.timestamp` changed from `FieldValue.serverTimestamp()` to `new Date().toISOString()`

---

#### `0382e5a` - Show per-page image prompts in pipeline view

**Type**: Observability

**Summary**: Each image generation call now carries the page ID in its trace flow name, and the Pipeline view shows an expandable list of image pages with the full text prompt and generated image thumbnail.

**Changes**:
- `src/ai/flows/story-image-flow.ts` (MODIFIED): `logAICallToTrace` flowName changed from `'storyImageFlow'` to `generated.flowName + ':' + pageId` (e.g. `storyImageFlow:createImage:page-003`)
- `src/app/admin/run-traces/page.tsx` (MODIFIED): Added `ImagePromptsSection` component; wired into Pipeline tab between the breakdown table and optimisation panel

---

#### `fb8c567` - Pipeline timing audit for story creation flows

**Type**: Observability / Developer Experience

**Summary**: Wires compile-synopsis, pagination, and image generation into the `aiRunTraces` collection so the run-traces admin page shows the complete pipeline. Adds a Pipeline tab with a waterfall chart, phase breakdown table, and per-phase model optimisation recommendations.

**Changes**:
- `src/ai/flows/story-compile-flow.ts` (MODIFIED): Added `logAICallToTrace` import; added call in `generateSynopsis` so synopsis timing appears in the run trace
- `src/ai/flows/story-pagination-flow.ts` (MODIFIED): Added `logAICallToTrace` import; added calls on both success and error paths using `story.storySessionId`
- `src/ai/flows/story-image-flow.ts` (MODIFIED): Added `logAICallToTrace` import; added call on successful image generation using `storyData.storySessionId`
- `src/app/admin/run-traces/page.tsx` (MODIFIED): Added `PIPELINE_PHASES` config, `buildPhaseStats`, `PipelineWaterfallView` component with bar chart + table + optimisation panel; added Pipeline/Calls tab switcher to `RunTraceDetail`

---

#### `69662bc` - Simplify system-tests.yml: hardcode APP_URL

**Type**: CI / Developer Experience

**Summary**: Removes the need for a GitHub Actions variable by hardcoding `APP_URL = https://storypic.rcnx.io` directly in the workflow. Only `INTERNAL_API_SECRET` now needs manual configuration as a repository secret.

**Changes**:
- `.github/workflows/system-tests.yml` (MODIFIED): Added top-level `env.APP_URL`, replaced `${{ vars.APP_URL }}` with `${{ env.APP_URL }}`

---

#### `811c0db` - GitHub Actions setup script

**Type**: Developer Experience

**Summary**: Shell script to configure the two GitHub Actions values required by the system test workflow.

**Changes**:
- `scripts/setup-github-secrets.sh` (NEW): Sets `INTERNAL_API_SECRET` (Actions secret) and `APP_URL` (Actions variable) via `gh` CLI; reads secret from `INTERNAL_API_SECRET` env var

---


### 2026-05-30

#### `d7cef8d` - Live system test endpoint and scheduled CI workflow

**Type**: Infrastructure / Developer Experience

**Summary**: Daily GitHub Actions job that calls a live endpoint against the deployed app to catch model deprecation, Firestore rule changes, or pipeline regressions. Creates and destroys its own test artifacts atomically.

**Changes**:
- `src/app/api/internal/system-test/route.ts` (NEW): Protected by `INTERNAL_API_SECRET`; creates child/story/storybook, runs `storyPageFlow` (checks sceneTag on all text pages), verifies `locationRegistry` persisted to story doc, generates a single page image via `storyImageFlow`; fully cleans up Firestore + Storage in `finally` block; returns `{ ok, results[], totalDurationMs, timestamp }`
- `.github/workflows/system-tests.yml` (NEW): Scheduled daily at 02:00 UTC + manual trigger; calls endpoint with curl; writes result table to GitHub Actions job summary; fails CI if any test fails
- `src/lib/__tests__/print-constraints.test.ts`: Add `withConstraints` helper to preserve `1|2|4` literal type through object spread

---


### 2026-05-30

#### `40b7fad` - Vitest unit test suite and GitHub Actions CI

**Type**: Developer Experience / Infrastructure

**Summary**: Sets up the unit test infrastructure from scratch. 53 tests across 5 pure utility modules, all passing. GitHub Actions runs typecheck + tests on every push to main and on PRs.

**Changes**:
- `vitest.config.ts` (NEW): node environment, `@/` alias resolved to `src/`
- `package.json`: added `test` and `test:watch` scripts; vitest 4.x devDependency
- `src/lib/__tests__/entity-utils.test.ts` (NEW): 9 tests for `extractEntityIds` (double/single dollar, dedup, short ID rejection)
- `src/lib/__tests__/auth-error.test.ts` (NEW): 6 tests for `AuthError` (status defaults, custom message/status, Error instanceof)
- `src/lib/__tests__/scene-exemplar-config.test.ts` (NEW): 6 tests for tag count, field presence, distinctness invariants
- `src/lib/__tests__/dev-log-buffer.test.ts` (NEW): 8 tests for ring buffer eviction, datetime prefix, copy semantics
- `src/lib/__tests__/print-constraints.test.ts` (NEW): 24 tests for constraint resolution priority, page count validation, alignment, truncation, and AI instruction generation
- `.github/workflows/ci.yml` (NEW): `unit-tests` job; node 20, `npm ci`, typecheck, vitest run

---


### 2026-05-30

#### `a1d1f39` - Regression tests for new pipeline features + imageScene bug fix

**Type**: Tests / Bug Fix

**Summary**: Adds 4 regression tests covering the canonical image pipeline, scene exemplar data state, pagination sceneTag assignment, and locationRegistry persistence. Also fixes a silent bug where `imageScene` (including `sceneTag`) from the pagination flow was never included in the Firestore page documents.

**Changes**:
- `src/ai/flows/story-page-flow.ts`: Added `imageScene` field to `FlowPageSchema`, extracted `aiImageScenes` from pagination result, and included `imageScene` on each content page push — fixes sceneTag never reaching page docs
- `src/app/admin/regression/page.tsx`: Added `DATA_IMAGE_STYLES_SCENE_EXEMPLARS` (reads imageStyles, counts ready scene exemplar tags), `DATA_CHILDREN_CANONICAL` (checks children with photos have canonicalImageGeneration field), `SCENARIO_PAGINATION_SCENE_TAG` (creates minimal story, runs pages API, verifies sceneTag on all text pages and locationRegistry on story doc), `SCENARIO_CANONICAL_IMAGE_TRIGGER` (uploads 1×1 PNG via /api/children/photos, verifies both generation statuses set to pending)

---

### 2026-05-30

#### `04e7eb1` - Dev log buffer on healthz endpoint

**Type**: Developer Experience

**Summary**: In non-production environments, the last 10 server-side console lines are captured in an in-memory ring buffer and surfaced as `recentLogs` in the `/api/healthz` response. No-op in production.

**Changes**:
- `src/lib/dev-log-buffer.ts` (NEW): Module-level ring buffer (10 lines); `appendLog` / `getRecentLogs`
- `src/instrumentation.ts`: Monkey-patches `console.log/info/warn/error` in non-production to feed the buffer
- `src/app/api/healthz/route.ts`: Appends `recentLogs` array to response when `NODE_ENV !== 'production'`

---

#### `ae226ce` - Startup backfill for scene exemplars

**Type**: Feature / Infrastructure

**Summary**: Next.js instrumentation hook that runs once on server start and back-fills scene exemplars for any image style missing them. Idempotent — after all exemplars are ready, subsequent cold starts do nothing. Only generates the specific missing tags per style.

**Changes**:
- `src/instrumentation.ts` (NEW): Next.js `register()` hook; guarded to Node.js runtime only and skipped during build
- `src/lib/scene-exemplar-backfill.ts` (NEW): Reads all imageStyles, collects styles/tags with missing or not-ready exemplars, fires `styleSceneExemplarFlow` sequentially in background with 5 s inter-style delay

---

#### `e027574` - Scene exemplar system for image styles

**Type**: Feature / Image Quality

**Summary**: Four scene-contextual style reference images (indoor-day, outdoor-day, indoor-night, outdoor-night) are generated per image style and used during page image generation instead of generic example images. The pagination flow now assigns a `sceneTag` to each page's `imageScene`, and the image flow selects the matching scene exemplar for that tag. An admin page section shows all four exemplars per style with per-style and batch generation controls. Rate limiting is handled via sequential processing with 2 s per-tag and 5 s per-style delays.

**Changes**:
- `src/lib/scene-exemplar-config.ts` (NEW): Hardcoded defaults for the 4 scene exemplar definitions (tag, label, description, generationPrompt); overridable via `systemConfig/sceneExemplars` in Firestore
- `src/lib/types.ts`: Added `SceneExemplarEntry` type; added `sceneExemplars?: Record<string, SceneExemplarEntry>` to `ImageStyle`; added `sceneTag?: string` to `ImageScene`
- `src/ai/flows/style-scene-exemplar-flow.ts` (NEW): Genkit flow that generates all 4 scene exemplars for one style; sequential per-tag with 2 s gap; stores at `sceneExemplars/{styleId}/{tag}/image.{ext}`
- `src/app/api/imageStyles/generateSceneExemplars/route.ts` (NEW): POST endpoint — single style (foreground) or all styles (background sequential, 5 s between styles)
- `src/ai/flows/story-pagination-flow.ts`: Added `sceneTag` enum to `ImageSceneSchema`; added classification instruction to pagination prompt
- `src/ai/flows/story-image-flow.ts`: Scene exemplar lookup by `imageScene.sceneTag`; falls back to `exampleImages` → `sampleImageUrl` when no scene exemplar is available
- `src/app/admin/image-styles/page.tsx`: `SceneExemplarGrid` component (4-thumbnail 2×2 grid with status indicators per card); per-style "Generate/Regenerate" button; "Generate All Scene Exemplars" batch button in header
- `docs/SCHEMA.md`: Documented `sceneExemplars` map and `systemConfig/sceneExemplars` override document

---

#### `4a7792f` - Two-stage canonical reference image pipeline

**Type**: Feature / Image Quality

**Summary**: Implement Stage 1 of the two-stage reference image pipeline. On each photo upload, a background Genkit flow (`canonicalImageFlow`) generates a clean naturalistic portrait of the entity from their raw photos and stores it as `canonicalImageUrl`. The actor exemplar flow (Stage 2) now uses this single clean canonical instead of multiple raw photos, improving cross-storybook character consistency.

**Changes**:
- `src/ai/flows/canonical-image-flow.ts` (NEW): Genkit flow that generates a naturalistic portrait from entity photos; stores result at `canonicals/{ownerParentUid}/{entityId}/portrait.{ext}` in Firebase Storage; writes `canonicalImageUrl` + `canonicalImageGeneration` status to entity document
- `src/lib/types.ts`: Added `canonicalImageUrl?` and `canonicalImageGeneration?` to both `ChildProfile` and `Character`
- `src/app/api/children/photos/route.ts`: Triggers `canonicalImageFlow` in background alongside existing `imageDescriptionFlow` on photo upload
- `src/app/api/characters/photos/route.ts`: Same as children route
- `src/ai/flows/actor-exemplar-flow.ts`: Prefers `actor.canonicalImageUrl` as sole reference when available; falls back to `avatarUrl` + raw photos for entities without a canonical
- `docs/SCHEMA.md`: Documented `canonicalImageUrl` and `canonicalImageGeneration` fields on `children` and `characters` collections

---

#### `481c798` - Structured image scene: deterministic prompt assembly for image generation

**Type**: Feature / Image Quality

**Summary**: Replace freeform `imageDescription` string in the pagination flow with a validated `ImageScene` schema. Enforces three image quality constraints: explicit per-actor action descriptions, cross-scene location consistency via a location registry, and a hard actor-count constraint preventing ghost characters.

**Changes**:
- `src/lib/types.ts`: Added `ImageScene` type; added `imageScene?` to `StoryOutputPage`; added `locationRegistry?` to `Story`
- `src/ai/flows/story-pagination-flow.ts`: Replaced `imageDescription` schema field with `ImageSceneSchema`; updated prompt to request structured scene data; post-processing builds `locationRegistry` (first-occurrence canonical descriptions) and persists it to the story document
- `src/ai/flows/story-image-flow.ts`: Added `buildMechanicalScenePrompt()` that assembles scene text from `ImageScene` + registry lookup + explicit "EXACTLY N characters" constraint; falls back to legacy `imageDescription` for pre-migration pages
- `docs/SCHEMA.md`: Documented new fields and `StoryOutputPage` key fields

---

#### `478ed65` - Fix: move extractEntityIds out of 'use server' file to unblock Cloud Build

**Type**: Bug Fix

**Summary**: Every production build since commit `5a052c3` failed with "Server Actions must be async functions" because `extractEntityIds` (a synchronous utility) was exported from `resolve-placeholders.server.ts` which carries the `'use server'` directive. Moved the function to a new `entity-utils.ts` module with no server directive and updated five import sites.

**Changes**:
- `src/lib/entity-utils.ts`: New file — canonical `extractEntityIds` implementation
- `src/lib/resolve-placeholders.server.ts`: Removed `extractEntityIds` export
- `src/lib/story-context-builder.ts`: Updated import to `entity-utils`
- `src/ai/flows/story-compile-flow.ts`: Updated import to `entity-utils`
- `src/ai/flows/story-page-flow.ts`: Updated import to `entity-utils`
- `src/ai/flows/story-pagination-flow.ts`: Updated import to `entity-utils`
- `src/ai/flows/story-text-compile-flow.ts`: Updated import to `entity-utils`

---



**Type**: Prompt / Tech-debt

**Summary**: Second batch of prompt audit fixes: schema-aware scene annotation, standardised progress tone, deduplicated $$id$$ rules in friends flow with age-appropriate guardrails, clearer pagination constraints, specific ending fallback instruction.

**Changes**:
- `src/lib/prompt-builders/story-beat-prompt-builder.ts`: SCENE ANNOTATION now compact when schema is provided; STORY PROGRESSION strings standardised
- `src/lib/schemas/story-beat-output.ts`: Fixed ambiguous presentActors description
- `src/ai/flows/friends-flow.ts`: Extracted ENTITY_ID_RULE constant; added age-appropriate guardrail; added all-characters-in-every-scenario instruction
- `src/ai/flows/story-pagination-flow.ts`: Expanded rhyme couplet instruction; added minimum page length
- `src/lib/prompt-builders/ending-prompt-builder.ts`: Replaced vague fallback with specific format guidance

### 2026-05-30

#### `4b61d66` - Prompt audit fixes: $$id$$ cleanup, JSON output clarity, exact-3-options constraint

**Type**: Prompt / Tech-debt

**Summary**: Three prompt clarity fixes from a full prompt audit. Removes stale $$id$$ instructions added before the two-field display contract, strengthens the compile flow JSON output instruction to reduce parse fallback frequency, and makes the "exactly 3 options" schema constraint explicit in the prompt so the model can't silently produce 2 or 4.

**Changes**:
- `src/ai/flows/story-pagination-flow.ts`: Removed "preserve these $$id$$ placeholders exactly" from CHARACTER REFERENCE header; updated `text` field description to say "copy verbatim — do not rewrite"; imageDescription instruction kept ($$id$$ still valid there for image generation)
- `src/lib/prompt-builders/story-beat-prompt-builder.ts`: `buildNewlyIntroducedCharactersSection` — replaced "Reference them by their $$id$$ placeholder" with "Include their ID in scene.presentActors"; added "exactly 3 options (ids A/B/C) — schema rejects any other count" to `buildCurrentBeatSection`
- `src/lib/schemas/story-beat-output.ts`: Added comment to `generateStoryBeatOutputDescription` making the exactly-3 constraint explicit for the legacy non-schema prompt path
- `src/ai/flows/story-text-compile-flow.ts`: Strengthened JSON output instruction — now says "response must begin with { and end with }; any deviation makes the story unreadable"

### 2026-05-30

#### `f79b82d` - Todos 5, 6, 7: Compile name resolution, world-state persistence, TTS actor context

**Type**: Architecture / Feature

**Summary**: Three complementary improvements to the story pipeline: (5) the compile step now replaces `$$id$$` placeholders with real character names producing clean story text; (6) each story beat's scene state is persisted and fed back into the next beat's prompt for cross-beat world continuity; (7) character descriptions and pronunciation hints are prepended to TTS text for both page-level and story-level audio.

**Changes**:
- `src/lib/types.ts`: added `WorldState` type (`presentActorIds`, `currentLocation`) and `worldState?: WorldState` field to `StorySession`
- `src/lib/prompt-builders/story-beat-prompt-builder.ts`: added `currentWorldState?: WorldState` to `StoryBeatPromptContext`; added `buildWorldStateSection()` to inject previous scene state into beat prompt
- `src/ai/flows/story-beat-flow.ts`: passes `session.worldState` to beat prompt context; fire-and-forget persists new world state from each beat's `scene` annotation
- `src/ai/flows/story-text-compile-flow.ts`: changed compile instruction from "preserve `$$id$$`" to "replace with character names"; updated output format description; updated stale comments
- `src/ai/flows/story-page-audio-flow.ts`: imports and calls `buildActorDescriptionsForAudio`; prepends actor context to `textToNarrate` for higher-quality per-page TTS
- `src/ai/flows/story-audio-flow.ts`: imports and calls `buildActorDescriptionsForAudio`; prepends actor context to `textForTTS` for whole-story audio (handles both legacy `$$id$$` and clean-text paths)
- `src/lib/build-story-system-message.ts`: removed "CRITICAL: use `$$id$$` placeholders" instruction from legacy beat system message (display is now handled by server-resolved `displayText`)
- `docs/SCHEMA.md`: documented `worldState` field on `StorySession`

### 2026-05-30

#### `0a2a83a` - Scene-driven actor collection (Todo 3) and centralised entity extraction (Todo 4)

**Type**: Architecture / Tech-debt

**Summary**: Story actor lists are now populated from scene annotations (capturing implicitly-referenced actors) in addition to text extraction. The five duplicate `extractEntityIds`/`extractActorIds` functions across the codebase are replaced with a single canonical export from `resolve-placeholders.server.ts`.

**Changes**:
- `resolve-placeholders.server.ts`: added `extractEntityIds()` as canonical export (stricter regex, shared across all consumers)
- `story-context-builder.ts`: `extractActorIdsFromText` now delegates to the shared implementation
- `story-text-compile-flow.ts`: collects `scene.presentActors` from all `beat_continuation` messages; returns `sceneAnnotatedActorIds` alongside text-derived actors
- `story-compile-flow.ts` (standard chat path): merges `sceneAnnotatedActorIds` (from scene annotations) with text-extracted IDs to produce a more complete `story.actors` list; graceful degradation for pre-scene-annotation sessions
- `story-pagination-flow.ts`, `story-compile-flow.ts`, `story-text-compile-flow.ts`, `story-page-flow.ts`: removed local `extractEntityIds`/`extractActorIds` functions, now import shared implementation

**Modified files**:
- `src/lib/resolve-placeholders.server.ts`
- `src/lib/story-context-builder.ts`
- `src/ai/flows/story-text-compile-flow.ts`
- `src/ai/flows/story-compile-flow.ts`
- `src/ai/flows/story-pagination-flow.ts`
- `src/ai/flows/story-page-flow.ts`

#### `c5fb4b1` - World-state scene annotation (Todo 1) and server-side display text contract (Todo 2)

**Type**: Architecture / Bug Fix

**Summary**: AI now outputs an explicit `scene.presentActors` list covering all three actor reference cases (explicit, grammatically collapsed, implied), eliminating the under-counting bug in image generation. Simultaneously, the `$id$` placeholder leak to the UI is fixed by writing server-resolved `displayText` at beat write time and removing the client-side `resolveAllPlaceholders` effect.

**Changes**:
- `story-beat-output.ts`: added `SceneAnnotationSchema` (`presentActors: string[]`, optional `location`) and required `scene` field on `StoryBeatOutputSchema`
- `story-beat-prompt-builder.ts`: added `buildSceneAnnotationSection()` explaining all three actor reference cases (explicit, grammatical collapse, implied); wired into `buildStoryBeatPrompt()`
- `build-story-system-message.ts`: mirrored SCENE ANNOTATION block in `story_beat` case of `getFlowSpecificInstructions()`
- `types.ts`: added `displayText?: string` and `scene?: { presentActors: string[]; location?: string }` to `ChatMessage`; added `displayText?: string` to `Choice`
- `story-beat-flow.ts`: passes `scene: structuredOutput.scene` through both main and fallback return paths
- `session/[sessionId]/page.tsx`: beat write now stores `displayText` (resolved), `scene`, and `optionsWithDisplay` (each option has `displayText`); `child_choice` propagates `displayText`; removed client-side `resolveAllPlaceholders` useEffect, `resolvedTexts` state, `getResolvedText` helper, and `@/lib/resolve-placeholders` import; all UI render sites use `msg.displayText ?? msg.text` and `opt.displayText ?? opt.text`
- `SCHEMA.md`: updated `ChatMessage` and `Choice` documentation for new fields

**Modified files**:
- `src/lib/schemas/story-beat-output.ts`
- `src/lib/prompt-builders/story-beat-prompt-builder.ts`
- `src/lib/build-story-system-message.ts`
- `src/lib/types.ts`
- `src/ai/flows/story-beat-flow.ts`
- `src/app/story/session/[sessionId]/page.tsx`
- `docs/SCHEMA.md`

#### `97f8eba` - Perf: entity map reuse, context capping, parallel message resolution

**Type**: Performance

**Summary**: Eliminated N sequential Firestore reads for placeholder resolution per story beat, capped conversation context to 8 messages to bound token payload, and parallelised all message resolutions using a pre-built entity map. Older beats beyond the window are summarised and injected into the system prompt to maintain story continuity.

**Changes**:
- `storyBeatFlow`: pre-build entity map from already-loaded context data via `buildEntityMapFromContext` — no additional Firestore reads for placeholder resolution
- `storyBeatFlow`: context window capped at 8 messages; historical `beat_continuation` messages condensed into a narrative summary injected into the system prompt
- `storyBeatFlow`: placeholder resolution for all messages now runs in parallel via `Promise.all` instead of a sequential `for...await` loop
- `storyBeatFlow`: post-AI placeholder resolution (main and fallback paths) uses `prebuiltEntityMap` instead of calling `resolveEntitiesInText` (eliminating an extra Firestore read after every AI call)
- `storyBeatFlow`: trace logging now captures full message history via `allConversationMessages`; debug output includes `totalMessagesCount`, `contextWindowUsed`, `narrativeSummaryLength`
- `story-context-builder`: added `buildEntityMapFromContext` export to build entity map from already-loaded `StoryContextData`

**Modified files**:
- `src/ai/flows/story-beat-flow.ts`
- `src/lib/story-context-builder.ts`

#### `cf74114` - Perf: parallelize Firestore reads and use Flash for warmup

**Type**: Performance

**Summary**: Eliminated sequential Firestore round-trips from the story beat critical path, reducing per-beat overhead by an estimated 200–600ms. Switched warmup from Gemini 2.5 Pro to Flash for a 2–6s latency improvement on the first interaction.

**Changes**:
- `storyBeatFlow`: storyType fetch, `buildStoryContext`, messages fetch, and `getGlobalPrefix` now run in a single `Promise.all` (previously 5+ sequential awaits)
- `storyBeatFlow`: removed redundant `count()` query — message count derived from already-fetched snapshot
- `storyBeatFlow`: `initializeRunTrace` is now fire-and-forget (non-blocking write)
- `endingFlow`: same parallel-fetch treatment as storyBeatFlow
- `buildStoryContext`: child profile, siblings, mainCharacter, and all-characters queries now run in a single `Promise.all` (previously 4 sequential awaits)
- `warmupReplyFlow`: model switched from `googleai/gemini-2.5-pro` to `googleai/gemini-2.5-flash`

**Modified files**:
- `src/ai/flows/story-beat-flow.ts`
- `src/ai/flows/ending-flow.ts`
- `src/ai/flows/warmup-reply-flow.ts`
- `src/lib/story-context-builder.ts`

---

### 2026-03-07

#### `52d5f46` - Production-harden Firestore and Storage security rules

**Type**: Security

**Summary**: Tightened all Firestore `list` rules to enforce ownership via `resource.data` checks (previously relied on client-side filtering). Hardened Storage rules by removing broken `isServer()` function, restricting child photo access, and adding upload size/type limits. Updated client queries to include required `where()` clauses.

**Changes**:
- Firestore rules v20 -> v21: All `list` operations on user-owned collections now require ownership filter in query
- Storage rules: Removed `isServer()` (matched unauthenticated users), child photos no longer public, 10MB upload limit with image-only validation
- Added `where('parentUid', '==', user.uid)` to 4 client-side stories queries
- Added explicit rules for `users` subcollections (voices, addresses)

**Modified files**:
- `firestore.rules`
- `storage.rules`
- `src/app/child/[childId]/stories/page.tsx`
- `src/app/child/[childId]/books/page.tsx`
- `src/app/stories/page.tsx`

---

### 2026-02-05

#### `f609655` - Implement Mixam order confirmation using Public API

**Type**: Feature

**Summary**: Implemented proper Mixam order confirmation using the Mixam Public API endpoint `POST /api/public/orders/{orderId}/confirm`. This replaces the failed browser automation approach.

**Changes**:
- Added `confirmOrder` and `confirmOrderWithLogging` methods to Mixam client
- Added mock confirmation for testing
- Created `/api/admin/print-orders/[orderId]/confirm` endpoint
- Added Confirm Order button to print order detail page
- Button available for orders in `submitted` or `on_hold` status with a Mixam order ID

**Files Created**:
- `src/app/api/admin/print-orders/[orderId]/confirm/route.ts` - API endpoint

**Files Modified**:
- `src/lib/mixam/client.ts` - Added confirmOrder methods
- `src/app/admin/print-orders/[orderId]/page.tsx` - Added confirm button and handler
- `docs/API.md` - Added confirm endpoint documentation

---

### 2026-02-04

#### `93a4d9d` - Remove all browser automation code for Mixam order confirmation

**Type**: Code Removal

**Summary**: Removed all browser automation code (Puppeteer/Steel.dev) that was attempting to automate Mixam order confirmation. The automation never worked reliably due to dialog handling issues. Mixam provides a Public API with a proper `/api/public/orders/{orderId}/confirm` endpoint that should be used instead.

**Changes**:
- Removed `src/lib/mixam/browser-confirm.ts` (Steel.dev browser automation)
- Removed `src/app/api/admin/print-orders/[orderId]/confirm-mixam/route.ts` (API endpoint)
- Removed browser automation UI from print order detail page
- Removed `puppeteer-core` and `steel-sdk` dependencies from package.json
- Removed `STEEL_API_KEY` from apphosting.yaml
- Removed confirm-mixam endpoint documentation from docs/API.md

**Files Modified**:
- `src/app/admin/print-orders/[orderId]/page.tsx` - Removed Confirm Order button and related state
- `package.json` - Removed puppeteer-core and steel-sdk
- `apphosting.yaml` - Removed STEEL_API_KEY
- `docs/API.md` - Removed confirm-mixam endpoint documentation

**Files Deleted**:
- `src/lib/mixam/browser-confirm.ts`
- `src/app/api/admin/print-orders/[orderId]/confirm-mixam/route.ts`

---

### 2026-01-24

#### `535d0c1` - Switch to Steel.dev cloud browser for Mixam order confirmation

**Type**: Enhancement

**Summary**: Replaced local Puppeteer with Steel.dev cloud browser service for Mixam order confirmation. This solves the issue of Puppeteer not working in Firebase App Hosting (Cloud Run) environments which don't have Chrome installed.

**Changes**:
- Switched from `puppeteer` to `puppeteer-core` + `steel-sdk`
- Browser automation now runs in Steel.dev cloud instead of locally
- Supports both `submitted` and `on_hold` order statuses
- Added STEEL_API_KEY to environment configuration

**Files Modified**:
- `src/lib/mixam/browser-confirm.ts` - Rewrote to use Steel.dev SDK
- `src/app/api/admin/print-orders/[orderId]/confirm-mixam/route.ts` - Added on_hold status support
- `apphosting.yaml` - Added STEEL_API_KEY secret
- `docs/API.md` - Updated confirm-mixam endpoint documentation
- `package.json` - Replaced puppeteer with steel-sdk and puppeteer-core

---

#### `5d5e052` - Parse character names in regenerate instructions

**Type**: Enhancement

**Summary**: When parents add additional instructions during image regeneration, character names are now automatically converted to their `$$id$$` placeholder format. This ensures the AI image generator correctly identifies which character is being referenced.

**Example**:
- Parent types: "The child on this page is Nymira"
- System converts to: "The child on this page is $$abc123$$" (where abc123 is Nymira's ID)

**Changes**:
- Created utility function to replace actor display names with `$$id$$` placeholders
- Applied conversion in `handleConfirmRegenerate` before passing to image generation API
- Uses case-insensitive matching with word boundaries to avoid partial replacements

**Files Created**:
- `src/lib/replace-names-with-placeholders.ts` - Utility for name-to-placeholder conversion

**Files Modified**:
- `src/app/storybook/[bookId]/page.tsx` - Apply conversion in regenerate handler

---

#### `44ac99c` - Add Puppeteer browser automation for Mixam order confirmation

**Type**: Feature

**Summary**: Added browser automation to confirm Mixam orders from the admin panel. This is a temporary solution until Mixam provides an API endpoint for order confirmation.

**Changes**:
- Added Puppeteer dependency for browser automation
- Created browser automation utility that logs into Mixam and confirms orders
- Created `/api/admin/print-orders/[orderId]/confirm-mixam` endpoint
- Added "Confirm Order" button to print order detail page for orders in `submitted` status
- The automation logs in, navigates to the order page, checks the confirmation checkbox, and clicks confirm

**Files Created**:
- `src/lib/mixam/browser-confirm.ts` - Browser automation utility
- `src/app/api/admin/print-orders/[orderId]/confirm-mixam/route.ts` - API endpoint

**Files Modified**:
- `package.json` - Added Puppeteer dependency
- `src/app/admin/print-orders/[orderId]/page.tsx` - Added Confirm Order button
- `docs/API.md` - Added confirm-mixam endpoint documentation

**Note**: This is a temporary solution. A dev todo has been created to follow up with Mixam about an API endpoint.

---

### 2026-01-19

#### `ecca186` - Add internal API for Claude to create dev todos

**Type**: Feature

**Summary**: Added an internal API endpoint that allows Claude Code to create dev todo items without user authentication. Uses a shared secret for authentication.

**Changes**:
- Created `/api/internal/dev-todos` endpoint for Claude to POST dev todos
- Uses `X-Internal-Secret` header for authentication (no user auth required)
- Added `INTERNAL_API_SECRET` to apphosting.yaml
- Updated CLAUDE.md with instructions for using the internal API
- Updated API.md with Internal Routes documentation

**Files Created**:
- `src/app/api/internal/dev-todos/route.ts` - Internal API endpoint

**Files Modified**:
- `apphosting.yaml` - Added INTERNAL_API_SECRET secret
- `docs/API.md` - Added Internal Routes section
- `CLAUDE.md` - Updated dev todo instructions to use internal API

---

#### `d613834` - Webhook refresh and navigation improvements

**Type**: Enhancement

**Summary**: Two improvements to the print order system:
1. Added link to Mixam Catalogue page from Print Products admin page
2. Webhook handler now calls refresh-status API after receiving webhook to get authoritative status

**Changes**:
- Added "Mixam Catalogue & Settings" link at top of Print Products page
- Webhook now immediately calls Mixam API to refresh status after receiving a webhook
- Both webhook and API refresh interactions are logged together
- Only one email notification is sent (after combining webhook + refresh data)
- Tracking URL and estimated delivery from refresh are captured

**Files Modified**:
- `src/app/admin/print-products/page.tsx` - Added link to Mixam Catalogue
- `src/app/api/webhooks/mixam/route.ts` - Added refresh-status call after webhook

---

### 2026-01-18

#### `5d5a4cf` - Print order management improvements

**Type**: Enhancement

**Summary**: Multiple improvements to print order management:
1. Added "Shipped" tab to print orders page for tracking shipped/delivered orders
2. Allow resubmit for orders in "submitted" (Pending) state, not just "on_hold"
3. Removed unused MIXAM_PAYMENT_METHOD secret from apphosting.yaml (now stored in Firestore)

**Changes**:
- Added "Shipped" tab that shows orders with `shipped` and `delivered` statuses
- Renamed "Submitted" tab to "In Progress" (shows `submitted`, `confirmed`, `in_production`)
- Updated resubmit endpoint and UI to allow resubmitting orders in `submitted` status
- Removed MIXAM_PAYMENT_METHOD from apphosting.yaml (was causing build failure)

**Files Modified**:
- `src/app/admin/print-orders/page.tsx` - Added Shipped tab, renamed Submitted to In Progress
- `src/app/api/admin/print-orders/route.ts` - Added shipped filter, updated submitted filter
- `src/app/admin/print-orders/[orderId]/page.tsx` - Allow resubmit for submitted orders
- `src/app/api/admin/print-orders/[orderId]/resubmit/route.ts` - Allow submitted status
- `apphosting.yaml` - Removed MIXAM_PAYMENT_METHOD secret (now in Firestore)

---

#### `5e11560` - Make Mixam payment method configurable via Admin portal

**Type**: Enhancement

**Summary**: Made the Mixam payment method configurable from the Admin portal instead of being hardcoded. Previously, `paymentMethod` was hardcoded to `'TEST_ORDER'` which caused orders to go on hold. Now it can be set to `ACCOUNT` (production), `TEST_ORDER` (testing), or `CARD_ON_FILE` via the Mixam Settings page.

**Problem**: The `paymentMethod` was hardcoded to `'TEST_ORDER'` which told Mixam not to process orders, causing them to go on hold.

**Solution**:
1. Added `MixamConfig` type to store payment method setting in Firestore (`systemConfig/mixam`)
2. Created API endpoint `/api/admin/system-config/mixam` to get/update settings
3. Added Mixam Settings section to the Mixam Catalogue page (`/admin/mixam-catalogue`)
4. Both submit and resubmit endpoints now fetch the payment method from system config

**Files Created**:
- `src/app/api/admin/system-config/mixam/route.ts` - GET/PUT API for Mixam config

**Files Modified**:
- `src/lib/types.ts` - Added `MixamConfig` type and `DEFAULT_MIXAM_CONFIG`
- `src/lib/mixam/mxjdf-builder.ts` - Made `paymentMethod` a parameter instead of hardcoded
- `src/app/api/admin/print-orders/[orderId]/submit/route.ts` - Fetch payment method from config
- `src/app/api/admin/print-orders/[orderId]/resubmit/route.ts` - Fetch payment method from config
- `src/app/admin/mixam-catalogue/page.tsx` - Added Mixam Settings UI with payment method dropdown
- `docs/SCHEMA.md` - Document new `systemConfig/mixam` collection

---

#### `8a0701f` - Fix resubmit to cancel previous Mixam order and improve status refresh

**Type**: Bug Fix

**Summary**: Updated the resubmit endpoint to cancel the previous Mixam order before creating a new one, preventing orphaned orders in Mixam. Also improved the refresh status endpoint to handle all Mixam status codes case-insensitively.

**Problem**:
1. When resubmitting an on_hold order, the system was creating a new Mixam order without cancelling the previous one
2. The refresh status endpoint didn't handle ONHOLD/PENDING status codes from Mixam correctly

**Solution**:
1. The resubmit endpoint now cancels the previous Mixam order before creating a new one
2. The refresh status endpoint now normalizes Mixam status codes case-insensitively (ONHOLD → on_hold, PENDING → submitted)

**Files Modified**:
- `src/app/api/admin/print-orders/[orderId]/resubmit/route.ts` - Added cancellation logic before resubmission
- `src/app/api/admin/print-orders/[orderId]/refresh-status/route.ts` - Added case-insensitive status mapping for on_hold and a2a0dbe
- `src/app/admin/print-orders/[orderId]/page.tsx` - Updated confirmation message and success feedback
- `docs/API.md` - Added documentation for the resubmit endpoint

---

#### `7872b61` - Add completion dialog and summary to dev todos

**Type**: Enhancement

**Summary**: Enhanced the development todo list to prompt for completion details when marking items complete. Completion summaries and commit IDs are now displayed on completed items and included when copying to Claude for reopened items.

**Features Added**:
- Completion dialog prompts for summary and commit ID when marking todo complete
- Completed todos display their completion summary, commit ID, and who completed them
- When copying a todo to Claude, any previous completion summary is included as context
- Checkbox click to mark complete now opens the completion dialog
- Menu "Mark Complete" option now shows dialog instead of immediately completing

**Files Modified**:
- `src/components/admin/DevTodoList.tsx` - Added completion dialog, display, and copy-to-Claude integration

---

### 2026-01-17

#### `7b2ae1c` - Add binding-aware minimum page count for PDF generation

**Type**: Bug Fix

**Summary**: Fixed PDF generation to enforce binding-specific minimum page counts. CASE binding (hardcover) requires at least 24 interior pages for proper spine thickness. Previously, PDFs could be generated with fewer pages, causing order submission to fail.

**Root Cause**: The `resolvePageConstraints` function didn't account for binding-specific minimums. Even if the PrintProduct had a lower `minPageCount`, CASE binding requires 24 pages minimum (Mixam constraint).

**Changes**:
- Added `getBindingMinPageCount()` helper to determine binding-specific minimums
- CASE and case_with_sewing bindings enforce 24-page minimum
- Other bindings default to 8-page minimum
- Binding minimum is enforced as a floor on all constraint sources (layout, product, default)

**Files Modified**:
- `src/lib/print-constraints.ts` - Added binding-aware minimum enforcement

---

#### `290d2ce` - Add completionSummary and commitId fields to dev todos

**Type**: Enhancement

**Summary**: Added ability to save a completion summary and git commit ID when completing dev todo items. This provides an audit trail of what was done and allows linking to specific commits.

**Changes**:
- Added `completionSummary` field to DevTodo type for storing what was accomplished
- Added `commitId` field to DevTodo type for linking to git commits
- Updated PUT endpoint to accept these fields when completing items
- When reopening a completed item, completion fields are automatically cleared

**Files Modified**:
- `src/lib/types.ts` - Added new fields to DevTodo type
- `src/app/api/admin/dev-todos/route.ts` - Handle new fields in PUT endpoint

**Documentation Updated**:
- `docs/SCHEMA.md` - Updated devTodos schema
- `docs/API.md` - Updated PUT endpoint documentation

---

#### `97827ad` - Implement incremental loading for storybooks page

**Type**: Performance Enhancement

**Summary**: Refactored the parent storybooks page (`/parent/storybooks`) to use server-side API endpoints instead of direct client-side Firestore queries. This significantly improves page load times for parents with many storybooks.

**Problem**: The storybooks page was making O(n×m) Firestore queries where n=stories and m=pages per story. For each storybook, it queried all pages to calculate thumbnails and audio status, causing slow load times.

**Solution**:
1. Created `/api/parent/storybooks` endpoint that returns document-level data without page queries
2. Created `/api/parent/storybooks/thumbnails` endpoint for incremental thumbnail/audio loading
3. Added `thumbnailUrl` field to `StoryBookOutput` type for caching cover images
4. Thumbnails are now cached on the storybook document when fetched, improving future load times

**Loading Strategy**:
- Initial load: Returns storybook list immediately with basic metadata
- Incremental: Thumbnails and audio status loaded asynchronously after render
- Caching: Thumbnails cached on document for faster subsequent loads

**Files Created**:
- `src/app/api/parent/storybooks/route.ts` - Main storybooks list API
- `src/app/api/parent/storybooks/thumbnails/route.ts` - Batch thumbnail fetching

**Files Modified**:
- `src/lib/types.ts` - Added `thumbnailUrl` field to `StoryBookOutput`
- `src/app/parent/storybooks/page.tsx` - Refactored to use API endpoints

**Documentation Updated**:
- `docs/API.md` - Added new endpoint documentation
- `docs/SCHEMA.md` - Added storybooks subcollection schema

---

#### `da8dd91` - Fix title page duplication in two-leaf spread PDFs

**Type**: Bug Fix

**Summary**: Fixed an issue where title pages (and blank pages) were being rendered twice in two-leaf spread layouts. Title pages should only generate one PDF page, not two.

**Root Cause**: When `leavesPerSpread === 2`, the interior PDF renderer was creating two PDF pages for every content item, including title pages and blank pages. However, these single-content pages don't have separate text/image boxes assigned to different leaves - they should remain as single pages.

**Changes**:
- Title pages and blank pages now generate 1 PDF page regardless of spread mode
- Only inside pages (text/image content) generate 2 PDF pages in two-leaf spread mode
- Updated page count calculation to correctly account for mixed single/spread pages
- Updated truncation logic to handle mixed page types
- Improved logging to show breakdown of single-page vs spread items

**Files Modified**:
- `src/app/api/storyBook/printable/route.ts` - Fixed interior PDF rendering and page count logic

---

#### `8e02594` - Fix AI Models config field-level auto-seeding

**Type**: Bug Fix

**Summary**: Fixed issue where Firestore document existed but was missing model configuration fields, causing "undefined" model errors.

**Root Cause**: The initial auto-seed only wrote `availabilityCheck`, `createdAt`, and `createdBy` fields, but not the actual model configuration fields (`imageGenerationModel`, etc.).

**Changes**:
- Build config with explicit field-by-field defaults (not spread merge)
- Auto-seed model fields even when document exists but is missing them
- Check for `!docData?.imageGenerationModel` to detect incomplete documents

**Files Modified**:
- `src/app/api/admin/ai-models/route.ts` - Field-level default handling
- `src/app/api/admin/ai-models/check-availability/route.ts` - Same fix

---

#### `b819ad2` - Fix AI Models admin page errors and add auto-seeding

**Type**: Bug Fix

**Summary**: Fixed errors on the `/admin/ai-models` page and added auto-seeding of the Firestore configuration document.

**Issues Fixed**:
- "Failed to load configuration" error on page load when no Firestore document existed
- "Cannot use undefined as a Firestore value" error when running availability check
- Ensured all model values have defaults to prevent undefined values

**Changes**:
- Auto-seed `systemConfig/aiModels` document with defaults on first admin access
- Sanitize issue objects before storing to Firestore (prevent undefined values)
- Added fallback to defaults for any missing model configuration values
- Updated CLAUDE.md with explicit triggers for when SYSTEM_DESIGN.md must be updated

**Files Modified**:
- `src/app/api/admin/ai-models/route.ts` - Auto-seed on first access
- `src/app/api/admin/ai-models/check-availability/route.ts` - Sanitize issues, use default values
- `CLAUDE.md` - Added explicit SYSTEM_DESIGN.md update triggers

---

#### `9e21034` - Add Development Todo List feature

**Type**: Feature

**Summary**: Added a development todo list to the admin Development page that tracks work items for production readiness. Both admins and Claude can add items to this list.

**Features**:
- Todo list UI with add/edit/delete functionality
- Markdown support for descriptions with live preview
- Status tracking (a2a0dbe, in_progress, partial, completed)
- Priority levels (low, medium, high)
- Categories for organization
- "Copy for Claude" button to format todos for pasting to AI
- Collapsible descriptions with hover preview
- Track who created/completed items (admin vs Claude)

**Files Created**:
- `src/app/api/admin/dev-todos/route.ts` - CRUD API endpoints
- `src/components/admin/DevTodoList.tsx` - UI component

**Files Modified**:
- `src/lib/types.ts` - Added DevTodo, DevTodoStatus, DevTodoPriority types
- `src/app/admin/dev/page.tsx` - Added DevTodoList component
- `CLAUDE.md` - Added instructions for Claude to add dev todos
- `docs/SCHEMA.md` - Added devTodos collection documentation
- `docs/API.md` - Added dev-todos API endpoint documentation

---

#### `10dcd9f` - Remove environment variable override for AI model configuration

**Type**: Simplification

**Summary**: Removed support for `STORYBOOK_IMAGE_MODEL` environment variable override. AI model configuration is now only controlled via the Firestore `systemConfig/aiModels` document and the admin UI at `/admin/ai-models`.

**Changes**:
- Removed env var check from `getImageGenerationModel()`
- Removed env override display from admin UI
- Updated documentation to remove env var priority note

**Files Modified**:
- `src/lib/ai-model-config.ts` - Removed env var override
- `src/app/api/admin/ai-models/route.ts` - Removed envOverrides from response
- `src/app/admin/ai-models/page.tsx` - Removed env override display
- `docs/SCHEMA.md` - Removed env var priority note

---

#### `417aec4` - Fix AI Models page and improve error handling

**Type**: Bug Fix

**Summary**: Fixed multiple issues with the AI Models admin page and improved error handling for image generation failures.

**Fixes**:
1. Fixed misleading "Rate limit exceeded" error when the wrong model was being used for image generation (the pattern 'rate' was matching 'aspect ratio')
2. Fixed AI Flow Log not capturing model name on error logs (now stored at top level)
3. Fixed "Cannot read properties of undefined (reading 'replace')" error in Check Availability
4. Added null-safety for model name handling in admin page

**Files Modified**:
- `src/ai/flows/story-image-flow.ts` - Fixed error classification and added model config error handling
- `src/lib/ai-flow-logger.ts` - Always store model name at top level for visibility
- `src/app/admin/ai-models/page.tsx` - Added null-safety for model names
- `src/app/api/admin/ai-models/check-availability/route.ts` - Added null-safety

---

### 2026-01-16

#### `c1d32d4` - Fix AI Models page null check and add nav button to admin

**Type**: Bug Fix

**Summary**: Fixed undefined config access in AI Models page and added AI Models button to admin dashboard.

**Files Modified**:
- `src/app/admin/ai-models/page.tsx`
- `src/app/admin/page.tsx`

---

#### `8b359e4` - Add AI Models admin page and central model configuration

**Type**: Feature, Bug Fix

**Summary**: Fixed image generation failure caused by deprecated `gemini-2.5-flash-image-preview` model (deprecated January 15, 2026). More importantly, created an admin page to manage AI model configuration and check model availability, preventing future deprecation surprises.

**Problem Solved**: Model names were hardcoded across 9+ files with no monitoring for deprecation. When Google deprecated the preview model, all image generation failed with 404 errors and no alerting occurred.

**Solution**:
1. Central configuration in Firestore (`systemConfig/aiModels`) with 1-minute caching
2. Admin UI at `/admin/ai-models` to view/change model selections
3. Availability checking against Google AI API (`listModels` endpoint)
4. Integration with maintenance alerting for model issues
5. Environment variable override preserved for deployment flexibility

**Changes**:
- Created central AI model config module with caching
- Created admin UI page with model configuration and availability checking
- Created API endpoints for model config CRUD and availability checking
- Updated all 9 image generation flows to use central config
- Added AIModelsConfig types and defaults
- Documented new schema and API routes

**Files Created**:
- `src/lib/ai-model-config.ts` - Central config module with caching
- `src/app/admin/ai-models/page.tsx` - Admin UI page
- `src/app/api/admin/ai-models/route.ts` - GET/PUT config API
- `src/app/api/admin/ai-models/check-availability/route.ts` - Check availability API

**Files Modified**:
- `src/lib/types.ts` - Added AIModelsConfig, AIModelAvailabilityCheck, GoogleAIModelInfo types
- `src/ai/flows/story-image-flow.ts` - Use central config
- `src/ai/flows/avatar-flow.ts` - Use central config
- `src/ai/flows/actor-exemplar-flow.ts` - Use central config
- `src/ai/flows/character-avatar-flow.ts` - Use central config
- `src/ai/flows/image-style-sample-flow.ts` - Use central config
- `src/ai/flows/avatar-animation-flow.ts` - Use central config
- `src/ai/flows/story-exemplar-generation-flow.ts` - Use central config
- `src/ai/flows/story-actor-avatar-flow.ts` - Use central config
- `src/ai/flows/story-output-type-image-flow.ts` - Use central config
- `docs/SCHEMA.md` - Added systemConfig/aiModels documentation
- `docs/API.md` - Added new API routes

---

#### `0c2be78` - Fix postcode lookup to use correct getAddress.io API flow

**Type**: Bug Fix

**Summary**: Fixed postcode lookup to use the correct getAddress.io Autocomplete + Get API flow instead of the deprecated Find endpoint. The Find endpoint was returning 404 for all postcodes.

**Changes**:
- Changed from `/find/{postcode}` endpoint to `/autocomplete/{postcode}` for suggestions
- Added `/get/{id}` calls to fetch full address details for each suggestion
- Limited to 10 addresses per postcode to avoid rate limits
- Added proper types for Autocomplete and Get API responses

**Files Modified**:
- `src/app/api/postcode/lookup/route.ts`

---

### 2026-01-14

#### `1ef4eee` - Smarter image scaling with distortion threshold

**Type**: Enhancement

**Summary**: Improved image rendering in PDF boxes with a smart distortion threshold approach. If stretching the image to fill the box requires less than 10% distortion, it fills the box completely. If more than 10% distortion would be needed, it shrinks to fit while maintaining aspect ratio.

**Changes**:
- Calculate distortion percentage when comparing image and box aspect ratios
- Fill box completely if distortion is ≤10% (imperceptible stretching)
- Shrink to fit with centering if distortion would be >10%
- Added detailed logging showing fill mode and distortion percentage

**Files modified**:
- `src/app/api/storyBook/printable/route.ts` - Smart image scaling logic

---

#### `6f9889c` - Fix two-leaf spread, image aspect ratio, and add custom fonts

**Type**: Bug fix, Enhancement

**Summary**: Fixed PDF generation issues and added custom Google Fonts support:
1. Combined PDF was rendering both text and image on the same page instead of creating a two-page spread
2. Images in constrained boxes were being stretched to fill the box, distorting aspect ratio
3. Added 6 child-friendly Google Fonts (Comic Neue, Nunito, Patrick Hand, Quicksand, Lexend) with full TTF embedding
4. Expanded PDF Base 14 fonts from 4 to all 12 text variants

**Changes**:
- Added `isTwoLeafSpread` check to `renderCombinedPdf` function
- Non-cover pages now create two PDF pages when `leavesPerSpread === 2`
- Each leaf renders its designated content (text on leaf 1, image on leaf 2)
- Cover pages remain single pages as before
- Images in boxes now shrink to fit while maintaining aspect ratio
- Images are centered within their designated box
- Installed `@pdf-lib/fontkit` for custom font embedding
- Added child-friendly Google Fonts TTF files to `public/fonts/`
- Created `embedFont()` function to handle both standard and custom fonts
- Expanded `getStandardFont()` to support all PDF Base 14 fonts
- Updated print layouts admin UI with 18 font options (6 custom + 12 standard)

**Files modified**:
- `src/app/api/storyBook/printable/route.ts` - Two-leaf spread logic, aspect-ratio-preserving image rendering, custom font support
- `src/app/admin/print-layouts/page.tsx` - Added all font options to the font selector
- `public/fonts/` - Added 6 Google Font TTF files (Comic Neue, Nunito, Patrick Hand, Quicksand, Lexend)
- `package.json` - Added `@pdf-lib/fontkit` dependency

---

#### `4759c70` - Add print layout selector to Print Options dialog

**Type**: Feature

**Summary**: Added ability for parents to select a different print layout when viewing Print Options for a storybook. The storybook's default layout (set during creation) is shown initially, but parents can choose any available layout and regenerate PDFs with different dimensions/formatting.

**Changes**:
- Added print layouts query to parent storybooks page
- Added layout selector dropdown to Print Options dialog
- Shows default layout with "(default)" indicator
- Other layouts show dimensions (e.g., "8" × 10"")
- Regenerate PDFs uses selected layout (or reverts to default)
- Selected layout resets when dialog opens

**Files modified**:
- `src/app/parent/storybooks/page.tsx` - Added layout selector and related state

---

#### `36c1238` - Fix PDF rendering to respect textBoxEnabled/imageBoxEnabled flags

**Type**: Bug fix

**Summary**: Fixed PDF generation routes to properly check the `textBoxEnabled` and `imageBoxEnabled` flags from the print layout configuration. Previously, even when text box was disabled for a page type (e.g., front cover), the PDF would still render text over the image using default positioning.

**Changes**:
- Added `imageEnabled` and `textEnabled` checks before rendering content
- These flags are now combined with the existing leaf targeting logic
- Updated debug logging to show enabled states

**Files modified**:
- `src/app/api/storyBook/printable/route.ts` - Added enabled flag checks
- `src/app/api/printStoryBooks/[printStoryBookId]/generate-pdfs/route.ts` - Added enabled flag checks

---

#### `c3204b0` - Fix actor extraction in pagination and exemplar flows

**Type**: Bug fix

**Summary**: Fixed the `storyPaginationFlow` and `storyExemplarGenerationFlow` to extract actor IDs from story text when `story.actors` is empty. This ensures wizard stories (and other legacy stories) get proper character context during pagination and exemplar generation.

**Issues Fixed**:
1. **Pagination showing "No actors found"** - Pagination only looked at `story.actors` which may not be set
2. **Exemplars only generated for main child** - Same issue, non-child characters were skipped

**Fix**:
- Added `extractEntityIds()` function to both flows to extract `$$id$$` placeholders from story text
- If `story.actors` is empty, fall back to extracting IDs from story text
- Always ensure `childId` is included as first actor
- Added debug logging to track actor ID source

**Files modified**:
- `src/ai/flows/story-pagination-flow.ts` - Added fallback actor extraction
- `src/ai/flows/story-exemplar-generation-flow.ts` - Added fallback actor extraction

---

#### `8d6a39e` - Unify Story Wizard post-generation with other generators

**Type**: Bug fix / Architecture improvement

**Summary**: Fixed the Story Wizard flow to trigger the same post-generation tasks as other story generators. Previously, wizard stories were created directly without calling `/api/storyCompile`, which meant they missed out on synopsis generation, AI voice narration, cast avatar generation, and title regeneration.

**Issues Fixed**:
1. **Cast Avatar not auto-generated** - Wizard stories now trigger `storyActorAvatarFlow`
2. **Synopsis not generated** - Wizard stories now get a proper synopsis via `storyCompileFlow`
3. **AI Voice not auto-generated** - Wizard stories now trigger `storyAudioFlow`
4. **Title generation status missing** - Wizard stories now have proper generation status fields

**Technical Details**:
- After wizard completes (state='finished'), the client now calls `/api/storyCompile` before redirecting to style selection
- The `storyCompileFlow` already had wizard mode handling (lines 295-417) which generates synopsis and sets up generation status fields
- The `/api/storyCompile` route's `after()` block triggers parallel background tasks: audio, cast avatar, and title generation
- This ensures all story generators produce consistent data structures and trigger the same post-generation flows

**Files modified**:
- `src/app/kids/create/page.tsx` - Added storyCompile call after wizard completion

---

#### `4bac32f` - Fix PDF page count calculation for dual-leaf spreads

**Type**: Bug fix

**Summary**: Fixed the page count calculation in the printable PDF generation route to correctly account for `leavesPerSpread`. When a layout uses 2 leaves per spread, each content item generates 2 PDF pages, which must be factored into the padding calculation for Mixam's multiple-of-4 requirement.

**Changes**:
- Content page count now multiplies by `pdfPagesPerContent` (2 for dual-leaf, 1 for single)
- Truncation logic correctly converts PDF pages back to content items
- Added detailed logging showing the full page breakdown calculation
- Fixed metadata to report correct `pageCount` and `contentPageCount` values

**Files modified**:
- `src/app/api/storyBook/printable/route.ts` - Fixed calculation and added logging

---

#### `bf8e978` - Add Q&A animations system with sound effects

**Type**: Feature

**Summary**: Implemented a complete Q&A animation system for story creation. When a child answers a question, non-selected answers animate off-screen with sound effects, followed by the selected answer celebrating and exiting. This engages children during the waiting period while the next question is being generated.

**Features**:
1. **10 Exit Animations**: Slide left/right/up/down, shrink, spin, bounce, float, explode, fade
2. **1 Selection Animation**: Celebrate with wiggle, then slide right
3. **Sound Effects**: ElevenLabs text-to-sound-effects integration for each animation
4. **Writer Portal**: New admin page at `/admin/answer-animations` to configure animations:
   - Edit duration and easing
   - Generate sound effects via ElevenLabs
   - Test button to preview animation with sound
5. **Story Browser Integration**: Animations play automatically when child selects an answer

**Files created**:
- `src/lib/animation-presets.ts` - Default animation CSS definitions
- `src/app/api/soundEffects/seed/route.ts` - Seed default animations to Firestore
- `src/app/api/soundEffects/generate/route.ts` - Generate sound effects via ElevenLabs
- `src/app/admin/answer-animations/page.tsx` - Writer portal animation manager
- `src/components/story/animated-choice-button.tsx` - Choice button with animation support

**Files modified**:
- `src/lib/types.ts` - Added `AnswerAnimation` types
- `src/components/story/story-browser.tsx` - Integrated animation playback on answer selection
- `src/app/writer/page.tsx` - Added link to answer animations admin page
- `firestore.rules` - Added rules for `answerAnimations` collection (v20)
- `docs/SCHEMA.md` - Documented `answerAnimations` collection
- `docs/API.md` - Documented sound effects API routes

---

#### `376b9b8` - Add print layout enhancements: enabled toggles, leaf selection, duplicate/delete

**Type**: Feature

**Summary**: Enhanced print layouts with three major features:
1. **Text/Image Box Toggles**: Each page type (cover, back cover, inside, title) now has enable/disable toggles for text boxes and image boxes, allowing layouts that omit either element
2. **Leaf Selection for Two-Page Spreads**: When a layout uses 2 leaves per spread, the admin can specify which leaf (1=left, 2=right) each text box and image box should appear on. PDF generation creates two pages per content item, placing content on the correct leaf.
3. **Duplicate/Delete Layouts**: Added buttons to duplicate (creates copy with "(Copy)" suffix) and delete print layouts

**Files modified**:
- `src/lib/types.ts` - Added `textBoxEnabled` and `imageBoxEnabled` to `PageLayoutConfig`
- `src/lib/print-layout-utils.ts` - Updated `getLayoutForPageType()` to respect enabled flags
- `src/app/admin/print-layouts/page.tsx` - Added toggle switches, leaf dropdowns, duplicate/delete buttons
- `src/app/api/printStoryBooks/[printStoryBookId]/generate-pdfs/route.ts` - Added `targetLeaf` parameter and two-leaf spread rendering
- `src/app/api/storyBook/printable/route.ts` - Added `targetLeaf` parameter and two-leaf spread rendering
- `docs/SCHEMA.md` - Documented new fields and types

---

### 2026-01-12

#### `3c239df` - Add hover-to-fade on storybook player text panel

**Type**: Enhancement

**Summary**: Added a hover effect to the text panel in the immersive storybook player. When users hover over the text overlay, it fades to 10% opacity, allowing the image underneath to be seen more clearly.

**Files modified**:
- `src/components/book-reader/immersive-player.tsx` - Added `transition-opacity duration-300 hover:opacity-10` classes

---

#### `f2d0173` - Improve exemplar generation prompt for better context

**Type**: Enhancement

**Summary**: Improved the character reference sheet (exemplar) generation prompt in several ways:
1. Removed assumption that all characters have hair ("hair framing the face" → just "eyes, eyebrows, nose, mouth, ears")
2. Made age guidance dynamic based on the main child's actual age (e.g., "3 years old") instead of hardcoded "young children"
3. Added story synopsis to the prompt so the generator can choose appropriate clothing and accessories for the story's context

**Changes**:
- Added `childAge` and `synopsis` parameters to `generateExemplarForActor()` function
- Calculate child's age from their `dateOfBirth` (displays as "X months old" or "X years old")
- Include story synopsis section when available with guidance for clothing choices
- Added conditional "if the character has hair" qualifier to hair consistency requirement

**Files modified**:
- `src/ai/flows/story-exemplar-generation-flow.ts` - Updated prompt and function parameters

---

#### `30456a1` - Remove redundant exemplarImage URLs from character JSON

**Type**: Optimization

**Summary**: Removed the redundant `exemplarImage` URL field from the character JSON in image generation prompts. The exemplar images are already attached as actual images to the prompt and mapped via the `IMAGE-TO-CHARACTER MAPPING` text section, so including the URL as text was redundant and wasted tokens.

**Before**: Character JSON included both `"images": []` and `"exemplarImage": "https://..."` when exemplars were used.

**After**: Character JSON only includes `"images": []` when exemplars are used. The model maps images to characters via the explicit text mapping section.

**Files modified**:
- `src/ai/flows/story-image-flow.ts` - Removed `exemplarImage` field from `ActorData` type and `buildActorData()` function

---

#### `5ac7334` - Fix exemplar image mapping and add AI log export

**Type**: Bug Fix / Enhancement

**Summary**: Fixed two issues with exemplar images in storybook generation:
1. All exemplars were being passed to every page, even when only one character appeared on a page
2. When multiple characters were on a page, the model had no way to know which exemplar belonged to which character

Also added selection and export functionality to the AI Flow Logs admin page.

**Changes**:

1. **Per-page exemplar filtering** (`images/route.ts`):
   - Now filters `actorExemplarUrls` to only include actors that appear on each specific page
   - Prevents passing 4 exemplars when only 1 character is on the page

2. **Ordered exemplar tracking** (`story-image-flow.ts`):
   - `buildActorsJson` now returns `{ json, orderedExemplars }` where `orderedExemplars` tracks actor ID, display name, and URL in order
   - New `BuildActorsResult` type to capture this structured return value

3. **Explicit image-to-actor mapping in prompt** (`story-image-flow.ts`):
   - Prompt now includes explicit mapping like:
     ```
     IMAGE-TO-CHARACTER MAPPING:
     - Image 2: Reference sheet for "Emma" ($$abc123$$)
     - Image 3: Reference sheet for "Fluffy" ($$def456$$)
     ```
   - Removed `exemplarImages: string[]` param in favor of `orderedExemplars` which preserves actor identity
   - Removed redundant `hasExemplars` param (now derived from `loadedExemplars.length > 0`)

4. **AI Flow Logs export** (`ai-logs/page.tsx`):
   - Added checkbox selection to each log row
   - Added toolbar with Select All/Deselect All, Copy JSON, and Download buttons
   - Allows exporting selected logs for diagnostic analysis

**Files modified**:
- `src/app/api/storybookV2/images/route.ts`
- `src/ai/flows/story-image-flow.ts`
- `src/app/admin/ai-logs/page.tsx`

---

#### `68a7d2e` - Add storyId and storybookId to AI flow logs

**Type**: Enhancement

**Summary**: Added `storyId` and `storybookId` fields to AI flow log entries for storybook-related flows. This makes it easier to trace and debug flows by filtering logs to a specific story or storybook.

**Changes**:
1. **ai-flow-logger.ts**:
   - Added optional `storyId` and `storybookId` parameters to `LogAIFlowParams`
   - Writes these fields to log documents when provided

2. **story-image-flow.ts**:
   - Added `storyId` and `storybookId` to `CreateImageParams` type
   - Passes these IDs through to all `logAIFlow` calls (success, failure, and error cases)

3. **story-exemplar-generation-flow.ts**:
   - Added `storybookId` to `generateExemplarForActor` parameters
   - Passes both IDs to all `logAIFlow` calls

**Files modified**:
- `src/lib/ai-flow-logger.ts`
- `src/ai/flows/story-image-flow.ts`
- `src/ai/flows/story-exemplar-generation-flow.ts`

---

#### `5f23cfe` - Fix exemplar URLs not being used for image generation

**Type**: Bug Fix

**Summary**: Fixed a race condition where exemplar images were generated successfully but not passed to the image generation flow. When the exemplar status was 'ready' but the storybook data had been read before the URLs were written, the images route would skip waiting and use stale (empty) URL data.

**Root Cause**: The images route reads storybook data once at the start, then checks exemplar status. If status is 'ready' (exemplars completed), it assumes the URLs are available in that initial read. But if the data was read just before exemplars finished writing, the URLs would be missing.

**Changes**:
1. **images/route.ts**:
   - Added re-read logic when exemplar status is 'ready' but URLs are empty
   - Logs when this race condition is detected and corrected
   - Ensures the latest `actorExemplarUrls` is always used

**Files modified**:
- `src/app/api/storybookV2/images/route.ts`

---

#### `b6f6014` - Add exemplar layout description to image generation prompts

**Type**: Enhancement

**Summary**: Updated the image generation prompts to include a detailed description of the exemplar reference sheet layout (2x2 grid with face close-up in top-left). Emphasizes that the face close-up is critical for facial feature matching to maintain character consistency across all generated images.

**Changes**:
1. **story-image-flow.ts**:
   - Updated exemplar instructions in `createImage()` to describe actual 2x2 grid layout
   - Added specific guidance for each quadrant (face close-up, front, 3/4, back)
   - Added CRITICAL emphasis that face close-up in top-left is the most important reference
   - Instructs AI to match facial features (eyes, nose, mouth, hair, skin tone) exactly
   - Updated character list instruction to mention paying special attention to face close-up

**Files modified**:
- `src/ai/flows/story-image-flow.ts`

---

#### `9d4dc02` - Put face close-up first in exemplar layout

**Type**: Enhancement

**Summary**: Moved the face close-up to the TOP-LEFT (first) position in the exemplar reference sheet since the face is the most important element for character recognition and consistency. Emphasized that face matching is critical for character recognition across scenes.

**Changes**:
1. **story-exemplar-generation-flow.ts**:
   - Moved FACE CLOSE-UP from bottom-right to TOP-LEFT (first quadrant)
   - Reordered quadrant details to list face first "in order of importance"
   - Added "THE FACE IS THE MOST IMPORTANT ELEMENT" header before layout
   - Emphasized facial feature matching in requirements
   - Added note that face close-up is "critical for ensuring the character is recognizable in every scene"

**New layout** (2x2 grid with face first):
```
┌─────────────────┬─────────────────┐
│   TOP-LEFT:     │   TOP-RIGHT:    │
│   FACE CLOSE-UP │   FRONT VIEW    │
│   (HEAD ONLY)   │   (full body)   │
├─────────────────┼─────────────────┤
│   BOTTOM-LEFT:  │   BOTTOM-RIGHT: │
│   3/4 VIEW      │   BACK VIEW     │
│   (full body)   │   (full body)   │
└─────────────────┴─────────────────┘
```

**Files modified**:
- `src/ai/flows/story-exemplar-generation-flow.ts`

---

#### `5ac7334` - Wait for exemplar generation before image generation

**Type**: Fix

**Summary**: The images route now waits for exemplar generation to complete before starting page image generation. Previously, if the images endpoint was called while exemplar generation was still running, it would proceed without the exemplars and fall back to using photos. Now it polls for up to 2 minutes waiting for exemplars to be ready, ensuring character reference sheets are used for consistent character depiction.

**Changes**:
1. **images/route.ts**:
   - Added polling loop that waits for `exemplarGeneration.status` to become 'ready' or 'error'
   - Polls every 3 seconds for up to 2 minutes
   - Falls back to photos if exemplars time out or fail
   - Improved logging to show wait progress

**Files modified**:
- `src/app/api/storybookV2/images/route.ts`

---

#### `5ac7334` - Include failure reasons in AI flow logs

**Type**: Fix

**Summary**: AI flow logs now include response metadata and failure reasons even when the AI call fails or returns no usable output. This allows the admin UI to display why image generation failed (e.g., safety filters, no image returned).

**Changes**:
1. **ai-flow-logger.ts**:
   - Always include response metadata (text, finishReason, finishMessage, model) even for errors/failures
   - Always include usage data even for errors/failures
   - Added 'failure' status for calls that complete but return no usable output

2. **ai-logs/page.tsx**:
   - Display `failureReason` field with amber styling for failures
   - Display `finishReason` and `finishMessage` for non-success statuses

3. **types.ts**:
   - Added 'failure' to AIFlowLog status union type
   - Added `failureReason` field to AIFlowLog
   - Added `finishMessage` to response object
   - Made response fields nullable to match actual data

**Files modified**:
- `src/lib/ai-flow-logger.ts`
- `src/app/admin/ai-logs/page.tsx`
- `src/lib/types.ts`

---

#### `aca4fe5` - Add title text to cover page images

**Type**: Enhancement

**Summary**: Updated front cover image generation to include the story title and author name rendered directly in the image. Uses best practices for AI text generation: specifying exact text in quotes, requesting specific placement, emphasizing legibility, and requesting child-friendly fonts.

**Changes**:
1. **story-image-flow.ts**:
   - Added `storyTitle` and `mainChildName` parameters to `CreateImageParams`
   - Front cover prompt now includes explicit text rendering requirements
   - Title must be placed at top with large, clear, legible letters
   - Author credit ("by [Name]") placed below title
   - Emphasis on correct spelling and child-friendly fonts

**Text rendering best practices applied**:
- Exact text specified in quotes
- Specific placement instructions (top of image)
- Request for legible, rounded fonts
- Contrasting colors requirement
- Spelling verification instruction

**Files modified**:
- `src/ai/flows/story-image-flow.ts`

---

#### `68fc643` - Improve cover page image generation prompt

**Type**: Enhancement

**Summary**: Improved the AI prompt for generating front and back cover images. The prompts now explicitly instruct the AI to create a book cover with specific composition requirements, include the full story synopsis for context, and leave space for title overlay.

**Changes**:
1. **story-image-flow.ts**: Added page-kind-specific prompt handling for `cover_front` and `cover_back`. Front covers get explicit instructions about composition, leaving space for title, and capturing the story's spirit. Back covers get instructions for a warm concluding scene.
2. **story-page-flow.ts**: Enhanced `buildFrontCoverImagePrompt` to provide richer context including the story title, full synopsis, and visual direction guidance.
3. **story-exemplar-generation-flow.ts**: Fixed invalid aspect ratio (2:1 → 21:9) for exemplar reference sheets.

**Files modified**:
- `src/ai/flows/story-image-flow.ts`
- `src/ai/flows/story-page-flow.ts`
- `src/ai/flows/story-exemplar-generation-flow.ts`

---

#### `866f8fa` - Add admin button to delete exemplar images

**Type**: Feature

**Summary**: Added admin UI and API endpoint to delete all exemplar images from Firebase Storage. Exemplars are temporary reference images used during page generation and can be safely deleted once all storybook pages are generated.

**Changes**:
1. **New API endpoint**: `/api/admin/cleanup-exemplars` - GET returns count of exemplar files, DELETE removes all exemplar files from storage
2. **Admin cleanup page**: Added "Exemplar Images (Storage)" section with Check Count and Delete All buttons

**Files created**:
- `src/app/api/admin/cleanup-exemplars/route.ts`

**Files modified**:
- `src/app/admin/cleanup/page.tsx`

---

#### `2d0bb31` - Simplify exemplar generation flow

**Type**: Refactor

**Summary**: Simplified exemplar generation to run immediately after pagination completes, in parallel with audio generation. Each actor now gets their own AI flow call, producing individual entries in `aiFlowLogs`. The images route no longer triggers exemplar generation - it simply uses whatever exemplar URLs are already stored.

**Changes**:
1. **New flow**: `storyExemplarGenerationFlow` - generates exemplar images for all actors in a storybook in parallel, stores URLs directly on the storybook document
2. **pages/route.ts**: Now triggers exemplar generation in parallel with audio after pagination completes
3. **images/route.ts**: Simplified to read `actorExemplarUrls` from storybook instead of calling exemplars endpoint
4. **story-image-flow.ts**: Changed `actorExemplars` (IDs) to `actorExemplarUrls` (URLs) - no longer needs to load exemplar documents from Firestore
5. **types.ts**: Added `actorExemplarUrls` field to `StoryBookOutput`, deprecated `actorExemplars`

**New flow sequence**:
- Pagination completes
- In parallel: Audio generation + Exemplar generation (one AI call per actor)
- Image generation uses stored exemplar URLs (or falls back to photos if not ready)

**Files created**:
- `src/ai/flows/story-exemplar-generation-flow.ts`

**Files modified**:
- `src/app/api/storybookV2/pages/route.ts`
- `src/app/api/storybookV2/images/route.ts`
- `src/ai/flows/story-image-flow.ts`
- `src/lib/types.ts`

---

#### `25914e6` - Mark image generation failures clearly in AI flow logs

**Type**: Enhancement

**Summary**: Added `isFailure` and `failureReason` parameters to AI flow logging. When an image generation flow receives a response from the model but no image is returned (e.g., due to content filtering or safety blocks), the log entry is now marked with `status: 'failure'` instead of `status: 'success'`, and includes the specific failure reason.

**Changes**:
1. **ai-flow-logger.ts**: Added new parameters `isFailure` (boolean) and `failureReason` (string) to explicitly mark failures without an exception. When `isFailure=true`, sets `status: 'failure'` and stores the `failureReason`.
2. **All image generation flows**: Updated to pass `isFailure: true` and detailed `failureReason` when the model returns a response but no image. The failure reason includes `finishReason`, `finishMessage`, and any text response from the model.

**Files modified**:
- `src/lib/ai-flow-logger.ts` - Add isFailure and failureReason parameters
- `src/ai/flows/story-image-flow.ts` - Mark no-media responses as failures
- `src/ai/flows/actor-exemplar-flow.ts` - Mark no-media responses as failures
- `src/ai/flows/avatar-flow.ts` - Mark no-media responses as failures
- `src/ai/flows/character-avatar-flow.ts` - Mark no-media responses as failures
- `src/ai/flows/story-actor-avatar-flow.ts` - Mark no-media responses as failures
- `src/ai/flows/story-output-type-image-flow.ts` - Mark no-media responses as failures
- `src/ai/flows/image-style-sample-flow.ts` - Mark no-media responses as failures

---

#### `d555660` - Fix duplicate AI flow logs and add exemplar debugging

**Type**: Bug Fix

**Summary**: Fixed duplicate logging in storyImageFlow and added debugging for exemplar generation.

**Changes**:
1. **Fixed duplicate logs**: storyImageFlow was logging twice for each successful image generation (once in retry loop, once after upload). Now only logs once after upload for successful cases, while still logging failures/retries for debugging.
2. **Added exemplar debugging**: Added log message showing which exemplar IDs are being passed to image generation to help diagnose why exemplars aren't being used.

**Files modified**:
- `src/ai/flows/story-image-flow.ts` - Move success logging outside retry loop
- `src/app/api/storybookV2/images/route.ts` - Add exemplar debugging log

---

#### `d631bca` - Handle TTS directive tags based on ElevenLabs API version

**Type**: Enhancement

**Summary**: Updated text normalization to handle ElevenLabs TTS directive tags (like `[emphasis]`, `[British accent]`) differently based on the API version:
- Display text: Always strips `[...]` tags (they're not meant for users to see)
- TTS with v2: Strips `[...]` tags (v2 doesn't support them)
- TTS with v3: Keeps `[...]` tags and adds `[British accent]` prefix

**Changes**:
- `replacePlaceholdersInText`: Now strips TTS directive tags for display
- `replacePlaceholdersForTTS`: Checks API version and handles tags accordingly
- Added new `stripTTSDirectiveTags` helper function
- v3 TTS now automatically prefixes text with `[British accent]`

**Files modified**:
- `src/lib/resolve-placeholders.server.ts`

---

#### `c8c284d` - Fix exemplar regeneration, duplicate generation, and actor data in prompts

**Type**: Bug Fix

**Summary**: Fixed multiple issues with image generation:
1. Exemplar route was returning early with empty actorExemplars when status was 'ready'
2. Concurrent requests to the images route could cause duplicate image generation
3. Actor JSON in prompts included both exemplarImage AND individual photos - now uses only exemplar when available
4. Prompt instructions now clearly direct the AI to use exemplar reference sheets vs photos

**Changes**:
- Added check for empty `actorExemplars` when status is 'ready' in exemplars route
- Added logging when regenerating due to empty actorExemplars
- Added guard to prevent concurrent image generation (returns 409 if already running)
- Modified `buildActorData` to return empty `images` array when `exemplarImage` is provided
- Updated prompt instructions to clearly explain which images are character reference sheets vs style examples

**Files modified**:
- `src/app/api/storybookV2/exemplars/route.ts` - Fixed early return condition
- `src/app/api/storybookV2/images/route.ts` - Added concurrent generation guard
- `src/ai/flows/story-image-flow.ts` - Fixed buildActorData and improved prompt instructions

---

#### `685f2a0` - Display imageUrl in AI flow logs and add pagination

**Type**: Enhancement

**Summary**: The AI flow logs admin page now displays generated images inline and supports pagination with a "Load More" button.

**Changes**:
- Added `imageUrl` field to `AIFlowLog` TypeScript type (was already being stored in Firestore)
- Admin AI logs page now displays the generated image when `imageUrl` is present
- Replaced real-time listener with paginated loading (50 logs per page)
- Added "Load More" button to fetch additional logs
- Shows count of displayed logs and indicates when all logs are shown

**Files modified**:
- `src/lib/types.ts` - Added `imageUrl` field to `AIFlowLog` type
- `src/app/admin/ai-logs/page.tsx` - Added image display and pagination

---

#### `64ca527` - Improve synopsis prompt to prevent truncated responses

**Type**: Fix

**Summary**: Updated the synopsis generation prompt to reduce truncated responses from Gemini. Added action trigger, positive framing for completion requirements, and explicit punctuation instruction.

**Changes**:
- Added "Now write the summary:" action trigger at the end of the prompt
- Changed negative instructions ("do not stop mid-sentence") to positive framing ("must be grammatically complete sentences")
- Added explicit "End with proper punctuation (period)" requirement
- Simplified and restructured prompt sections for clarity

**Files modified**:
- `src/ai/flows/story-compile-flow.ts` - Updated synopsis prompt in `generateSynopsis` function

---

### 2026-01-11

#### `33c6071` - Add imageUrl to AI flow logs for image generation

**Type**: Enhancement

**Summary**: All image generation flows now include the final uploaded image URL in their AI flow logs. This makes it easier to review generated images directly from the logs.

**Changes**:
- Added `imageUrl` parameter to `logAIFlow` function
- Updated all image generation flows to log the final image URL after upload:
  - `storyImageFlow` (including title and back cover images)
  - `actorExemplarFlow`
  - `characterAvatarFlow`
  - `avatarFlow`
  - `storyActorAvatarFlow`
  - `storyOutputTypeImageFlow`
  - `imageStyleSampleFlow`

**Files modified**:
- `src/lib/ai-flow-logger.ts` - Added `imageUrl` parameter
- `src/ai/flows/story-image-flow.ts` - Log with imageUrl after upload
- `src/ai/flows/actor-exemplar-flow.ts` - Log with imageUrl after upload
- `src/ai/flows/character-avatar-flow.ts` - Log with imageUrl after upload
- `src/ai/flows/avatar-flow.ts` - Log with imageUrl after upload
- `src/ai/flows/story-actor-avatar-flow.ts` - Log with imageUrl after upload
- `src/ai/flows/story-output-type-image-flow.ts` - Log with imageUrl after upload
- `src/ai/flows/image-style-sample-flow.ts` - Log with imageUrl after upload

---

#### `3133b9e` - Fix exemplars not being generated when actorExemplars is empty

**Type**: Bug fix

**Summary**: Fixed a bug where exemplar character reference sheets were not being generated if `exemplarGeneration.status` was already 'ready' but the `actorExemplars` mapping was empty. This could happen if exemplar generation had been marked complete but no actual exemplars were created.

**Root cause**: The condition to generate exemplars only checked if `exemplarGeneration.status !== 'ready'`, but didn't verify that `actorExemplars` actually contained entries.

**Fix**: Now also regenerates exemplars if status is 'ready' but `actorExemplars` is empty.

**Files modified**:
- `src/app/api/storybookV2/images/route.ts` - Updated condition to regenerate exemplars when mapping is empty

---

#### `2cad8c9` - Add exemplar character reference sheets for consistent character depiction

**Type**: Feature

**Summary**: Before generating storybook page images, the system now creates "exemplar" character reference sheets showing front, side, and back views of each actor in the selected art style. These reference sheets are used instead of individual photos, providing more consistent character appearance across all pages of the storybook.

**How it works**:
1. When storybook image generation starts, the system first generates an exemplar for each actor (child/character) in the story
2. Each exemplar is a single image showing the character from front, 3/4, and back views in the storybook's art style
3. Exemplars are cached per actor+style combination and reused across storybooks
4. If exemplar generation fails for any actor, the system falls back to the previous approach (using photos/avatars)

**Benefits**:
- More consistent character appearance across all pages of a storybook
- Reduced token usage (one exemplar image instead of multiple photos)
- Characters appear in the art style from the start (not adapted from photos each time)

**Data Model**:
- New `exemplars` collection stores generated character reference sheets
- `StoryBookOutput.exemplarGeneration` tracks exemplar generation status
- `StoryBookOutput.actorExemplars` maps actorId → exemplarId

**Files created**:
- `src/ai/flows/actor-exemplar-flow.ts` - Genkit flow for generating exemplar images
- `src/app/api/storybookV2/exemplars/route.ts` - API endpoint to orchestrate exemplar generation

**Files modified**:
- `src/lib/types.ts` - Added `ActorExemplar` type, updated `StoryBookOutput`
- `src/ai/flows/story-image-flow.ts` - Accept and use exemplar images in prompts
- `src/app/api/storybookV2/images/route.ts` - Generate exemplars before page images
- `docs/SCHEMA.md` - Document new `exemplars` collection

---

#### `e65512b` - Differentiate AI flow log names for cover images

**Type**: Improvement

**Summary**: Image generation for title/front cover and back cover pages now log with distinct flow names in AIFlowLog for easier identification and debugging.

**Changes**:
- Front cover (`cover_front`) images log as `storyImageFlow:createTitleImage`
- Back cover (`cover_back`) images log as `storyImageFlow:createBackImage`
- Content page images continue to log as `storyImageFlow:createImage`

**Files modified**:
- `src/ai/flows/story-image-flow.ts`

---

### 2026-01-09

#### `5ac7334` - Show placeholder and disable continue while character avatar generates

**Type**: UX Improvement

**Summary**: When a new character is introduced during story creation, the UI now shows a "?" icon placeholder and disables the Continue button until the character's avatar has been generated.

**Changes**:
- Avatar placeholder shows a `HelpCircle` (?) icon instead of a loading spinner
- "Creating avatar..." badge now includes a small spinning loader
- Continue button is disabled until avatar is ready
- Added helper text explaining the wait
- Added `requireAvatarForContinue` prop (defaults to true) for flexibility

**Files modified**:
- `src/components/story/character-introduction-card.tsx` - Updated avatar fallback and continue button logic

---

#### `9d3122a` - Fix audio generation not completing on serverless

**Type**: Bug Fix

**Summary**: Audio generation was failing silently on Firebase App Hosting because the fire-and-forget Promise pattern doesn't work reliably on serverless - the function can terminate before background work completes.

**Changes**:
- Replaced fire-and-forget Promise pattern with Next.js `after()` API
- The `after()` callback keeps the serverless function alive until audio generation completes
- Added character limit handling (5,000 chars) for ElevenLabs API
- Added more detailed logging throughout the audio flow

**Files modified**:
- `src/app/api/storyBook/audio/route.ts` - Use `after()` instead of floating Promise
- `src/ai/flows/story-audio-flow.ts` - Add character limit handling and improved logging

---

#### `d1378c3` - Fix synopsis generation producing truncated output

**Type**: Bug Fix

**Summary**: Synopsis generation was producing truncated responses like "Ezra and his" instead of complete sentences.

**Changes**:
- Created centralized `generateSynopsis()` helper function in story-compile-flow.ts
- Improved prompt with explicit completion requirements and example format
- Increased maxOutputTokens from 150 to 200
- Added validation to detect and handle truncated responses
- Added fallback for responses that don't end with proper punctuation
- Consolidated 3 duplicate synopsis generation blocks into single helper

**Files modified**:
- `src/ai/flows/story-compile-flow.ts` - Added generateSynopsis helper, refactored friends/wizard/gemini synopsis generation

---

#### `175aefc` - Fix storyMode not being set for wizard stories

**Type**: Bug Fix

**Summary**: Wizard-generated stories were failing to compile because the `storyMode` field was not being set on the session or story document. This caused the storyCompile flow to skip the wizard-specific path and fall through to the standard path which requires `storyTypeId` (which wizard sessions don't have).

**Root Cause**:
1. Session creation at `/story/start/wizard/page.tsx` did not include `storyMode: 'wizard'`
2. Story creation in `story-wizard-flow.ts` did not include `storyMode: 'wizard'`

**Impact**: For wizard-generated stories:
- Synopsis was not being generated (compile failed before reaching synopsis generation)
- No aiFlowLog for synopsis (compile failed before calling the AI)
- Cast avatar was not generated (compile failed before setting up actor avatar generation)
- Story card did not display the story generator type

**Fix**:
- Added `storyMode: 'wizard'` to session creation in wizard start page
- Added `storyMode: 'wizard'` to story payload in wizard flow

**Files modified**:
- `src/app/story/start/wizard/page.tsx` - Added storyMode to session creation
- `src/ai/flows/story-wizard-flow.ts` - Added storyMode to story payload

---

### 2026-01-08

#### `cd60d41` - Fix intermittent actor resolution in image generation

**Type**: Bug Fix

**Summary**: Fixed an intermittent issue where actors (children/characters) referenced in story pages were not being found during image generation. The image generation prompt would show only one actor (the main child) when multiple actors should have been included.

**Root Cause**: The `fetchEntityReferenceData` function used sequential queries - first checking the `characters` collection, then only checking `children` for IDs not found in characters. This sequential approach was unreliable and occasionally failed to find valid actors.

**Fix**: Aligned the query strategy with `story-page-flow.ts` by querying BOTH collections in parallel for ALL IDs:
- Uses `doc(id).get()` for each ID in both collections simultaneously
- More robust against intermittent Firestore issues
- Adds `safeGet` helper to gracefully handle invalid IDs

**Also fixed**:
- `fetchEntityAvatarsOnly` - same parallel query approach for back cover generation
- Child age now shows in months for children under 2 years (e.g., "8 months old" instead of "0 years old")

**Files modified**:
- `src/ai/flows/story-image-flow.ts` - Rewritten `fetchEntityReferenceData` and `fetchEntityAvatarsOnly` functions, improved age calculation

---

#### `8402c2b` - Persist music preference for children

**Type**: Feature

**Summary**: The "music off" setting now persists for each child. Previously, the music preference reset every time a child entered a new story generator flow.

**Changes**:
- Added `musicEnabled` field to `ChildProfile` type (defaults to `true` if not set)
- `StoryBrowser` component now:
  - Initializes music state from child profile
  - Syncs music state when child profile loads
  - Persists music preference to Firestore when toggled
- Updated SCHEMA.md with new field documentation

**Files modified**:
- `src/lib/types.ts` - Added `musicEnabled` field to `ChildProfile`
- `src/components/story/story-browser.tsx` - Read/write music preference
- `docs/SCHEMA.md` - Document new field

---

#### `a208953` - Fix storyCompileFlow overwriting unresolved story text

**Type**: Bug Fix

**Summary**: The story compile flow was saving resolved story text (with display names) to the database instead of preserving the unresolved text (with `$$id$$` placeholders). This broke downstream processes like pagination and image generation which need to extract entity IDs from placeholders.

**Root Cause**: In `story-compile-flow.ts`, multiple code branches were saving `resolvedStoryText` to the `storyText` field:
- Friends mode was updating the story document with resolved text
- Gemini mode was creating the story document with resolved text
- Standard/chat mode was creating the story document with resolved text

**Fix**:
- Friends mode: Removed the `storyText` update entirely (the friends-flow already saved unresolved text)
- Gemini mode: Changed to save `geminiFinalStory` (unresolved) instead of `resolvedStoryText`
- Standard mode: Changed to save `rawStoryText` (unresolved) instead of `resolvedStoryText`

**Impact**: After this fix, the `storyText` field in the `stories` collection will contain text with `$$id$$` placeholders, which is required for:
- Page generation to extract entity IDs for each page
- Pagination flow to understand which characters appear on each page
- Image generation to know which characters to include in images

**Files modified**:
- `src/ai/flows/story-compile-flow.ts`

---

#### `8e98d04` - Add ElevenLabs API version selection

**Type**: Feature

**Summary**: Added ability to switch between ElevenLabs TTS model versions (v2 and v3) from the admin diagnostics page. V3 is the new expressive model with enhanced emotional range; v2 is the stable multilingual model.

**Changes**:
- Added `elevenLabsApiVersion` field to `DiagnosticsConfig` type (`'v2'` or `'v3'`)
- Default set to `v3` (eleven_v3 - latest expressive model)
- Added dropdown selector in Admin Dashboard > Diagnostics & Logging
- Created `src/lib/get-elevenlabs-config.server.ts` helper for server-side config access
- Updated all TTS routes and AI flows to use dynamic model selection:
  - `src/app/api/tts/route.ts`
  - `src/app/api/voices/preview/route.ts`
  - `src/ai/flows/story-audio-flow.ts`
  - `src/ai/flows/story-page-audio-flow.ts`
- Updated `src/lib/tts-config.ts` with `ELEVENLABS_MODELS` constant and `getElevenLabsModel()` helper

**Files modified**:
- `src/lib/types.ts`
- `src/lib/tts-config.ts`
- `src/hooks/use-diagnostics.tsx`
- `src/app/admin/page.tsx`
- `src/app/api/tts/route.ts`
- `src/app/api/voices/preview/route.ts`
- `src/ai/flows/story-audio-flow.ts`
- `src/ai/flows/story-page-audio-flow.ts`
- `docs/SCHEMA.md`

**Files created**:
- `src/lib/get-elevenlabs-config.server.ts`

---

#### `e774269` - Add server-side storybook creation API

**Type**: Feature

**Summary**: Added new API endpoint for creating StoryBookOutput documents server-side. This moves print layout lookup and image dimension calculation from client to server, ensuring consistent behavior across PWA and mobile app.

**Changes**:
- **New API endpoint**: `POST /api/storybookV2/create`
  - Validates ownership (story belongs to authenticated user)
  - Looks up print layout dimensions from the output type
  - Creates StoryBookOutput document with proper initialization
  - Returns `{ ok: true, storybookId: string }`
- **Updated PWA**: `/kids/create/[sessionId]/style` now uses API client instead of direct Firestore writes
- **Updated API client** (`@storypic/api-client`):
  - Added `createStorybook(storyId, outputTypeId, styleId, imageStylePrompt)` method
- **Updated mobile app**: Updated `createStorybook` method to properly parse response
- **Updated shared-types**: Added `StorybookCreateRequest` and `StorybookCreateResponse` types

**Files Modified**:
- `src/app/api/storybookV2/create/route.ts` (new)
- `src/app/kids/create/[sessionId]/style/page.tsx`
- `packages/api-client/src/client.ts`
- `packages/shared-types/src/index.ts`
- `mobile/src/contexts/ApiClientContext.tsx`
- `docs/API.md`

---

#### `e99e7fd` - Refactor PWA kids routes to use API endpoints

**Type**: Refactoring

**Summary**: Refactored all PWA `/kids/*` routes to use the same API endpoints as the mobile app, following the server-first data processing principle. This ensures both clients (mobile and PWA) use identical APIs, and all business logic (filtering, sorting, placeholder resolution) happens on the server.

**Changes**:
- **New API endpoints**:
  - `GET /api/storyOutputTypes` - Returns live output types, sorted alphabetically
  - `GET /api/imageStyles` - Returns image styles, sorted with preferred first
- **Enhanced API endpoints**:
  - `GET /api/stories` - Now includes `titleResolved`, `synopsisResolved`, and `actors` array with resolved profiles
  - `GET /api/stories/[storyId]` - Now includes `titleResolved`, `synopsisResolved`, `storyTextResolved`, and `actors` array
- **Refactored PWA routes**:
  - `/kids/story/[storyId]/read` - Uses `apiClient.getStory()` for story with resolved text
  - `/kids/read/[bookId]` - Uses `apiClient.getStorybookPages()` for pages
  - `/kids/stories` - Uses `apiClient.getMyStories()` for stories list with resolved text
  - `/kids/books` - Uses `apiClient.getMyStories()`, `apiClient.getMyStorybooks()`, `apiClient.getOutputTypes()`, `apiClient.getImageStyles()`
- **API client updates** (`@storypic/api-client`):
  - Added working implementations for `getOutputTypes()`, `getImageStyles()`
  - Added working implementations for `getStory()`, `getMyStories()`, `getMyStorybooks()`, `getStorybookPages()`
- **Removed from PWA**: Direct Firestore queries, client-side placeholder resolution, client-side actor loading

**Technical Debt Resolved**: PWA kids routes no longer use direct Firestore queries - they now use the same API endpoints as the mobile app.

**Files Created**:
- `src/app/api/storyOutputTypes/route.ts`
- `src/app/api/imageStyles/route.ts`

**Files Modified**:
- `src/app/api/stories/route.ts` (added placeholder resolution and actors)
- `src/app/api/stories/[storyId]/route.ts` (added placeholder resolution and actors)
- `packages/api-client/src/client.ts` (implemented new methods)
- `src/app/kids/story/[storyId]/read/page.tsx` (refactored to use API)
- `src/app/kids/read/[bookId]/page.tsx` (refactored to use API)
- `src/app/kids/stories/page.tsx` (refactored to use API)
- `src/app/kids/books/page.tsx` (refactored to use API)
- `docs/API.md` (documented new endpoints)

---

#### `ea39e67` - Implement server-first data processing architecture

**Type**: Architecture

**Summary**: Implemented server-first data processing principle to ensure clients are thin and only responsible for rendering data. All filtering, sorting, and business logic is now done on the server side. This allows backend changes to apply to all clients (mobile, PWA) without requiring client updates.

**Changes**:
- **Storybooks API** (`/api/stories/[storyId]/storybooks`): Now filters to only return storybooks with `imageGeneration.status === 'ready'` by default. Added `?includeAll=true` query param to override.
- **Pages API** (`/api/stories/[storyId]/storybooks/[storybookId]/pages`): Now filters out blank and title_page pages server-side (these are for print only, not reading).
- **Mobile app**: Removed client-side filtering for storybooks and pages - now trusts server to return correct data.
- **CLAUDE.md**: Added new "Architectural Principles" section documenting the server-first data processing rule with guidelines and examples.
- **API.md**: Documented the new API endpoints with server-side filtering behavior.

**Technical Debt Note**: The PWA kids routes (`/kids/*`) still use direct Firestore queries from the client. These should be refactored to use API endpoints like the mobile app.

**Files Modified**:
- `src/app/api/stories/[storyId]/storybooks/route.ts` (added ready status filtering)
- `src/app/api/stories/[storyId]/storybooks/[storybookId]/pages/route.ts` (added blank/title_page filtering)
- `mobile/app/story/[storyId].tsx` (removed client-side filtering)
- `mobile/app/book/[storyId].tsx` (removed client-side filtering)
- `CLAUDE.md` (added Architectural Principles section)
- `docs/API.md` (documented new API endpoints)

---

### 2026-01-07

#### `c206f28` - Add imageDescription auto-generation for child/character photos

**Type**: Feature

**Summary**: When photos are uploaded to a child or character profile, an AI flow now automatically generates a text description of their physical appearance (hair color, eye color, skin tone, distinctive features). This `imageDescription` field is used in storybook image generation prompts as a text-based fallback when photos cannot be used directly (e.g., too many images trigger copyright filters).

**Changes**:
- Added `imageDescription` and `imageDescriptionGeneration` fields to ChildProfile and Character types
- Created `imageDescriptionFlow` Genkit flow that analyzes photos and generates appearance descriptions
- Avatar generation flows now trigger image description generation in background
- Photo upload APIs trigger image description generation on every upload
- Added `/api/regenerate-image-description` endpoint for manual regeneration
- EntityEditor now calls regenerate API when photos are removed
- Story image flow now includes `imageDescription` in actor data for prompts

**Files Created**:
- `src/ai/flows/image-description-flow.ts`
- `src/app/api/regenerate-image-description/route.ts`

**Files Modified**:
- `src/lib/types.ts` (added imageDescription fields to ChildProfile and Character)
- `src/ai/flows/avatar-flow.ts` (trigger imageDescriptionFlow)
- `src/ai/flows/character-avatar-flow.ts` (trigger imageDescriptionFlow)
- `src/app/api/children/photos/route.ts` (trigger on upload)
- `src/app/api/characters/photos/route.ts` (trigger on upload)
- `src/components/shared/EntityEditor.tsx` (call regenerate on photo removal)
- `src/ai/flows/story-image-flow.ts` (include imageDescription in ActorData)
- `docs/SCHEMA.md` (document new fields)
- `docs/API.md` (document new endpoint)

---

#### `f8656fd` - Add API client packages for mobile development

**Type**: Architecture / Infrastructure

**Summary**: Created shared packages to support future mobile client development. This implements Phase A (PWA Separation) of the mobile client development plan, establishing the foundation for Android and iOS apps.

**Changes**:
- Created `@storypic/shared-types` package with TypeScript types for API contracts
- Created `@storypic/api-client` package with typed HTTP client for child-facing features
- Added npm workspaces configuration to root package.json
- Created `ApiClientProvider` React context for injecting API client
- Integrated API client into kids PWA layout
- Updated `next.config.ts` with `transpilePackages` for workspace packages
- Updated `turbopack.root` configuration to resolve workspace correctly

**Files Created**:
- `packages/shared-types/package.json`
- `packages/shared-types/tsconfig.json`
- `packages/shared-types/src/index.ts`
- `packages/api-client/package.json`
- `packages/api-client/tsconfig.json`
- `packages/api-client/src/index.ts`
- `packages/api-client/src/client.ts`
- `src/contexts/api-client-context.tsx`

**Files Modified**:
- `package.json` (added workspaces)
- `next.config.ts` (added transpilePackages, turbopack.root)
- `src/app/kids/layout.tsx` (added ApiClientProvider)
- `docs/SYSTEM_DESIGN.md`
- `docs/API.md`

---

#### `f0f5510` - Add additional prompt option for image regeneration

**Type**: Feature

**Summary**: Parents can now add optional instructions when regenerating a storybook page image. When clicking "Regenerate this page" in the storybook viewer, a dialog appears allowing the user to provide additional guidance to the AI (e.g., "make the background more colorful", "show the character smiling").

**Changes**:
- Added `additionalPrompt` field to story-image-flow input schema
- Added `additionalPrompt` parameter to `/api/storybookV2/images` API route
- Created regenerate dialog in storybook viewer with textarea for instructions
- Additional prompt is appended to the scene description in the AI prompt

**Files Modified**:
- `src/ai/flows/story-image-flow.ts`
- `src/app/api/storybookV2/images/route.ts`
- `src/app/storybook/[bookId]/page.tsx`
- `docs/API.md`

---

#### `bd8efbf` - Fix storyCompile error for friends story mode

**Type**: Bug Fix

**Summary**: Stories created with "Fun with Friends" were failing to compile with the error "Session is missing childId, storyTypeId, or parentUid" because the storyCompileFlow didn't handle `storyMode: 'friends'`.

**Root Cause**: The friends flow creates sessions with `storyMode: 'friends'` but no `storyTypeId`. The storyCompileFlow had handlers for `wizard`, `gemini3`, and `gemini4` modes, but fell through to the standard compilation path for `friends` mode, which requires `storyTypeId`.

**Changes**:
- Added `isFriendsMode` check to storyCompileFlow
- Friends mode handler mirrors wizard mode: loads existing story document, resolves placeholders, generates synopsis if missing, updates story with generation statuses for background tasks

**Files Modified**:
- `src/ai/flows/story-compile-flow.ts`

---

#### `4579a27` - Add delete photo button to child photo management

**Type**: Feature

**Summary**: Parents can now delete photos from a child's profile in the Manage Photos dialog.

**Changes**:
- Added `handleDeletePhoto` function with optimistic updates
- Added red "Delete" button to photo hover overlay alongside "Set as Avatar"
- Buttons now stack vertically in the overlay

**Files Modified**:
- `src/app/parent/children/page.tsx`

---

#### `1565866` - Split admin page into Admin, Writer, and Development

**Type**: Refactor

**Summary**: Split the monolithic `/admin` page into three separate role-based pages to improve organization and access control.

**Changes**:
- Created `/writer` page for content creation tools (accessible to Writers and Admins)
- Created `/admin/dev` page for testing and development tools (Admin only)
- Refactored `/admin` page to contain only operational/admin items (Admin only)
- Updated header navigation: Admins see "Admin" link, Writers see "Writer" link
- Updated dropdown menu: Admins see both Admin and Writer dashboards, Writers see only Writer dashboard
- Removed redundant items from all pages: Children, Characters, Story Sessions, Parent Settings, Story Flow Selection

**Page Assignments**:
- **Admin** (`/admin`): Users, Print Orders, Deleted Items, AI Flow Logs, Database Manager, Upload JSON Configs, Email Configuration, Diagnostics & Logging
- **Writer** (`/writer`): Story Editor (Types, Phases, Prompts, Outputs), Output Configuration (Image Styles, Print Layouts, Print Products), AI Prompts, Story Generators, Voice Config, Help Wizards
- **Development** (`/admin/dev`): AI Flow Tests (Story Beat/Arc/Compile/Pagination), Run Traces, Regression Tests, Firestore Rules Tests, Create Data, Seed Generators

**Files Created**:
- `src/app/writer/page.tsx` - New Writer dashboard
- `src/app/admin/dev/page.tsx` - New Development page

**Files Modified**:
- `src/app/admin/page.tsx` - Refactored to Admin-only items
- `src/components/header.tsx` - Updated navigation for role-based links

---

### 2026-01-06

#### `72f29f8` - Use generated sample as style example fallback

**Type**: Enhancement

**Summary**: When an image style has no manually uploaded example images, the generated sample image (`sampleImageUrl`) is now used as a style reference for image generation.

**Changes**:
- Added fallback in `story-image-flow.ts` to use `sampleImageUrl` when `exampleImages` array is empty
- Priority order: manually uploaded exampleImages > generated sampleImageUrl

**Files Modified**:
- `src/ai/flows/story-image-flow.ts` - Added sampleImageUrl fallback for style examples

---

#### `c2e8c73` - Fix duplicate actor information in image prompts

**Type**: Bug fix

**Summary**: Image prompts for covers were including actor details twice - once from the prompt builder functions in `story-page-flow.ts` and again from the structured JSON builder in `story-image-flow.ts`.

**Changes**:
- Simplified `buildImagePrompt`, `buildFrontCoverImagePrompt`, and `buildBackCoverImagePrompt` to only return scene descriptions
- Actor details are now added exclusively by `story-image-flow.ts` via `buildActorsJson` for all page types
- Removed unused helper functions: `buildActorBlock`, `buildCharacterDetails`, `getChildAgeYears`

**Files Modified**:
- `src/ai/flows/story-page-flow.ts` - Simplified prompt builders, removed duplicate actor info

---

#### `63de692` - Add errorMessage placeholders to maintenance email template

**Type**: Enhancement

**Summary**: Added `{{errorMessage}}` and `{{errorMessageSnippet}}` placeholders to the maintenance error email template for use in subject lines or body text.

**Changes**:
- `{{errorMessage}}` - The full error message
- `{{errorMessageSnippet}}` - First 5 words followed by ellipsis (e.g., "Failed to generate image for...")

**Files Modified**:
- `src/lib/email/templates.ts` - Added errorMessage and errorMessageSnippet to template values
- `docs/SCHEMA.md` - Documented new placeholders

---

#### `0b4b21c` - Add story progress indicator

**Type**: Feature

**Summary**: Story generators now return a `progress` value (0.0 to 1.0) with each response, and the UI displays a test tube progress indicator that fills with glowing liquid as the story progresses.

**Changes**:
1. Added `progress` field to `StoryGeneratorResponse` type
2. All story generator flows now calculate and return progress:
   - `storyBeat`: Based on arc step completion (arcStepIndex / totalSteps)
   - `gemini3`: Based on message count / target messages (storyTemperature)
   - `gemini4`: Based on question count / maxQuestions (6 for young kids, 8 for older)
   - `storyWizard`: Based on answered questions (0-0.8) with 1.0 when complete
   - `storyFriends`: Based on phase (character=0.25, scenario=0.5, synopsis=0.75, complete=1.0)
3. Created `TestTubeIndicator` component with:
   - SVG test tube with cork and glass effects
   - Glowing liquid that fills from bottom to top
   - Animated bubbles during generation
   - Smooth transitions between progress states
   - Three size variants (sm, md, lg)
4. Integrated progress indicator into `StoryBrowser`:
   - Fixed position on right side of screen (hidden on mobile)
   - Shows during active story creation phases
   - Bubbles animate only during generation

**Files Created**:
- `src/components/story/progress-indicators/test-tube-indicator.tsx`
- `src/components/story/progress-indicators/index.ts`

**Files Modified**:
- `src/lib/types.ts` - Added progress field to StoryGeneratorResponse
- `src/ai/flows/story-beat-flow.ts` - Added progress calculation
- `src/ai/flows/gemini3-flow.ts` - Added progress calculation
- `src/ai/flows/gemini4-flow.ts` - Added progress calculation
- `src/app/api/storyBeat/route.ts` - Pass through progress field
- `src/app/api/gemini3/route.ts` - Pass through progress field
- `src/app/api/gemini4/route.ts` - Pass through progress field
- `src/app/api/storyWizard/route.ts` - Calculate and return progress
- `src/app/api/storyFriends/route.ts` - Return progress for each phase
- `src/components/story/story-browser.tsx` - Added progress state and indicator
- `docs/API.md` - Documented StoryGeneratorResponse progress field

---

#### `938fd47` - Update /kids book reader to use ImmersivePlayer

**Type**: Enhancement

**Summary**: The /kids/read page now uses the shared ImmersivePlayer component, bringing it to feature parity with the main storybook reader. Also added manual navigation buttons to both read modes in ImmersivePlayer.

**Changes**:
- Rewrote `/kids/read/[bookId]` to use `ImmersivePlayer` instead of custom implementation
- Kids now see the same "Read to Me" / "Read Myself" mode selection as the main app
- Added manual navigation buttons (prev/next) to ImmersivePlayer for both modes
  - In "Read to Me" mode: buttons stop current audio before navigating
  - In "Read Myself" mode: buttons work as before
- Added exit button (BookOpen icon) visible in both modes
- Navigation buttons are semi-transparent circles on left/right sides of screen

**Files Modified**:
- `src/app/kids/read/[bookId]/page.tsx` - Simplified to use ImmersivePlayer
- `src/components/book-reader/immersive-player.tsx` - Added navigation buttons for both modes

---

#### `0d16972` - Fix /kids endpoint parity with /child routes

**Type**: Bug Fix / Security

**Summary**: The /kids PWA routes were not properly filtering and displaying story generators, and had a security gap in story ownership verification.

**Issues Fixed**:
1. `/kids/create` was fetching from hardcoded `systemConfig/kidsFlows` instead of the `storyGenerators` collection
2. `/kids/read/[bookId]` was missing the child ownership verification that `/child/[childId]/story/[storyId]/read` has
3. Story generators on /kids weren't respecting `status`, `enabledForKids`, or `order` fields

**Changes**:
- Created `/api/kids-generators` endpoint to fetch story generators from `storyGenerators` collection
  - Filters: `status === 'live'` AND `enabledForKids === true`
  - Sorts by `order` field then by name
- Rewrote `/kids/create` page to use the new API endpoint
  - Dynamically displays generator cards with name, description, icon, and gradient from the database
  - Removes hardcoded flow types (wizard, chat, gemini3, gemini4)
- Added story ownership security check to `/kids/read/[bookId]` page
  - Verifies `story.childId === childId` before displaying content
- Updated API.md with new endpoint documentation
- Marked `/api/kids-flows` as deprecated in docs

**Files Created**:
- `src/app/api/kids-generators/route.ts`

**Files Modified**:
- `src/app/kids/create/page.tsx`
- `src/app/kids/read/[bookId]/page.tsx`
- `docs/API.md`

---

#### `74f7409` - Add "Read Myself" mode to storybook player

**Type**: Feature

**Summary**: Children can now choose between "Read to Me" (narrated audio) or "Read Myself" (self-paced reading) when opening a completed storybook.

**Changes**:
- Start screen now shows two buttons: "Read to Me" and "Read Myself"
- "Read to Me" mode: Audio narration with auto-advance (existing behavior)
- "Read Myself" mode:
  - No audio playback
  - Previous/Next navigation buttons on screen edges
  - Keyboard navigation: any key advances to next page
  - Left arrow / Up arrow goes to previous page
  - Escape key exits to books list
  - Tapping anywhere on the screen advances to next page
- Added `ReadMode` type exported from book-reader components
- ImmersivePlayer now accepts `defaultReadMode` and `onReadModeChange` props

**Files Modified**:
- `src/components/book-reader/immersive-player.tsx` - Added read mode selection and navigation
- `src/components/book-reader/index.ts` - Export ReadMode type

---

### 2026-01-05

#### `a2e549d` - Add status filter tabs to parent print orders page

**Type**: Enhancement

**Summary**: The parent's Print Orders page (/parent/orders) now groups orders by status using filter tabs, matching the admin print orders page functionality.

**Changes**:
- Added status filter tabs: All, Pending, In Progress, Completed, Cancelled
- Each tab shows a count badge with the number of orders in that category
- Orders are grouped by fulfillment status into categories:
  - Pending: draft, validating, validation_failed, ready_to_submit, awaiting_approval
  - In Progress: approved, submitting, submitted, confirmed, in_production
  - Completed: shipped, delivered
  - Cancelled: cancelled, failed
- Empty state message is now filter-aware

**Files Modified**:
- `src/app/parent/orders/page.tsx` - Added tabs, filtering, and counts

---

#### `bb0b097` - Fix Story Beat showing blank completion page

**Type**: Bug Fix

**Summary**: The Story Beat generator was showing a blank "Your story is complete" page instead of displaying the compiled story text like other generators do.

**Root Cause**: The `autoCompileStory` function in StoryBrowser called the `/api/storyCompile` endpoint but never captured the `storyText` from the response to display in the completion UI. Other generators (Friends, Wizard) return `finalStory` in their API response which gets set directly, but Story Beat uses auto-compilation which didn't populate the `finalStory` state.

**Changes**:
- Updated `autoCompileStory` in story-browser.tsx to set `finalStory` from the compile response
- Now when compilation succeeds, the completed story text displays in the completion card

**Files Modified**:
- `src/components/story/story-browser.tsx` - Set finalStory from storyCompile result

---

#### `6958b56` - Add voice cloning API and configurable recording script

**Type**: Feature

**Summary**: Implemented the missing `/api/voices/clone` API for creating family voice clones with ElevenLabs Instant Voice Cloning. Parents can now record their voice and create a custom narrator voice for their children's stories. Also added a configurable recording script that admins can customize.

**Changes**:
- Created `/api/voices/clone` API route with GET (list), POST (create), DELETE operations
- Uses ElevenLabs IVC (Instant Voice Cloning) API to create voice clones
- Audio samples stored in Firebase Storage at `users/{uid}/voice-samples/`
- Voice metadata stored in Firestore at `users/{uid}/voices/{voiceId}`
- Automatic cleanup: deleting a voice removes it from ElevenLabs, Storage, and Firestore
- Children using a deleted voice are automatically switched to the default voice
- Added configurable voice recording script via `/admin/voice-config`
- Recording script displayed in a proper scrollable pane (fixed height with ScrollArea)

**Files Created**:
- `src/app/api/voices/clone/route.ts` - Voice cloning API (GET/POST/DELETE)
- `src/app/api/admin/system-config/voice/route.ts` - API for voice config
- `src/app/admin/voice-config/page.tsx` - Admin UI for editing script

**Files Modified**:
- `src/lib/types.ts` - Added VoiceConfig type and default recording text
- `src/components/parent/VoiceSelector.tsx` - Simplified recording script display with proper ScrollArea
- `src/app/admin/page.tsx` - Added Voice section with link to config
- `docs/SCHEMA.md` - Added systemConfig/voice documentation
- `docs/API.md` - Added voice clone and config endpoints

---

#### `54033b0` - Display story generator name on story cards

**Type**: Feature

**Summary**: Story cards now display the name of the generator used to create each story. This works for both legacy stories (with hardcoded mode names) and new stories created with dynamic generators.

**Changes**:
- Changed `storyMode` type from union to `string` for dynamic generator support
- Updated dynamic start page to set `storyMode` to the generator ID for all generators
- Added `storyModeName` prop to StoryCard component
- Stories page now fetches generator names and passes them to StoryCard
- StoryCard prefers passed-in generator name, falls back to legacy hardcoded labels
- Updated SCHEMA.md with new storyMode documentation

**Files Modified**:
- `src/lib/types.ts` - Changed storyMode to string type
- `src/app/story/start/[generatorId]/page.tsx` - Set storyMode for all generators
- `src/components/child/story-card.tsx` - Added storyModeName prop
- `src/app/child/[childId]/stories/page.tsx` - Fetch generators and pass names
- `docs/SCHEMA.md` - Updated storyMode field documentation

---

#### `cda6f8d` - Add order field to StoryGenerator for display ordering

**Type**: Feature

**Summary**: Story generators now have an `order` field that controls their display order on story creation pages. Lower numbers appear first.

**Changes**:
- Added `order` field to StoryGenerator type (optional, default 0)
- Updated admin storyGenerators page with order input field
- Admin list now sorts by order, then name
- Updated /story/start page to sort by order instead of hardcoded PREFERRED_ORDER array
- Updated SCHEMA.md documentation

**Files Modified**:
- `src/lib/types.ts` - Added order field
- `src/app/admin/storyGenerators/page.tsx` - Added order editor and sorting
- `src/app/story/start/page.tsx` - Updated sorting logic
- `docs/SCHEMA.md` - Added order field documentation

---

#### `0d2cc6f` - Add detailed error wrapping to images API route

**Type**: Debugging

**Summary**: Added try-catch wrappers around Firestore operations in the images API route to provide clearer error messages identifying exactly where "documentPath must be non-empty" errors occur.

**Changes**:
- Wrap storybook fetch in try-catch with descriptive error
- Wrap print layout fetch in try-catch (non-fatal)
- Wrap loadPages in try-catch with descriptive error

**Files Modified**:
- `src/app/api/storybookV2/images/route.ts`

---

#### `3c61194` - Add upfront validation for document IDs in image flow

**Type**: Enhancement / Debugging

**Summary**: Added early validation of storyId, pageId, and storybookId at the start of storyImageFlow to catch invalid/empty IDs before any Firestore calls, providing clearer error messages to help diagnose "documentPath must be non-empty string" errors.

**Changes**:
- Validate all document IDs before initializing Firestore
- Return descriptive error messages identifying which specific ID is invalid
- Helps diagnose where empty IDs originate from

**Files Modified**:
- `src/ai/flows/story-image-flow.ts` - Added upfront ID validation

---

#### `3c4433e` - Fix unresolved placeholders in story synopsis

**Type**: Bug Fix

**Summary**: The synopsis generated by story-synopsis-flow (after story compilation) was showing unresolved `$$id$$` placeholders. Now resolves placeholders before saving to Firestore.

**Root Cause**: The flow was generating a synopsis with `$$id$$` placeholders as instructed, but wasn't resolving them before saving. The synopsis is user-facing text and should display plain character names.

**Changes**:
- Build entityMap from loaded actors (with dual-key mapping for malformed placeholders)
- Call `replacePlaceholdersInText()` to resolve all placeholders before saving
- Added handling for literal `$$childId$$` placeholder

**Files Modified**:
- `src/ai/flows/story-synopsis-flow.ts` - Added placeholder resolution before save

---

#### `8ce294e` - Add git commit SHA to page generation diagnostics

**Type**: Enhancement

**Summary**: Added git commit SHA to all diagnostic outputs in story-page-flow, so when viewing diagnostics you can see which version of the code generated them.

**Changes**:
- Added `gitCommitSha` field to all diagnostic stages (init, loading, chunking, building_pages, done, error)
- Uses `NEXT_PUBLIC_GIT_COMMIT_SHA` environment variable set at build time

**Files Modified**:
- `src/ai/flows/story-page-flow.ts` - Added gitCommitSha to all diagnostics

---

#### `47e4714` - Fix conflicting prompt instructions causing placeholder leakage

**Type**: Bug Fix

**Summary**: Fixed scenarios and synopses still showing `$Dad$`, `$childId$` placeholder syntax because the global system prompt was overriding the scenario-specific instructions.

**Root Cause**: The `globalPrefix` (from systemConfig) instructs the AI to "use $$id$$ placeholders for ALL character references". This prefix was being prepended to ALL prompt types, including scenario and synopsis generation. However, those prompts explicitly say "use real names, no placeholders". The AI was following the globalPrefix instead of the prompt-specific instruction, causing placeholder syntax to leak into user-facing text.

**Solution**: Don't prepend `globalPrefix` for scenario and synopsis generation. The globalPrefix is only needed for story generation where we want `$$id$$` placeholders for later processing.

**Changes**:
- **handleScenarioGeneration**: Removed globalPrefix prea2a0dbe, added explanatory comment
- **handleSynopsisGeneration**: Removed globalPrefix prea2a0dbe, added explanatory comment
- Removed unused `globalPrefix` parameter from both functions
- **handleStoryGeneration**: Still uses globalPrefix (correctly) since story text needs placeholders

**Files Modified**:
- `src/ai/flows/friends-flow.ts` - Removed globalPrefix from scenario/synopsis prompts

---

#### `b793bab` - Fix malformed placeholder resolution in Friends flow

**Type**: Bug Fix

**Summary**: Fixed scenario and synopsis text still showing `$$Dad$$` and `$$childId$$` placeholders instead of resolved character names.

**Root Cause**: The entityMap used for placeholder resolution was keyed only by document ID (`abc123`), but when the AI outputs `$$Dad$$`, we were trying to look up "Dad" which didn't exist in the map.

**Changes**:
- **handleScenarioGeneration**: Build entityMap with BOTH document ID and displayName as keys
- **handleSynopsisGeneration**: Same fix - dual-key entityMap
- Added special handling for literal `$$childId$$` placeholder

**Files Modified**:
- `src/ai/flows/friends-flow.ts` - Fixed entityMap construction for both scenario and synopsis generation

---

#### `de05c67` - Fix "documentPath must be non-empty string" errors and improve diagnostics

**Type**: Bug Fix + Enhancement

**Summary**: Comprehensive fix for Firestore "documentPath must be non-empty string" errors across story generation flows, plus improved diagnostics to help debug entity resolution issues.

**Root Cause**: Multiple places in the codebase were passing entity IDs to Firestore without validating them first. This could happen when:
1. Empty strings in arrays were passed to `where('__name__', 'in', [...])` queries
2. `story.childId` was empty/undefined and used directly with `doc(childId)`
3. User-provided character selections weren't filtered before saving to Firestore

**Changes**:
1. **resolve-placeholders.server.ts**:
   - `fetchEntities`: Filter out empty/invalid IDs before Firestore queries
   - `resolveEntitiesInText`: Early return for empty text, filter extracted IDs

2. **story-synopsis-flow.ts**:
   - Validate `story.childId` before using in Firestore calls
   - Add warning log when childId is invalid/missing
   - Conditionally load child profile only if childId is valid

3. **friends-flow.ts**:
   - Filter user-provided `selectedCharacterIds` in confirm_characters action
   - Prevents empty strings from being saved to session.actors

4. **story-page-flow.ts** (diagnostics):
   - Added `storyActors` - raw actors array from story document
   - Added `allActorIds` - filtered actor IDs being used
   - Added `resolvedEntityList` - list of resolved entities with their IDs and displayNames
   - Helps identify malformed placeholders and empty ID issues

**Files Modified**:
- `src/lib/resolve-placeholders.server.ts` - Added defensive filtering
- `src/ai/flows/story-synopsis-flow.ts` - Added childId validation
- `src/ai/flows/friends-flow.ts` - Added character ID filtering
- `src/ai/flows/story-page-flow.ts` - Enhanced diagnostics

---

#### `5ab5e8e` - Fix unresolved placeholders in Friends flow scenarios/synopses

**Type**: Bug Fix

**Summary**: Fixed Friends flow showing raw `$$id$$` placeholders in scenario and synopsis options instead of resolved character names. Added placeholder resolution to both scenario and synopsis generation outputs.

**Root Cause**: The AI prompts instruct it to use plain names, but the AI sometimes still outputs `$$id$$` placeholder format. These placeholders weren't being resolved before returning to the client, causing the UI to display raw placeholders like `$$ezra-11t82b$$`.

**Changes**:
1. **handleScenarioGeneration**: Build entity map from loaded characters and resolve placeholders in scenario titles and descriptions before returning
2. **handleSynopsisGeneration**: Build entity map from loaded characters and resolve placeholders in synopsis titles and summaries before returning
3. Session now stores resolved text, ensuring consistent display even on page refresh

**Files Modified**:
- `src/ai/flows/friends-flow.ts` - Added placeholder resolution for scenarios and synopses

---

#### `72e1630` - Add story mode badges and fix AI Voice consistency

**Type**: Enhancement

**Summary**: Added visual badges to story cards showing which AI flow generated each story, and fixed inconsistent "AI Voice" badge display.

**Changes**:
1. **Added storyMode field to Story type**: Stories now store which AI flow generated them (wizard, gemini3, gemini4, chat, friends) for display purposes

2. **Updated story-compile-flow**: Copies storyMode from StorySession to Story document at compile time

3. **Fixed AI Voice badge**: Now shows consistently when audioUrl exists OR status is ready (was requiring both conditions)

4. **Added AI flow badge**: Story cards now display which generator created the story with labels:
   - wizard → "Quick Story"
   - gemini3 → "Adventure"
   - gemini4 → "Deep Story"
   - friends → "Friends"
   - chat → "Classic"

**Files Modified**:
- `src/lib/types.ts` - Added storyMode field to Story type
- `src/ai/flows/story-compile-flow.ts` - Copy storyMode from session to story
- `src/components/child/story-card.tsx` - Fixed audio badge, added flow badge
- `docs/SCHEMA.md` - Documented new storyMode field

**Note**: Existing stories won't have the storyMode field, so the badge will only appear on newly created stories.

---

#### `b4d0abc` - Fix image generation failing with invalid document path

**Type**: Bug Fix

**Summary**: Fixed image generation failing with "documentPath must be non-empty string" error. The root cause was the Fun with Friends flow saving resolved story text (with actual names) instead of unresolved text (with $$id$$ placeholders), which prevented entity extraction during page generation.

**Root Cause Analysis**:
The diagnostics showed `actorCount: 5` but `resolvedEntities: 0`. This happened because:
1. The AI generated story text with `$$childId$$` placeholders
2. The friends-flow resolved these to actual names before saving
3. When page generation ran, it found no `$$id$$` patterns to extract entityIds from
4. Image generation then had no way to identify which actors were on each page

**Changes**:
1. **Fixed friends-flow.ts**: Now saves unresolved storyText (with $$id$$ placeholders) so page generation can extract entityIds per page

2. **Added isValidDocumentId helper**: Added type-safe validation helper to both:
   - `src/app/api/storybookV2/images/route.ts`
   - `src/ai/flows/story-image-flow.ts`

3. **Hardened Firestore document ID validation**:
   - printLayoutId lookup now properly validates before use
   - childId lookup uses the new helper
   - imageStyleId lookup uses the new helper
   - Page ID validation uses the new helper for consistency

**Files Modified**:
- `src/ai/flows/friends-flow.ts` - Save unresolved storyText
- `src/app/api/storybookV2/images/route.ts` - Added isValidDocumentId, improved validation
- `src/ai/flows/story-image-flow.ts` - Added isValidDocumentId, improved validation

---

### 2026-01-04

#### `97a28c9` - Configurable AI model/temperature and inventive scenario prompts

**Type**: Feature

**Summary**: Added ability to configure AI model and temperature per generator and per prompt. Also significantly improved the scenario generation prompt to produce more imaginative adventure ideas.

**Key Features**:
1. **Configurable AI Settings**: Each generator can now have:
   - Default model (Gemini 2.5 Pro, Flash, or 2.0 Flash)
   - Default temperature (0.0-2.0)
   - Per-prompt model and temperature overrides

2. **Inventive Scenario Prompts**: Rewrote the friends flow scenario prompt to encourage wildly imaginative adventures (shrinking to ant-size, toys coming alive, rainbow bridges to dessert lands, etc.)

3. **Higher Default Temperature for Scenarios**: Increased default scenario generation temperature to 1.2 for more creative variety

**Admin UI**: New "AI Settings" tab in Story Generators admin page allows:
- Setting generator-wide default model and temperature
- Overriding model and temperature for each individual prompt

**Files Created/Modified**:
- `src/lib/types.ts` - Added `AIModelName`, `StoryGeneratorPromptConfig` types, extended `StoryGenerator`
- `src/ai/flows/friends-flow.ts` - Added `getModelConfig()` helper, improved scenario prompt
- `src/app/admin/storyGenerators/page.tsx` - Added AISettingsEditor component and AI Settings tab

**Documentation Updated**:
- `docs/SCHEMA.md` - Added new fields to storyGenerators collection

---

#### `b83dd18` - Fix friends flow option selection and "more synopses"

**Type**: Bug Fix

**Summary**: Fixed two issues with the friends flow in StoryBrowser:
1. Clicking "Show me different stories" (more synopses) was calling the wrong API, causing a 500 error
2. Selecting a scenario or synopsis option was calling the generic generator API instead of the friends API

**Root Cause**: The `handleSelectOption` function was using `callGeneratorAPI` for all options, but the friends flow requires `callFriendsAPI` which passes `selectedOptionId` and `action` parameters that the `/api/storyFriends` endpoint expects.

**Changes**:
- When in friends `synopsis_selection` phase and clicking `isMoreOption`, call `callFriendsAPI('more_synopses')`
- When in friends `scenario_selection` or `synopsis_selection` phase, call `callFriendsAPI(undefined, undefined, option.id)` for regular options

**Files Modified**:
- `src/components/story/story-browser.tsx` - Route friends flow options to correct API handler

---

#### `acf34ff` - Data-driven story generator routing

**Type**: Refactor

**Summary**: Replaced hardcoded generator routes with a data-driven approach. The `/story/start` page now queries the `storyGenerators` collection for available generators, and new dynamic routes handle any generator without requiring code changes. Adding a new generator now only requires: (1) adding to the storyGenerators collection (via seed or admin), (2) creating the AI flow and API route.

**Key Changes**:
- `/story/start` page now queries Firestore for generators with `status='live'` AND `enabledForKids=true`
- Created dynamic `/story/start/[generatorId]` route to start any generator session
- Created dynamic `/story/[generatorId]/[sessionId]` route to run any generator
- Added `enabledForKids` field to all generator seed configs (wizard, gemini3, gemini4, friends)
- Added deprecation notice to `/admin/kids-flows` page (replaced by generator-level enabledForKids toggle)
- "Enabled for Kids" toggle already exists in Story Generators admin page (General tab)
- Fixed: Friends flow scenario/synopsis options now show resolved character names instead of `$$id$$` placeholders

**Files Created**:
- `src/app/story/start/[generatorId]/page.tsx` - Dynamic start route for any generator
- `src/app/story/[generatorId]/[sessionId]/page.tsx` - Dynamic story session route

**Files Modified**:
- `src/app/story/start/page.tsx` - Refactored to query storyGenerators collection
- `src/app/api/admin/story-generators/seed/route.ts` - Added enabledForKids to wizard, gemini3, gemini4
- `src/app/admin/kids-flows/page.tsx` - Added deprecation warning
- `src/ai/flows/friends-flow.ts` - Use display names for scenario/synopsis prompts, placeholders only for final story

**Documentation Updated**:
- `docs/SCHEMA.md` - Added enabledForKids field to storyGenerators, updated description

---

#### `55aaebb` - Additional empty entityId filtering

**Type**: Bug Fix

**Summary**: Extended empty string filtering for entityIds to more locations to prevent Firestore "documentPath must be non-empty" errors during page and image generation.

**Changes**:
- Added filtering for `allActorIds` in story-page-flow (was previously unfiltered for cover pages)
- Added filtering for `pageEntityIds` in story-page-flow (AI pagination results could contain empty strings)
- Added filtering for `selectedIds` in friends-flow (3 locations)

**Files Modified**:
- `src/ai/flows/story-page-flow.ts` - Filter allActorIds and pageEntityIds
- `src/ai/flows/friends-flow.ts` - Filter selectedIds in 3 functions

---

#### `610171a` - Add "Fun with my friends" story generator

**Type**: Feature

**Summary**: New multi-phase story generator that creates adventure stories featuring the child's characters and friends. The flow guides children through 4 phases: (1) character selection with AI-proposed companions, (2) scenario selection from adventure options, (3) synopsis selection with "more" option, and (4) full story generation.

**Key Features**:
- Two-step character selection UX: Simple avatar display first ("Let's go!" to accept), "Give me other friends" to expand to full picker
- Siblings included as selectable characters alongside Family, Friend, Pet, Toy types
- "More synopses" replaces previous options instead of adding to them
- No minimum character requirement - solo adventures allowed
- Configurable AI prompts via admin Story Generators page

**Files Created**:
- `src/ai/flows/friends-flow.ts` - Multi-phase AI flow
- `src/app/api/storyFriends/route.ts` - API route
- `src/components/story/friends-proposal.tsx` - Simple avatar proposal UI
- `src/components/story/character-picker.tsx` - Full character grid picker

**Files Modified**:
- `src/lib/types.ts` - Added FriendsPhase, FriendsScenario, FriendsSynopsis types, extended StorySession
- `src/app/api/admin/story-generators/seed/route.ts` - Added friends generator config
- `src/app/admin/storyGenerators/page.tsx` - Added friends prompts, enabledForKids toggle
- `src/components/story/story-browser.tsx` - Integrated friends flow with BrowserState handling
- `src/app/admin/kids-flows/page.tsx` - Added friendsEnabled toggle
- `src/app/api/admin/system-config/kids-flows/route.ts` - Handle friendsEnabled field
- `docs/SCHEMA.md` - Documented new types and session fields
- `docs/API.md` - Documented /api/storyFriends endpoint

---

#### `48b38c6` - Fix Firestore "documentPath must be non-empty" error

**Type**: Bug Fix

**Summary**: Fixed Firestore error caused by empty strings in actor ID arrays. When story.actors contained empty strings, calls to `.doc()` would fail with "Value for argument 'documentPath' is not a valid resource path".

**Changes**:
- Added filtering for empty/invalid actor IDs in storybook viewer page
- Added filtering for empty/invalid actor IDs in story-synopsis-flow

**Files Modified**:
- `src/app/storybook/[bookId]/page.tsx` - Filter empty actor IDs before Firestore calls
- `src/ai/flows/story-synopsis-flow.ts` - Filter empty actor IDs before Firestore calls

---

#### `2a377d2` - Add audio generation controls to storybook viewer

**Type**: Feature

**Summary**: Parents can now see audio status and generate narration for storybook pages directly from the storybook viewer. Also fixed immersive player to pause 10 seconds on pages without audio instead of stopping.

**Changes**:
- Added audio status badge showing audio ready/total count
- Added "Generate Narration" button (appears after images are ready)
- Immersive player now pauses 10 seconds on pages without audio, then continues
- Fixed pre-existing type error in friends-flow.ts

**Files Modified**:
- `src/app/storybook/[bookId]/page.tsx` - Audio status and generate button
- `src/components/book-reader/immersive-player.tsx` - 10s pause on no-audio pages
- `src/ai/flows/friends-flow.ts` - Fixed EntityMap type error

---

#### `311326c` - Skip pages without images in ImmersivePlayer

**Type**: Enhancement

**Summary**: The ImmersivePlayer now filters out pages that don't have images (like title pages and blank pages). Only pages with actual images are shown in the immersive reading experience.

**Files Modified**:
- `src/components/book-reader/immersive-player.tsx` - Filter pages to only show those with images

---

#### `0f911e5` - Resolve placeholders server-side in share API

**Type**: Bug Fix

**Summary**: Shared storybooks were displaying unresolved placeholder IDs (like `$$abc123$$`) instead of character/child names. Added server-side placeholder resolution in the share API GET handler to ensure all text is resolved before returning to the client.

**Files Modified**:
- `src/app/api/storyBook/share/route.ts` - Added placeholder resolution after fetching pages

---

#### `61d4fc0` - Fix ImmersivePlayer crash on public share pages

**Type**: Bug Fix

**Summary**: The ImmersivePlayer crashed with "useFirebase must be used within a FirebaseProvider" error on public share pages. Added `useFirebaseSafe()` hook that returns null instead of throwing when Firebase context is unavailable. Updated `useResolvePlaceholders` hooks to gracefully return original texts when Firebase isn't available.

**Files Modified**:
- `src/firebase/provider.tsx` - Added `useFirebaseSafe()` hook
- `src/hooks/use-resolve-placeholders.ts` - Updated to use safe hook and handle missing context

---

#### `f44baa4` - Auto-focus PIN input in parent PIN dialog

**Type**: Bug Fix

**Summary**: The PIN input field in the parent PIN dialog now auto-focuses when the dialog opens. The `autoFocus` attribute doesn't work reliably in dialogs due to animation timing, so added a `useEffect` with a short delay to focus the input after mount.

**Files Modified**:
- `src/components/parent/pin-form.tsx`

---

#### `ad759b3` - Fix share page not reading URL params

**Type**: Bug Fix

**Summary**: The share page was sending `shareId=undefined` to the API because it was using the old Next.js params pattern. Client components need to use `useParams()` and `useSearchParams()` hooks instead of receiving params as props.

**Files Modified**:
- `src/app/storybook/share/[shareId]/page.tsx`

---

#### `820613c` - Update Git workflow to single-push pattern

**Type**: Process

**Summary**: Updated CLAUDE.md with improved Git workflow that uses `git commit --amend` to include the commit ID in CHANGES.md before pushing, avoiding two Firebase builds per change.

**Files Modified**:
- `CLAUDE.md`

---

#### `fae8415` - Fix share link errors and public page layout

**Type**: Bug Fix

**Summary**: Fixed two issues with public storybook share links:
1. FAILED_PRECONDITION error - The collectionGroup query on shareTokens required a Firestore index. Replaced with a `shareLinks` lookup collection that maps shareId → storyId.
2. Header showing authenticated UI - The share page was showing "Switch to Parent" in the header. Added route detection in Providers to hide the header/chrome on public routes.

**Changes**:
- Created `shareLinks` collection for share link lookups (avoids collectionGroup index)
- Updated share API POST to write to both shareTokens and shareLinks
- Updated share API GET to use shareLinks lookup instead of collectionGroup query
- Added PUBLIC_ROUTES detection in Providers to hide header on public pages
- Updated Firestore security rules to v19 with shareLinks collection

**Files Modified**:
- `src/app/api/storyBook/share/route.ts`
- `src/app/providers.tsx`
- `firestore.rules`
- `docs/SCHEMA.md`

---

### 2026-01-03

#### `3a06d54` - Enhanced storybook sharing with immersive viewer

**Type**: Feature

**Summary**: Parents can now share finalized storybooks with friends and family via a secure share link. Shared storybooks display in the same immersive full-screen reader that children use, with optional passcode protection and expiration dates.

**Changes**:
- Updated `/api/storyBook/share` POST to support new storybook model (storybookId parameter)
- Updated `/api/storyBook/share` GET to read pages from storybook subcollection
- Replaced basic card grid in `/storybook/share/[shareId]` with ImmersivePlayer component
- Added welcome screen with cover image and "Tap to read" button
- Added Share card to storybook viewer page with create/revoke controls
- Added passcode toggle and custom passcode input
- Share tokens now store storyId and storybookId for proper data location

**Files Modified**:
- `src/app/api/storyBook/share/route.ts`
- `src/app/storybook/share/[shareId]/page.tsx`
- `src/app/storybook/[bookId]/page.tsx`
- `docs/API.md`
- `docs/SCHEMA.md`

---

#### `a52d764` - Add global image prompt configuration

**Type**: Feature

**Summary**: Added configurable global image prompt that is prepended to all image generation requests. Allows setting consistent guidelines for image style, safety, and appropriateness across all storybook illustrations.

**Changes**:
- Added `ImagePromptConfig` type to types.ts
- Created `image-prompt-config.server.ts` with caching
- Created `/api/admin/system-config/image-prompt` API route
- Created `/admin/image-prompt` admin page
- Updated `story-image-flow.ts` to use global image prompt
- Added link to admin page under AI Prompts section

**Files Created**:
- `src/lib/image-prompt-config.server.ts`
- `src/app/api/admin/system-config/image-prompt/route.ts`
- `src/app/admin/image-prompt/page.tsx`

**Files Modified**:
- `src/lib/types.ts`
- `src/ai/flows/story-image-flow.ts`
- `src/app/admin/page.tsx`
- `docs/SCHEMA.md`
- `docs/API.md`

---

#### `ffea343` - Add Report Issue button for all users

**Type**: Feature

**Summary**: When enabled via the "Report Issue Button" toggle in Admin > Diagnostics, a warning icon button appears in the header for all authenticated users. Clicking it opens a dialog where users can describe an issue, which is then emailed to all users with maintenanceUser=true.

**Details**:
- ReportIssueButton component with dialog and loading states
- /api/report-issue endpoint using notifyMaintenanceError
- Toggle in admin diagnostics settings (showReportIssueButton)
- Automatically includes page path, user info, and browser diagnostics
- Available to ALL users (parents, writers, admins) when enabled

**Files Created**:
- `src/app/api/report-issue/route.ts`
- `src/components/report-issue-button.tsx`

**Files Modified**:
- `src/app/admin/page.tsx`
- `src/components/header.tsx`
- `src/hooks/use-diagnostics.tsx`
- `docs/SCHEMA.md`
- `docs/API.md`

---

#### `3dd9532` - Add maintenance error email notifications

**Type**: Feature

**Summary**: Production-ready error notification system. When AI flows fail, maintenance users receive detailed email notifications with error context and diagnostics.

**Details**:
- Added `maintenanceUser` flag to UserProfile (users/{uid})
- Added `maintenanceError` email template type with {{flowName}} and {{errorType}} placeholders
- Created `maintenanceErrorTemplate()` builder with error details, page path, and diagnostics JSON
- Created `notifyMaintenanceError()` and `getMaintenanceEmails()` functions
- Added "Maint On/Off" toggle to Admin → Users page
- Added maintenanceError template to Admin → Email Config page
- storyImageFlow now sends notification emails on failures with extended diagnostics:
  - Story context (title, childId, parentUid, sessionId)
  - Page context (kind, pageNumber, entityIds, imagePrompt preview)
  - Configuration (model, dimensions, aspect ratio, style)
  - Full logs for debugging

**Modified files**:
- `src/lib/types.ts` - Added maintenanceUser to UserProfile, maintenanceError to EmailTemplateType
- `src/lib/email/templates.ts` - Added MaintenanceErrorDetails type and maintenanceErrorTemplate()
- `src/lib/email/notify-admins.ts` - Added notifyMaintenanceError() function
- `src/lib/email/get-notified-users.ts` - Added getMaintenanceUsers() and getMaintenanceEmails()
- `src/app/admin/users/page.tsx` - Added maintenance user toggle button
- `src/app/admin/email-config/page.tsx` - Added maintenanceError template configuration
- `src/ai/flows/story-image-flow.ts` - Integrated maintenance error notifications
- `docs/SCHEMA.md` - Documented maintenanceUser field and maintenanceError template

---

#### `a6eea18` - Add retry tracking to AI flow logs and hide generation logs

**Type**: Enhancement

**Summary**: AI flow logs now include retry tracking information (attempt number, max attempts, retry reason). Generation logs on storybook viewer are now hidden unless diagnostics panel is enabled.

**Details**:
- Added `attemptNumber`, `maxAttempts`, `retryReason` parameters to `logAIFlow`
- story-image-flow logs which attempt is being made and why it's retrying
- "Last generation logs" on `/storybook/[bookId]` only visible when diagnostics enabled
- Uses `useDiagnosticsOptional` hook to check `showDiagnosticsPanel` setting

**Modified files**:
- `src/lib/ai-flow-logger.ts`
- `src/ai/flows/story-image-flow.ts`
- `src/app/storybook/[bookId]/page.tsx`

---

#### `6660e57` - Fix retry order: remove style examples first, keep reference photos

**Type**: Bug Fix

**Summary**: The retry logic was removing reference photos first, but style example images (e.g., Dr. Seuss samples) are more likely to trigger copyright filters.

**Details**:
- Attempt 1: Full prompt with style examples, reference photos, and actor details
- Attempt 2: Remove style example images only (likely copyright trigger), keep reference photos and actor details
- Attempt 3: Minimal prompt - just art style text and scene, no images at all
- This preserves character consistency (reference photos) while removing the copyrighted style examples

**Modified files**:
- `src/ai/flows/story-image-flow.ts`

---

#### `ecf4c46` - Retry with simpler prompts when Gemini returns no image

**Type**: Enhancement

**Summary**: When Gemini returns a successful response but no image (content filtering), automatically retry with progressively simpler prompts.

**Details**:
- Attempt 1: Full prompt with reference photos, style examples, and actor details
- Attempt 2: Simplified prompt - just art style and scene, no reference photos
- Attempt 3: Minimal prompt - bare art style and scene only
- This gives content-filtered scenes 3 chances with different complexity levels
- Better final error messages indicating all 3 attempts failed

**Modified files**:
- `src/ai/flows/story-image-flow.ts`

---

#### `bc110b4` - Improve error messages when Gemini returns no image

**Type**: Enhancement

**Summary**: Better error messages when image generation completes but produces no image (usually due to content filtering).

**Details**:
- When Gemini's finish reason indicates safety blocking, show a clear message
- Log the finishReason and finishMessage for debugging
- Suggests actionable fixes: simplify scene, modify art style, etc.
- Handles cases where model returns text explanation instead of image

**Modified files**:
- `src/ai/flows/story-image-flow.ts`

---

#### `b9433d3` - Improve error display in storybook viewer page

**Type**: Enhancement

**Summary**: Show detailed error messages when image generation fails, and always display logs even on partial success.

**Details**:
- When viewing a failed page, the `imageMetadata.lastErrorMessage` is now displayed in an alert
- The `triggerImageJob` function now always captures logs (even when some images fail)
- Error messages now include partial success info (e.g., "20/24 images completed")
- Helps diagnose why specific pages fail (e.g., content filtering, rate limits)
- Added client-side placeholder resolution for page text (fixes unresolved `$$childId$$` showing)

**Modified files**:
- `src/app/storybook/[bookId]/page.tsx`

---

#### `1249e92` - Add retry button for failed image generation and fix TTS pronunciation

**Type**: Bug Fix / Enhancement

**Summary**: Added "Try Again" button on book generating page when image generation fails, and fixed TTS narration to use pronunciation hints for character names.

**Details**:
- **Retry Button**: When image generation fails (e.g., "One or more pages failed to render"), a "Try Again" button now appears. This calls the existing `/api/storybookV2/images` endpoint which only regenerates pages without `imageStatus === 'ready'`.
- **TTS Pronunciation Fix**: The `storyPageAudioFlow` was using `displayText` (already resolved without pronunciation) instead of `bodyText` with pronunciation hints. Now always resolves `bodyText` with `replacePlaceholdersForTTS()` which uses `namePronunciation` field for correct pronunciation of names like "Siobhan" → "shiv-AWN".
- **Client-side Placeholder Resolution**: Added fallback placeholder resolution in `ImmersivePlayer` using `useResolvePlaceholdersMultiple` hook for pages that may not have `displayText` pre-resolved.

**Modified files**:
- `src/app/child/[childId]/book/[storybookId]/generating/page.tsx` - Added retry button and handler
- `src/ai/flows/story-page-audio-flow.ts` - Fixed TTS to always use pronunciation hints
- `src/components/book-reader/immersive-player.tsx` - Added client-side placeholder resolution fallback

---

#### `086400b` - Add editable name and description fields to story generators admin page

**Type**: Enhancement

**Summary**: Story generator names and descriptions can now be edited in the admin UI and are reflected throughout the app.

**Details**:
- Added "General" tab with editable name and description fields
- Changes to generator names are stored in Firestore and displayed throughout the app
- Falls back to hardcoded defaults if name/description not set in database
- Also allows editing for the "beat" generator (was previously read-only)

**Modified files**:
- `src/app/admin/storyGenerators/page.tsx`

---

#### `612e996` - Fix single-dollar placeholder regex to allow hyphens and underscores

**Type**: Bug Fix

**Summary**: Single-dollar placeholder pattern was not matching IDs containing hyphens like `$my-first-child-147343$`.

**Details**:
- The regex `[a-zA-Z0-9]{15,}` only matched alphanumeric characters
- Firestore document IDs can contain hyphens and underscores
- Changed all patterns to `[a-zA-Z0-9_-]{15,}` to match IDs like `my-first-child-147343`

**Modified files**:
- All 9 files containing single-dollar placeholder regex patterns

---

#### `23c4792` - Fix background music restart and add single-dollar placeholder fallback

**Type**: Bug Fix / Enhancement

**Summary**: Fixed background music restarting from the beginning when narration starts, and extended single-dollar placeholder fallback to all placeholder extraction functions.

**Details**:

Background music fix:
- Music was restarting because the effect would call `play()` again when `isSpeaking` became true
- Changed logic to start music once when story creation begins and keep playing continuously
- Music now loops automatically (audio.loop = true in the hook)
- Only stops when story is complete or user manually disables it
- Added `musicStartedRef` to track whether music has already been started for the session

Placeholder resolution extension:
- The earlier fix only updated resolution functions, but extraction functions still only handled `$$id$$`
- Updated all `extractActorIds` and `extractEntityIds` functions to also match `$id$` format
- Uses 15+ char alphanumeric pattern to avoid matching currency amounts like $100

**Modified files**:
- `src/components/story/story-browser.tsx` - Music control logic and extractActorIdsFromText
- `src/ai/flows/story-compile-flow.ts` - extractActorIds function
- `src/ai/flows/story-page-flow.ts` - extractEntityIds function
- `src/ai/flows/story-synopsis-flow.ts` - extractActorIds function
- `src/ai/flows/story-text-compile-flow.ts` - extractActorIds function
- `src/lib/resolve-placeholders.server.ts` - replacePlaceholdersWithDescriptions function

---

#### `f7d4d2a` - Fix placeholder resolution for single $ format

**Type**: Bug Fix

**Summary**: Placeholder resolution was failing because the AI model sometimes outputs placeholders with single dollar signs (`$id$`) instead of the correct double dollar sign format (`$$id$$`).

**Details**:
- The regex `/\$\$([^$]+)\$\$/g` only matched double dollar sign format
- AI models (particularly Gemini) occasionally output single dollar format despite instructions
- Added fallback regex `/\$([a-zA-Z0-9]{15,})\$/g` to also match single $ format
- Minimum 15 chars requirement prevents false positives on currency amounts like $100

**Modified files**:
- `src/lib/resolve-placeholders.server.ts` - All server-side resolution functions
- `src/lib/resolve-placeholders.ts` - Client-side resolution functions
- `src/hooks/use-resolve-placeholders.ts` - React hook for placeholder resolution
- `src/lib/story-context-builder.ts` - extractActorIdsFromText function

---

#### `9d13242` - Fix background tasks not completing on story compilation

**Type**: Bug Fix

**Summary**: Background tasks (title generation, actor avatar, audio narration) were not completing on serverless platforms because they were fire-and-forget and could be terminated when the HTTP response was sent.

**Details**:
- Root cause: Background flows (storyTitleFlow, storyActorAvatarFlow, storyAudioFlow) were triggered without awaiting, and serverless functions terminate after response is sent
- Solution: Use Next.js `after()` API to ensure background tasks complete even after response
- Tasks now run in parallel using `Promise.allSettled` with proper result logging
- This fixes synopsis, title, and cast avatar not being generated after story completion

**Modified files**:
- `src/app/api/storyCompile/route.ts` - Added after() for background tasks

---

#### `31f432c` - Fix Firestore undefined value error in seed generators

**Type**: Bug Fix

**Summary**: Fixed "Cannot use undefined as a Firestore value" error when clicking "Seed Generators" button on admin page.

**Changes**:
- Changed from direct property assignment to conditional spreads
- Only includes backgroundMusic, prompts, createdAt if they exist on the document

**Files Modified**:
- `src/app/api/admin/story-generators/seed/route.ts`

---

#### `404f5d0` - Fix first page TTS autoplay blocked and avatar fallback delay

**Type**: Bug Fix

**Summary**: Fixed two issues: TTS audio not playing on first page due to browser autoplay restrictions, and character introduction card showing blank/random avatar while loading.

**Details**:
- TTS autoplay blocking: Browser blocks audio.play() without user gesture on first page load
  - Added `hasQueuedAudio` and `resumeQueuedAudio` to useTTS hook to queue blocked audio
  - Added "Tap to hear the story" button when autoplay is blocked
  - User can tap to start TTS, subsequent pages play automatically
- Avatar fallback delay: Radix AvatarFallback has 600ms default delay before showing
  - Changed default `delayMs` from 600 to 0 to show fallback immediately
  - Prevents blank/random image flash while avatar loads

**Modified files**:
- `src/hooks/use-tts.ts` - Added audio queuing for autoplay blocking
- `src/hooks/use-story-tts.ts` - Exposed new queued audio properties
- `src/components/story/story-browser.tsx` - Added "Tap to hear" button
- `src/components/ui/avatar.tsx` - Set fallback delayMs default to 0

---

#### `a490b42` - Fix seed route to properly update nested capabilities

**Type**: Bug Fix

**Summary**: Story generator seed route was not properly updating nested `capabilities` object due to shallow merge behavior.

**Details**:
- Changed from `batch.update()` to `batch.set()` with `merge: false`
- Preserves user-configured fields (backgroundMusic, prompts, createdAt)
- Fixes gemini4 still showing story type selection despite `requiresStoryType: false`

**Modified files**:
- `src/app/api/admin/story-generators/seed/route.ts`

---

#### `bcc66fb` - Add story generators admin page with music and prompts

**Type**: Feature

**Summary**: Added admin UI for configuring story generators (wizard, gemini3, gemini4) with background music generation and custom AI prompt editing.

**Details**:
- Extended `StoryGenerator` type with `backgroundMusic` and `prompts` fields
- Created `/api/music/generate-generator` API for generator music generation
- Updated wizard, gemini3, and gemini4 flows to read prompts from Firestore with fallback to hardcoded defaults
- Created `/admin/storyGenerators` page for managing generators
- Admin can generate background music for each generator (same as story types)
- Admin can view and edit all AI prompts with changes taking effect immediately

**Modified files**:
- `src/lib/types.ts` - Extended StoryGenerator type
- `src/app/api/music/generate-generator/route.ts` - New API
- `src/ai/flows/story-wizard-flow.ts` - Added Firestore prompt loading
- `src/ai/flows/gemini3-flow.ts` - Added Firestore prompt loading
- `src/ai/flows/gemini4-flow.ts` - Added Firestore prompt loading
- `src/app/admin/storyGenerators/page.tsx` - New admin page
- `docs/SCHEMA.md` - Updated with new fields

---

#### `5d01911` - Fix documentPath error in image generation

**Type**: Bug Fix

**Summary**: Image generation was failing with "documentPath is not a valid resource path" error when entity IDs contained empty strings from the AI pagination response.

**Details**:
- The AI pagination flow sometimes returns empty strings in the `actors` array
- When passed to Firestore `where('__name__', 'in', [...])` query, empty strings cause an error
- Added filtering in `fetchEntityReferenceData` and `fetchEntityAvatarsOnly` to remove empty/whitespace-only IDs
- Added early return if all IDs are filtered out

**Files Modified**:
- `src/ai/flows/story-image-flow.ts`

---

#### `5c6f4de` - Fix story completion flow with explicit Continue button

**Type**: Enhancement

**Summary**: Story completion now keeps the final story visible and requires the user to click "Continue to My Stories" to proceed, ensuring they can read their story before being redirected.

**Details**:
- Removed 5-second auto-compile timeout that was auto-advancing users
- Added "Continue to My Stories" button on the completion screen
- Button triggers story compilation which kicks off background tasks:
  - Audio narration generation (storyAudioFlow)
  - Cast avatar generation (storyActorAvatarFlow)
  - Title generation (storyTitleFlow)
- Standardized across all four story generators (wizard, gemini3, gemini4, beat)
- All generators use the same StoryBrowser component for consistent behavior

**Files Modified**:
- `src/components/story/story-browser.tsx`

---

#### `c0d3d9c` - Add full-width story controls bar below header

**Type**: Enhancement

**Summary**: Replaced floating controls with a proper full-width control bar that sits below the main header, resolving layout overlap issues.

**Details**:
- Story Controls Bar: sticky at `top-14` (below 56px header), full width
- Left side: Shows generator name (e.g., "Story Wizard")
- Right side: Music toggle, Read to Me toggle, Settings link
- Labels shown on larger screens (`sm:inline`), icons only on mobile
- Matches header styling with backdrop blur and border
- Updated `SpeechModeToggle` to support `showLabel` prop

**Files Modified**:
- `src/components/story/story-browser.tsx`
- `src/components/child/speech-mode-toggle.tsx`

---

#### `2bcf1b9` - Fix gemini4 generator to skip story type selection

**Type**: Bug Fix

**Summary**: The Guided Story (gemini4) flow was showing story type selection but didn't actually use it. Changed `requiresStoryType` to `false`.

**Details**:
- The gemini4 flow uses its own internal phase system (opening, setting, characters, conflict, resolution)
- It doesn't use story types from the storyTypes collection
- Now skips story type selection and goes directly to the story
- **Action Required**: Re-run the seed API at `/api/admin/story-generators/seed` or manually update `storyGenerators/gemini4` in Firestore

**Files Modified**:
- `src/app/api/admin/story-generators/seed/route.ts`

---

#### `455558b` - Fix wizard flow and TTS autoplay issues

**Type**: Bug Fix

**Summary**: Fixed two issues: wizard flow calling wrong API after first selection, and TTS showing error toast for browser autoplay restrictions.

**Changes**:

1. **Fix wizard 500 error after first selection**
   - Story browser was incorrectly calling `/api/storyEnding` for wizard generator
   - When no arc steps exist (wizard doesn't use story types), it treated this as "reached end"
   - Now only applies arc step management for generators with `requiresStoryType: true`
   - Wizard handles its own completion via `isStoryComplete` flag in API response

2. **Handle browser TTS autoplay restrictions**
   - Browsers block `audio.play()` when not triggered by user gesture
   - Added `NotAllowedError` handling to suppress the error toast
   - User can tap any element to enable audio playback after

**Files Modified**:
- `src/components/story/story-browser.tsx`
- `src/hooks/use-tts.ts`

---

#### `7524fd9` - Fix home icon to navigate to child dashboard

**Type**: Bug Fix

**Summary**: When logged in as a child, clicking the header logo now navigates to `/child/{childId}` instead of the root path.

**Files Modified**:
- `src/components/header.tsx`

---

#### `02b7c8e` - Fix create-book flow and add diagnostics

**Type**: Bug Fix

**Summary**: Fixed three issues in the storybook creation flow: output type selection being skipped, Firestore "documentPath" errors, and missing diagnostics panel.

**Changes**:

1. **Create-book no longer skips output type selection**
   - Previously, if story had `metadata.storyOutputTypeId`, it would skip directly to art style selection
   - Now always shows output type selection, with pre-selection if available

2. **Fix "documentPath" error in page generation**
   - Empty or invalid actor IDs in `story.actors` could cause Firestore doc() calls to fail
   - Added filtering to remove empty/invalid IDs before querying

3. **Add DiagnosticsPanel to book generating page**
   - Shows storybook generation state, page/image generation status, progress info

**Files Modified**:
- `src/app/child/[childId]/create-book/[storyId]/page.tsx`
- `src/ai/flows/story-page-flow.ts`
- `src/app/child/[childId]/book/[storybookId]/generating/page.tsx`

---

#### `41d269e` - Add separate music and narration toggles to story browser

**Type**: Enhancement

**Summary**: Story browser header now has separate toggles for background music and TTS narration, allowing users to control each independently.

**Changes**:

- Added `musicEnabled` state for user music preference
- Music toggle button with Music/VolumeX icons
- Narration toggle using existing SpeechModeToggle component
- Fixed header layout with contained box styling (rounded, backdrop blur)
- Consistent button sizing (h-8 w-8) to prevent overlap
- Replaced MusicOff with VolumeX (MusicOff doesn't exist in lucide-react)

**Files Modified**:
- `src/components/story/story-browser.tsx`

---

#### `49db01e` - Enable "Read to Me" by default for new children

**Type**: Enhancement

**Summary**: New child profiles now have TTS narration enabled by default, so parents don't need to manually configure voice settings.

**Changes**:

- Set `preferredVoiceId` to `DEFAULT_TTS_VOICE` (Alice - British) on new children
- Set `autoReadAloud` to `true` on new children
- Updated both EntityEditor and admin create page

**Files Modified**:
- `src/components/shared/EntityEditor.tsx`
- `src/app/admin/create/page.tsx`

---

### 2026-01-02

#### `bc4cd31` - Fix wizard flow placeholder resolution and story compilation

**Type**: Bug Fix

**Summary**: Fixed three issues with the wizard story flow: unresolved placeholders in final story, immediate redirect after completion, and missing cast avatar generation.

**Changes**:

1. **Placeholder Resolution in Wizard Flow**:
   - The entity map only included characters, not the main child
   - Added childId, mainChild, and siblings to the entity map using EntityMap type
   - Now `$$childId$$` placeholders resolve correctly to the child's name

2. **Final Story Display Duration**:
   - Story was immediately redirecting after completion (no time to read)
   - Added 5-second delay to show final story before auto-compile
   - Set browserState to 'complete' to display the story first

3. **Wizard Mode Story Compilation**:
   - storyCompileFlow didn't handle wizard mode (requiresStoryType: false)
   - Added dedicated wizard mode handler that:
     - Loads existing story created by wizard flow
     - Extracts actors from session (childId always included)
     - Generates synopsis if not present
     - Sets up actors, generation statuses (actorAvatarGeneration: a2a0dbe)
     - Returns storyId to trigger background tasks (avatar, title, audio)

**Files Modified**:
- `src/ai/flows/story-wizard-flow.ts` - Include child/siblings in entity map
- `src/ai/flows/story-compile-flow.ts` - Add wizard mode handling
- `src/components/story/story-browser.tsx` - Add delay before redirect

---

#### `08e8eab` - Fix placeholder resolution in wizard API response

**Type**: Bug Fix

**Summary**: The Story Wizard API was returning questions and choices with unresolved `$$childId$$` placeholders, causing raw placeholder text to display instead of the child's name.

**Changes**:

1. **Placeholder Resolution**:
   - Import `resolveEntitiesInText` and `replacePlaceholdersInText` from server utilities
   - Extract all entity IDs from question and choice texts
   - Resolve placeholders before returning response
   - Set `questionResolved` and `textResolved` fields with resolved text

**Files Modified**:
- `src/app/api/storyWizard/route.ts`

---

#### `c367dc0` - Add ending flow integration to StoryBrowser

**Type**: Feature

**Summary**: StoryBrowser now properly handles story completion by calling the ending API when the arc completes, displaying ending choices, and auto-compiling when the user selects an ending.

**Changes**:

1. **Ending Flow Integration**:
   - Added `callEndingAPI()` function to call `/api/storyEnding`
   - When arc reaches last step, calls ending API instead of beat API
   - Stores ending options in Firestore messages collection
   - Displays ending choices with `isEndingPhase: true`

2. **Ending Selection**:
   - When user selects an ending option, saves `selectedEndingId` and `selectedEndingText` to session
   - Triggers auto-compile after ending selection
   - Redirects to completion path after compile

3. **Additional Diagnostics**:
   - Added `generatorError` to diagnostics panel
   - Added `firestoreReady` flag to verify Firestore connection

**Files Modified**:
- `src/components/story/story-browser.tsx`

---

#### `6cb2ceb` - Add storyGenerators to Firestore rules (v18)

**Type**: Bugfix

**Summary**: The `storyGenerators` collection was missing from security rules, causing "Generator not found" errors.

**Files Modified**:
- `firestore.rules`

---

#### `31a19ee` - Fix StoryBrowser arc progression and add diagnostics

**Type**: Bugfix

**Summary**: Fixed critical bug where StoryBrowser wasn't incrementing the arcStepIndex when options were selected, preventing story progression. Added comprehensive diagnostics to debug flow state.

**Changes**:

1. **Arc Step Progression**:
   - Added arcStepIndex increment when child selects an option
   - Fetches arc template from story type to calculate next step
   - Detects when arc ends and transitions to ending phase
   - Only increments during normal story phase (not ending phase)

2. **Enhanced Diagnostics Panel**:
   - Added `errorMessage` display for error state visibility
   - Added generator info (name, endpoint, requiresStoryType, etc.)
   - Added session info (storyTypeId, arcStepIndex, currentPhase)
   - Added story type info (id, name, arcStepsCount)
   - Renamed `limit` import to `firestoreLimit` to avoid conflicts

**Files Modified**:
- `src/components/story/story-browser.tsx`

---

#### `1986cab` - Unify story play pages with StoryBrowser

**Type**: Refactor

**Summary**: All story generator APIs now return a standard `StoryGeneratorResponse` format, and both the parent-facing `/story/play` and new kids PWA `/kids/play` routes use the unified `StoryBrowser` component.

**Changes**:

1. **Normalized API Routes**:
   - `/api/storyBeat` - Now returns `StoryGeneratorResponse` with `headerText` for story continuation
   - `/api/gemini3` - Now returns `StoryGeneratorResponse` with merged option text
   - `/api/gemini4` - Now returns `StoryGeneratorResponse` with `isMoreOption` support

2. **Extended Types** (`src/lib/types.ts`):
   - Added `headerText`, `headerTextResolved` to `StoryGeneratorResponse` for beat mode
   - Added `isMoreOption` to `StoryGeneratorResponseOption` for gemini4 "Tell me more"

3. **Enhanced StoryBrowser** (`src/components/story/story-browser.tsx`):
   - Added `headerText` display for story continuation (beat mode)
   - Added ending phase handling
   - Added auto-compile on story completion
   - Added message storage in Firestore
   - Added actor ID extraction and tracking
   - Added completion redirect support

4. **Simplified Play Page** (`src/app/story/play/[sessionId]/page.tsx`):
   - Reduced from ~1200 lines to ~95 lines
   - Now uses `<StoryBrowser />` for all story modes (beat, gemini3, gemini4)

5. **New Kids PWA Play Page** (`src/app/kids/play/[sessionId]/page.tsx`):
   - New route for interactive story creation in kids PWA
   - Uses StoryBrowser with kids-specific settings (no settings link)
   - Enforces child session ownership

**Files Modified**:
- `src/lib/types.ts` - Extended StoryGeneratorResponse types
- `src/app/api/storyBeat/route.ts` - Normalized to StoryGeneratorResponse
- `src/app/api/gemini3/route.ts` - Normalized to StoryGeneratorResponse
- `src/app/api/gemini4/route.ts` - Normalized to StoryGeneratorResponse
- `src/components/story/story-browser.tsx` - Enhanced for all modes
- `src/app/story/play/[sessionId]/page.tsx` - Simplified to use StoryBrowser

**Files Created**:
- `src/app/kids/play/[sessionId]/page.tsx` - New kids PWA play page

---

#### `3c5632e` - Migrate wizard page to StoryBrowser

**Type**: Refactor

**Summary**: First migration to the unified StoryBrowser architecture. The wizard page now uses the StoryBrowser component instead of its own custom UI.

**Changes**:

1. **New API Route** (`src/app/api/storyWizard/route.ts`):
   - Wraps `storyWizardFlow` with standard `StoryGeneratorResponse` format
   - Stores wizard Q&A state in session (`wizardAnswers`, `wizardLastQuestion`, `wizardLastChoices`)
   - Enables StoryBrowser to drive the wizard flow

2. **Updated Types** (`src/lib/types.ts`):
   - Added `wizardAnswers?: StoryWizardAnswer[]` to `StorySession`

3. **Refactored Wizard Page** (`src/app/story/wizard/[sessionId]/page.tsx`):
   - Now uses `<StoryBrowser generatorId="wizard" />` instead of custom UI
   - Reduced from ~200 lines to ~100 lines
   - Gains: TTS, A/B/C labels, speech toggle header, consistent styling

**Files Modified**:
- `src/lib/types.ts` - Added wizardAnswers to StorySession
- `src/app/api/storyWizard/route.ts` - New API route
- `src/app/story/wizard/[sessionId]/page.tsx` - Migrated to StoryBrowser
- `docs/SCHEMA.md` - Added wizard fields to storySessions
- `docs/API.md` - Added storyWizard endpoint

---

#### `53da81c` - Add Story Browser architecture foundation

**Type**: Feature (Foundation)

**Summary**: Added the foundation for a unified "Story Browser" component that will provide consistent UI across all story generation modes (wizard, gemini3, gemini4, beat).

**Concept**: The StoryBrowser treats story generators as pluggable backends that advertise their capabilities. The browser adapts its UI based on what each generator supports (e.g., "More options" button only shown if generator supports it).

**Changes**:

1. **New Types** (`src/lib/types.ts`):
   - `StoryGenerator` - Generator configuration with capabilities and styling
   - `StoryGeneratorCapabilities` - What features a generator supports
   - `StoryGeneratorStyling` - UI customization (gradient, icon, loading message)
   - `StoryGeneratorResponse` - Standard API response format for all generators

2. **New Collection** (`storyGenerators`):
   - Firestore collection for generator configurations
   - Documents define capabilities, API endpoint, and styling
   - Enables adding new generators without code changes

3. **New Component** (`src/components/story/story-browser.tsx`):
   - Self-contained component for all story interaction
   - Handles: TTS, placeholder resolution, A/B/C labels, background music
   - Internal state machine: loading → story_type → generating → question → character_intro → complete
   - Adapts UI based on generator capabilities

4. **Seed API** (`/api/admin/story-generators/seed`):
   - Seeds default generator configurations (wizard, gemini3, gemini4, beat)
   - Admin-only endpoint

**Next Steps** (in subsequent commits):
- Migrate `/story/wizard/[sessionId]` to use StoryBrowser
- Migrate `/story/play/[sessionId]` to use StoryBrowser
- Create `/kids/play/[sessionId]` using StoryBrowser

**Files Created**:
- `src/components/story/story-browser.tsx`
- `src/app/api/admin/story-generators/seed/route.ts`

**Files Modified**:
- `src/lib/types.ts` - Added StoryGenerator types
- `src/components/story/index.ts` - Export StoryBrowser
- `docs/SCHEMA.md` - Document storyGenerators collection

---

#### `a78b05a` - Fix multiple story generation flow issues

**Type**: Bug Fix

**Summary**: Fixed three issues preventing Gemini3 and Guided Story modes from working correctly.

**Issues Fixed**:

1. **Story type picker shown incorrectly for Gemini3/Gemini4 modes**
   - Gemini3 and Gemini4 modes have their own flows and don't need story types
   - But the play page was showing "Pick your kind of story" which then routed to storyBeatFlow
   - Fixed by excluding Gemini modes from the `showStoryTypePicker` condition

2. **Gemini3 "maximum nesting depth" schema error**
   - The Gemini3 output schema was too complex with nested objects, optional+nullable fields, and z.enum
   - Gemini API has limits on schema nesting depth
   - Simplified the schema by: separating the option schema, removing `.nullable()`, using `z.string()` instead of `z.enum` for characterType

3. **storyBeatFlow "user role" error**
   - Error: "Please ensure that single turn requests end with a user role"
   - When using the `messages` array with Genkit, Gemini API requires the last message to be from the user
   - Added check for last message role before using messages array; falls back to legacy system when last message is from model

**Files Modified**:
- `src/app/story/play/[sessionId]/page.tsx` - Added `isGeminiMode` check to `showStoryTypePicker`
- `src/ai/flows/gemini3-flow.ts` - Simplified `Gemini3OutputSchema` to avoid nesting depth limits
- `src/ai/flows/story-beat-flow.ts` - Added `lastMessageIsFromUser` check before using messages array

---

#### `dd0a7cb` - Fix story wizard "Cannot read properties of undefined" error

**Type**: Bug Fix

**Summary**: Fixed the story wizard failing with "Cannot read properties of undefined (reading 'content')" when starting a new wizard session with no previous answers.

**Root Cause**: When the story wizard was called with an empty `answers` array (the initial call), it passed an empty `messages` array to Genkit's `ai.generate()`. The Genkit library has issues processing empty message arrays with the `system` parameter, causing internal errors.

**Fix**: Added a conditional check - when there are no previous messages, use `prompt` parameter instead of `messages` with `system`. This matches the pattern used in `story-beat-flow.ts`.

**Files Modified**:
- `src/ai/flows/story-wizard-flow.ts` - Added conditional for empty messages array

---

#### `2dfbea3` - Add email configuration admin page

**Type**: Feature

**Summary**: Added a full email configuration system that allows admins to configure the sender email address and customize the content of all system emails from the admin dashboard.

**Features**:
- Configurable sender email address (stored in Firestore instead of hardcoded)
- Customizable email templates for all notification types:
  - Order submitted
  - Order status changed
  - Order approved
  - Order rejected
  - Order cancelled
  - Test email
- Per-template settings: subject, heading, body text, button text, button URL
- Enable/disable toggle for each email type
- Brand color picker for email buttons
- Customizable footer text
- 1-minute cache for email config to reduce Firestore reads
- New admin page at `/admin/email-config` with tabbed interface

**Files Created**:
- `src/app/admin/email-config/page.tsx` - Email configuration admin page

**Files Modified**:
- `src/lib/types.ts` - Added EmailConfig, EmailTemplate, EmailTemplateType types and DEFAULT_EMAIL_CONFIG
- `src/lib/email/send-email.ts` - Now reads sender from Firestore config with caching
- `src/lib/email/templates.ts` - Refactored to use configurable templates from Firestore
- `src/lib/email/notify-admins.ts` - Updated to handle async templates that may return null
- `src/app/api/admin/test-email/route.ts` - Now uses configurable test email template
- `src/app/admin/page.tsx` - Added link to email configuration page
- `docs/SCHEMA.md` - Added systemConfig/email documentation
- `docs/API.md` - Updated test-email route documentation

---

#### `065d663` - Add preferred flag to image styles

**Type**: Feature

**Summary**: Added a `preferred` boolean field to ImageStyle. When set to true, these styles appear first in child-facing image style selection, sorted alphabetically within the preferred group, followed by non-preferred styles also sorted alphabetically.

**Files Modified**:
- `src/lib/types.ts` - Added `preferred?: boolean` field to ImageStyle type
- `docs/SCHEMA.md` - Documented the new field
- `src/app/child/[childId]/create-book/[storyId]/page.tsx` - Sort preferred styles first
- `src/app/kids/create/[sessionId]/style/page.tsx` - Sort preferred styles first
- `src/app/admin/image-styles/page.tsx` - Added Preferred badge and toggle switch in editor

---

#### `258f1b6` - Remove help-child from parent's children list

**Type**: Bug fix

**Summary**: The demo "help-child" document was being fetched and displayed to parents on their /parent/children page. This was intended for wizard demonstrations but was incorrectly showing the demo child to all parents.

**Files Modified**:
- `src/app/parent/children/page.tsx` - Removed fetchHelpChild logic and getDoc import

---

#### `63fc311` - Schema cleanup: Remove deprecated fields

**Type**: Cleanup

**Summary**: Removed deprecated and redundant fields from the schema to simplify the data model. Pre-resolved text fields are no longer stored; consumers now resolve placeholders dynamically.

**Fields Removed**:
- **ChildProfile**: `speechModeEnabled` (use `autoReadAloud`), `estimatedLevel`, `favouriteGenres`, `favouriteCharacterTypes`, `preferredStoryLength`, `helpPreference`, `preferences` object
- **Character**: `role` (use `type`), `traits` (use `likes`), `sessionId`, `visualNotes`, `realPersonRef`
- **StorySession**: `storyTypeName` (lookup from storyTypeId), `finalStoryText` (use Story.storyText)
- **ChatMessage**: `textResolved`, `optionsResolved` (resolve dynamically with `useResolvePlaceholders` hook)

**Files Modified**:
- `src/lib/types.ts` - Removed deprecated type fields
- `src/lib/resolve-placeholders.ts` - Updated to use `type`/`likes` instead of `role`/`traits`
- `src/lib/child-preferences.ts` - Updated to use new field names
- `src/ai/flows/story-compile-flow.ts` - Stopped writing `finalStoryText`
- `src/ai/flows/story-image-flow.ts` - Updated character description building
- `src/ai/flows/story-page-flow.ts` - Updated character description building
- `src/ai/flows/character-traits-flow.ts` - Updated to use `type`/`likes`
- `src/ai/flows/start-story-flow.ts` - Removed legacy field initialization
- `src/ai/flows/story-chat-flow.ts` - Removed `finalStoryText` from schema
- `src/app/story/play/[sessionId]/page.tsx` - Stopped writing resolved text fields
- `src/app/story/wizard/[sessionId]/page.tsx` - Stopped writing `finalStoryText`
- `src/app/kids/create/page.tsx` - Stopped writing `finalStoryText`
- `src/app/admin/characters/page.tsx` - Removed legacy "Ask traits" button
- `src/data/help-sample-data.json` - Removed `finalStoryText`
- `docs/SCHEMA.md` - Updated documentation

**Migration Notes**:
- Existing stored data continues to work (fallback pattern: `msg.textResolved || msg.text`)
- Future enhancement: Update all reader components to use `useResolvePlaceholders` hook

---

#### `7f60d7b` - Add pronunciation test button to EntityEditor

**Type**: Feature

**Summary**: Parents can now test how the AI will pronounce a child's or character's name by clicking a speaker button next to the pronunciation field.

**Changes**:
- Added speaker button (Volume2 icon) next to the pronunciation input field
- Button uses the child's preferred TTS voice if set
- Tests pronunciation text if entered, otherwise falls back to display name
- Shows loading spinner while generating, stop button while playing
- Works for both children and character entities in EntityEditor

**Files Modified**:
- `src/components/shared/EntityEditor.tsx` - Added pronunciation test functionality

---

#### `ac0c581` - Add example images to ImageStyle for AI reference

**Type**: Feature

**Summary**: Added the ability to upload example images to ImageStyles that are passed to the AI image generation model as visual references. This improves consistency of generated images by giving the AI concrete examples of the desired art style.

**Changes**:
- Added `exampleImages` array field to ImageStyle type with id, url, storagePath, uploadedAt
- Created POST `/api/imageStyles/uploadExampleImage` - upload via file or URL
- Created POST `/api/imageStyles/deleteExampleImage` - remove example images
- Updated admin image-styles page with example images management UI
- Updated story-image-flow to load and pass example images to Gemini
- Example images appear before character photos in the prompt
- Prompt instructs AI to match style, color palette, and aesthetic
- Gracefully handles styles without example images (empty array)

**Files Modified**:
- `src/lib/types.ts` - Added ImageStyleExampleImage type
- `src/app/api/imageStyles/uploadExampleImage/route.ts` - New
- `src/app/api/imageStyles/deleteExampleImage/route.ts` - New
- `src/app/admin/image-styles/page.tsx` - Added example images UI
- `src/ai/flows/story-image-flow.ts` - Load and use example images
- `src/app/api/storybookV2/images/route.ts` - Pass imageStyleId to flow
- `docs/SCHEMA.md` - Updated imageStyles schema
- `docs/API.md` - Documented new endpoints

---

### 2026-01-01

#### `3a2131e` - Add blankPages and spine fields to PrintProduct

**Type**: Feature

**Summary**: Added page composition settings to PrintProduct for controlling PDF generation. The `blankPages` field specifies fixed blank pages (e.g., endpapers) and `spine` controls whether the cover PDF includes a spine page.

**Changes**:
- Added `blankPages` (number) and `spine` (boolean) fields to PrintProduct type
- Updated print products admin page with Page Composition section
- Updated PDF generation to use new interior page adjustment logic:
  1. Inside pages must meet minimum page count
  2. Total pages (2 cover + blankPages + inside) must be multiple of 4
  3. Truncate if inside exceeds maximum
- Cover PDF now respects `spine` setting (front + spine + back or just front + back)
- Added `calculateInteriorPageAdjustment()` function to print-constraints.ts

**Files Modified**:
- `src/lib/types.ts` - Added blankPages and spine to PrintProduct
- `src/app/admin/print-products/page.tsx` - Added UI fields for page composition
- `src/lib/print-constraints.ts` - Added calculateInteriorPageAdjustment function
- `src/app/api/storyBook/printable/route.ts` - Updated PDF generation logic
- `docs/SCHEMA.md` - Documented new fields

---

#### `f028774` - Fix createdAt showing N/A on print orders admin page

**Type**: Bug Fix

**Summary**: The Created date was showing "N/A" on `/admin/print-orders` because the Firebase Admin SDK Timestamp wasn't being converted correctly when serializing for JSON response.

**Changes**:
- Reordered timestamp conversion checks to prioritize `toDate()` method
- Admin SDK Timestamps have seconds/nanoseconds as getter properties (not enumerable), so the `toDate()` method is the reliable way to extract the value

**Files Modified**:
- `src/app/api/admin/print-orders/route.ts` - Fixed convertTimestamp function

---

#### `6086ba7` - Switch email from SMTP to Microsoft Graph API

**Type**: Feature / Infrastructure

**Summary**: Replaced SMTP-based email sending with Microsoft Graph API. Security Defaults in Microsoft 365 blocks SMTP basic auth, so switched to modern OAuth via Azure AD App Registration.

**Changes**:
- Replaced nodemailer with @azure/identity and @microsoft/microsoft-graph-client
- Updated send-email.ts to use Graph API sendMail endpoint
- Updated test-email route to check for Azure credentials
- Updated apphosting.yaml with AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET secrets
- Added "Send Test Email" button to Admin Dashboard Diagnostics section

**Files Created**:
- `src/app/api/admin/test-email/route.ts`

**Files Modified**:
- `src/lib/email/send-email.ts` - Switched from nodemailer to Microsoft Graph
- `src/app/admin/page.tsx` - Added test email button
- `apphosting.yaml` - Replaced SMTP secrets with Azure secrets
- `docs/API.md` - Added test-email endpoint documentation

**Setup Required**:
- Azure AD App Registration with Mail.Send application permission
- Secrets: AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET

---

#### `37beb80` - Add print product page constraints to storybook pipeline

**Type**: Feature

**Summary**: Added page constraints (min/max pages, page multiple) to the storybook generation pipeline, flowing from PrintProduct through PrintLayout to AI pagination and PDF generation.

**Changes**:
- PrintLayout can now link to a PrintProduct via `printProductId` field
- PrintLayout can override product constraints via `pageConstraints` field (minPages, maxPages, pageMultiple)
- When a PrintLayout is linked to a PrintProduct, leafWidth/leafHeight auto-sync from the product's trim size
- AI pagination flow now receives min/max page guidance in the prompt
- PDF generation validates page count against constraints:
  - Truncates content if over maximum (with warning)
  - Pads with blank pages if under minimum
  - Ensures page count meets pageMultiple requirement (1=any, 2=even, 4=multiple of 4)
- Warnings from PDF generation are stored and displayed in admin UI

**Files Created**:
- `src/lib/print-constraints.ts` - Constraint resolution and validation utilities

**Files Modified**:
- `src/lib/types.ts` - Added PrintLayoutPageConstraints type, extended PrintLayout and PrintStoryBook
- `src/app/admin/print-layouts/page.tsx` - Added UI for printProductId and pageConstraints
- `src/ai/flows/story-pagination-flow.ts` - Added constraint resolution and prompt guidance
- `src/app/api/storyBook/printable/route.ts` - Added constraint validation and warning generation
- `src/app/admin/print-orders/[orderId]/page.tsx` - Added PDF generation warnings display
- `docs/SCHEMA.md` - Documented new fields

---

#### `1e7a5d9` - Add test email button to admin page

**Type**: Feature

**Summary**: Added a "Send Test Email" button to the Admin Dashboard Diagnostics section to verify SMTP configuration.

**Changes**:
- Created `/api/admin/test-email` endpoint for sending test emails
- Added "Test Email (SMTP)" button in Diagnostics & Logging card
- Button sends test email to the logged-in admin's email address
- Shows appropriate success/error toasts

**Files Created**:
- `src/app/api/admin/test-email/route.ts`

**Files Modified**:
- `src/app/admin/page.tsx` - Added test email button and handler
- `docs/API.md` - Added endpoint documentation

---

#### `acbbe47` - Fix print-layout page permissions error for new model storybooks

**Type**: Bug fix

**Summary**: Fixed permissions error when accessing print-layout page from storybook viewer for new model storybooks.

**Changes**:
- The print-layout page was looking for `storybookId` query param but storybook viewer passes `storyId`
- In new model, the `bookId` URL param is the storybookId, with `storyId` in query params
- The Story document query was using the wrong ID (bookId instead of storyId)
- Now correctly detects new model mode and uses the right IDs for queries
- PrintStoryBook document now stores the correct storyId

**Files Modified**:
- `src/app/storybook/[bookId]/print-layout/page.tsx`

---

#### `730e92f` - Add Mixam API interaction logging

**Type**: Feature

**Summary**: Track all Mixam API requests, responses, and webhook events for debugging and auditing.

**Changes**:
- Added `mixamInteractions` field to `PrintOrder` type to store interaction history
- Added `MixamInteraction` type for tracking API calls and webhooks
- Created `interaction-logger.ts` helper for logging interactions to Firestore
- Added logging wrapper methods to Mixam client (`submitOrderWithLogging`, `cancelOrderWithLogging`, `getOrderStatusWithLogging`)
- Updated submit, cancel, and refresh-status API routes to use logging methods
- Updated webhook handler to log incoming webhooks
- Added "Mixam API Log" panel to print order detail page with expandable request/response viewing

**New Files**:
- `src/lib/mixam/interaction-logger.ts` - Interaction logging utilities

**Modified Files**:
- `src/lib/types.ts` - Added `MixamInteraction` type and field
- `src/lib/mixam/client.ts` - Added logging wrapper methods and types
- `src/app/api/admin/print-orders/[orderId]/submit/route.ts` - Added interaction logging
- `src/app/api/admin/print-orders/[orderId]/cancel/route.ts` - Added interaction logging
- `src/app/api/admin/print-orders/[orderId]/refresh-status/route.ts` - Added interaction logging
- `src/app/api/webhooks/mixam/route.ts` - Added webhook logging
- `src/app/admin/print-orders/[orderId]/page.tsx` - Added API log panel
- `docs/SCHEMA.md` - Documented new field and type

---

#### `fe066cf` - Switch email from Gmail to Microsoft 365 SMTP

**Type**: Configuration

**Summary**: Email notifications now use Microsoft 365/Outlook SMTP instead of Gmail.

**Changes**:
- Updated email transporter to use Microsoft 365 SMTP (smtp.office365.com:587)
- Changed environment variables from GMAIL_USER/GMAIL_APP_PASSWORD to SMTP_USER/SMTP_PASSWORD
- Created new secrets in Google Cloud Secret Manager
- Granted App Hosting access to new secrets

**Modified Files**:
- `src/lib/email/send-email.ts` - Microsoft 365 SMTP configuration
- `apphosting.yaml` - Updated secret references

**Setup Required**:
- Set SMTP_PASSWORD secret to Microsoft app password or account password

---

#### `001cfe5` - Use unified font size across all pages in print PDFs

**Type**: Enhancement

**Summary**: All pages in a printed book now use the same font size for consistent typography.

**Changes**:
- Implemented two-pass approach: first calculates minimum font size needed across ALL pages, then renders all pages at that size
- Added `calculateMinimumFontSizeForPages()` function to determine the smallest font needed
- Updated `renderCombinedPdf()`, `renderCoverPdf()`, and `renderInteriorPdf()` to accept unified font size
- Font size is calculated once and shared across all PDF outputs (combined, cover, interior)

**Modified Files**:
- `src/app/api/storyBook/printable/route.ts` - Two-pass font size calculation

---

#### `7462688` - Add auto-fit text sizing for print text boxes

**Type**: Enhancement

**Summary**: Text in text boxes now automatically reduces font size to fit all content, preventing text loss.

**Changes**:
- Added `calculateFittingFontSize()` function that iteratively reduces font size from the layout maximum (typically 24pt) down to a minimum of 10pt until all text fits within the text box
- Removed the y-position check that was silently dropping lines that fell below the text box boundary
- Empty lines are preserved for visual spacing between paragraphs

**Modified Files**:
- `src/app/api/storyBook/printable/route.ts` - Added auto-fit logic to `renderPageContent()`

---

#### `19041ce` - Fix text truncation in cover text rendering

**Type**: Bug Fix

**Summary**: Fixed truncation of cover text (e.g., `"John's Kicktastic` instead of full title with author).

**Root Cause**: The `wrapText` function split text by spaces only, embedding newline characters inside "words". When `font.widthOfTextAtSize` measured these words containing `\n`, it threw errors that were silently caught and skipped, truncating the output.

**Fix**: Split on newlines first to preserve explicit line breaks, then wrap each paragraph independently.

**Modified Files**:
- `src/app/api/storyBook/printable/route.ts` - Updated `wrapText()` function

---

#### `8833056` - Fix print pagination issues

**Type**: Bug Fix

**Summary**: Fixed three issues with print PDF generation for storybooks.

**Fixes**:

1. **Cover page order**: Changed PDF page order from back-spine-front to front-spine-back
2. **Cover text format**: Changed from `"Title"\nwritten by\nChild` to `Title\nby\nChild` (removed unnecessary quotes around title, simplified "written by" to just "by")
3. **Blank page padding**: Removed the 24-page minimum interior page requirement. Now only adds blank pages as needed to reach a multiple of 4.

**Modified Files**:
- `src/app/api/storyBook/printable/route.ts` - Cover order and padding logic
- `src/ai/flows/story-page-flow.ts` - Cover text format

---

### 2025-12-31

#### `4286dd7` - Print Order Management: Cancel, Notifications, Email

**Type**: Feature

**Summary**: Added three new features for print order management: cancel order functionality with Mixam, admin notification recipients configuration, and email notifications via Nodemailer/Gmail.

**Features**:

1. **Cancel Order with Mixam**
   - Admin can cancel orders from the print order detail page
   - Cancellation reason is required and stored
   - Calls Mixam API to cancel order (PUT /api/public/orders/{orderId}/status with "CANCELED")
   - Only available for orders not yet in production
   - Sends email notification to marked admins

2. **Admin Notification Recipients**
   - Users can be marked as "notified users" in admin user management
   - Toggle button with bell icon on each user row
   - Notified users receive email alerts for print order events

3. **Email Notifications**
   - Uses Nodemailer with Gmail SMTP
   - Sends emails on: order submission, approval, rejection, cancellation, and Mixam status changes
   - Graceful handling when credentials not configured
   - Professional HTML email templates with links to admin

**New Fields**:
- `UserProfile.notifiedUser` - Boolean flag for notification recipients
- `PrintOrder.cancelledAt` - Timestamp of cancellation
- `PrintOrder.cancellationReason` - Reason for cancellation
- `PrintOrder.cancelledBy` - Admin user ID who cancelled

**New Files**:
- `src/lib/email/send-email.ts` - Core email utility
- `src/lib/email/templates.ts` - HTML email templates
- `src/lib/email/get-notified-users.ts` - Query notified users
- `src/lib/email/notify-admins.ts` - Notification dispatcher functions
- `src/app/api/admin/print-orders/[orderId]/cancel/route.ts` - Cancel API endpoint

**Modified Files**:
- `src/lib/types.ts` - Added notifiedUser and cancellation fields
- `src/lib/mixam/client.ts` - Added cancelOrder method
- `src/app/admin/print-orders/[orderId]/page.tsx` - Added cancel button and dialog
- `src/app/admin/users/page.tsx` - Added notify toggle
- `src/app/api/webhooks/mixam/route.ts` - Added email notification
- `src/app/api/admin/print-orders/[orderId]/approve/route.ts` - Added email notification
- `src/app/api/admin/print-orders/[orderId]/reject/route.ts` - Added email notification
- `src/app/api/printOrders/mixam/route.ts` - Added email notification
- `apphosting.yaml` - Added GMAIL_USER and GMAIL_APP_PASSWORD secrets
- `docs/SCHEMA.md` - Documented new fields
- `docs/API.md` - Documented cancel endpoint

**Setup Required**:
1. Create secrets in Google Cloud Secret Manager:
   - `GMAIL_USER` - Gmail address for sending
   - `GMAIL_APP_PASSWORD` - Gmail app password (not regular password)
2. Grant access: `firebase apphosting:secrets:grantaccess`

---

#### `84436db` - Update Mixam webhook to match official API format

**Type**: Bug Fix / Enhancement

**Summary**: Rewrote Mixam webhook handler to match the actual Mixam Webhooks API format (per official documentation) and added comprehensive display of webhook data in admin UI.

**Background**: The original webhook handler was based on assumed payload format. User provided official Mixam API documentation showing the actual payload structure.

**Changes**:

Webhook Handler (`/api/webhooks/mixam`):
- Rewrote payload parsing to match official Mixam API format
- Now correctly extracts `externalOrderId` from `metadata` object
- Extracts artwork errors from `items[].errors[]` array
- Extracts shipment info from `shipments[]` array including tracking URL, courier, consignment number, parcel numbers, and shipment date
- Stores `lastWebhookPayload` and `lastWebhookAt` for debugging
- Maps Mixam statuses (PENDING, INPRODUCTION, DISPATCHED, ONHOLD, etc.) to internal statuses
- Updates `statusHistory` array with each webhook received

Admin Print Order Page:
- Added "Artwork Status" section showing artwork complete and error flags
- Added "Artwork Errors" section with detailed page-by-page error display
- Added shipment date and parcel numbers to shipping info section
- Added collapsible "Last Webhook Payload" section for debugging

**New Fields on PrintOrder**:
- `mixamArtworkComplete` - Whether artwork processing is complete
- `mixamHasErrors` - Whether there are artwork errors
- `mixamStatusReason` - Reason for current status
- `mixamArtworkErrors` - Array of `{itemId, filename, page, message}`
- `mixamShipmentDate` - Shipment date string
- `mixamParcelNumbers` - Array of parcel numbers
- `mixamShipments` - Full shipments array
- `lastWebhookPayload` - Full webhook payload for debugging
- `lastWebhookAt` - Timestamp of last webhook

**Modified files**:
- `src/app/api/webhooks/mixam/route.ts`
- `src/app/admin/print-orders/[orderId]/page.tsx`
- `docs/API.md`
- `docs/CHANGES.md`

---

#### `0c15ff5` - Fix Mixam page count mismatch and add error visibility

**Type**: Bug Fix

**Summary**: Fixed critical issue where interior PDF page count didn't match the Mixam order specification, causing order rejections. Also improved error visibility in admin UI.

**Problems Fixed**:
1. Interior PDF was generated with X pages, but Mixam order specified a different count (rounded to multiple of 4). PDFs must actually contain the number of pages specified in the order.
2. Mixam submission errors weren't prominently displayed in the admin UI.
3. Page count information wasn't visible in the order details.

**Changes**:
- Interior PDF generation now automatically adds blank padding pages to meet:
  - Minimum page count from print product configuration (e.g., 24 for hardcover)
  - Multiple of 4 requirement (pageCountIncrement from print product)
- Added `paddingPageCount` and `contentPageCount` fields to PrintableAssetMetadata
- Admin print order page now shows:
  - Prominent error display when submission fails
  - Link to Mixam order dashboard when order is submitted
  - Page count breakdown showing interior pages and padding

**Modified files**:
- `src/app/api/printStoryBooks/[printStoryBookId]/generate-pdfs/route.ts`
- `src/app/admin/print-orders/[orderId]/page.tsx`
- `src/lib/types.ts`
- `docs/SCHEMA.md`
- `docs/API.md`

---

#### `c90a3e7` - Add pagination prompt field to admin dashboard output types

**Type**: Enhancement

**Summary**: Added the missing paginationPrompt field to the Output Types editor on /admin dashboard.

**Changes**:
- Added paginationPrompt to StoryOutputForm type
- Added Textarea field in the edit dialog with helpful placeholder text
- Save handler now includes paginationPrompt in Firestore payload

**Modified files**:
- `src/app/admin/page.tsx`

---

#### `bb407a9` - Prepend output type pagination prompt to global prompt

**Type**: Bug Fix

**Summary**: The output type's `paginationPrompt` was completely replacing the global pagination prompt instead of being combined with it.

**Problem**: When a storyOutputType had a paginationPrompt (e.g., "preserve rhyming structure"), it would replace the entire base pagination instructions, losing important guidance about page structure, actor tracking, and image descriptions.

**Fix**: Now the output type's pagination prompt is **prepended** as type-specific guidance, while the global pagination prompt is always included:
1. Output type's paginationPrompt (if set) - prepended as "OUTPUT TYPE SPECIFIC INSTRUCTIONS"
2. Global pagination prompt (from system config or default) - always included as "GENERAL PAGINATION INSTRUCTIONS"

**Modified files**:
- `src/ai/flows/story-pagination-flow.ts`

---

#### `46d4080` - Fix help wizard click actions for demo data

**Type**: Bug Fix

**Summary**: The help wizard click actions were not working because the help-* demo documents (help-child, help-character) were not appearing in the parent pages.

**Root Cause**: The children and characters pages query by `ownerParentUid`, which excludes the public demo data that has no owner.

**Changes**:
- Added help-child fetch to /parent/children page
- Added help-character fetch to /parent/characters page
- Added debug logging to help-wizard click action handling

**Modified files**:
- `src/app/parent/children/page.tsx`
- `src/app/parent/characters/page.tsx`
- `src/components/help-wizard.tsx`

---

#### `b20ffc4` - Add configurable pagination prompt to admin

**Type**: Feature

**Summary**: Exposed the default pagination prompt in the System Configuration AI Prompts section, allowing admins to customize how stories are divided into picture book pages.

**Changes**:
- Added `PaginationPromptConfig` type and `DEFAULT_PAGINATION_PROMPT` constant to `types.ts`
- Created `pagination-prompt-config.server.ts` with caching for server-side config access
- Created `/api/admin/system-config/pagination-prompt` API route (GET/PUT)
- Created `/admin/pagination-prompt` page with:
  - Enable/disable toggle for custom prompt
  - Prompt editor with "Reset to Default" button
  - Info about auto-appended context and per-output-type overrides
- Added "Pagination Prompt" link to admin dashboard AI Prompts section
- Updated `story-pagination-flow.ts` to use configurable prompt with priority:
  1. Per-output-type `paginationPrompt` field
  2. System config `paginationPrompt` (if enabled)
  3. Hardcoded default

**Created files**:
- `src/lib/pagination-prompt-config.server.ts`
- `src/app/api/admin/system-config/pagination-prompt/route.ts`
- `src/app/admin/pagination-prompt/page.tsx`

**Modified files**:
- `src/lib/types.ts` - Added PaginationPromptConfig type
- `src/ai/flows/story-pagination-flow.ts` - Use configurable prompt
- `src/app/admin/page.tsx` - Added link to pagination prompt page
- `docs/SCHEMA.md` - Added systemConfig/paginationPrompt documentation
- `docs/API.md` - Added pagination-prompt API documentation

---

#### `e60390e` - Improve Output Types editor in admin dashboard

**Type**: Enhancement

**Summary**: Enhanced the Output Types inline editor in the admin dashboard to match the functionality of the dedicated `/admin/storyOutputs` page.

**Changes**:
- Added image upload capability with Upload button and hidden file input
- Replaced plain text "Default Print Layout ID" input with a Select dropdown
  that loads print layouts from Firestore
- Fixed save issue where changes to `defaultPrintLayoutId` weren't persisting
  (the field was only included in the payload when truthy, but merge updates
  require explicit values to overwrite existing data)
- Print layouts are now lazy-loaded when the edit dialog opens

**Modified files**:
- `src/app/admin/page.tsx` - Updated StoryOutputsPanel component

---

#### `0ce6ee6` - Add comprehensive database cleanup admin page

**Type**: Feature

**Summary**: Added a new admin page for identifying and cleaning up orphaned, incomplete, test, and deprecated data from the database.

**Changes**:
- Created `/api/admin/cleanup` API route with GET (scan), POST (delete selected), and DELETE (delete category) methods
- Created `/admin/cleanup` page with scan/delete UI for each category
- Scans for:
  - Orphaned children (not belonging to `parent@rcnx.io`)
  - Orphaned characters
  - Incomplete sessions (in_progress for >24 hours)
  - Orphaned stories
  - Non-production users (excluding admins)
  - Orphaned print documents
  - Old AI logs (>30 days)
  - Deprecated collections (legacy storyBooks, outputs)
- Preserves help-* IDs and admin users
- Handles subcollection deletion (messages, events, storybooks, pages, etc.)

**New files**:
- `src/app/api/admin/cleanup/route.ts`
- `src/app/admin/cleanup/page.tsx`

**Modified files**:
- `docs/API.md` - Added cleanup endpoint documentation

---

#### `4878e0d` - Add concurrency limit for ElevenLabs TTS requests

**Type**: Bug Fix

**Summary**: Fixed "too_many_concurrent_requests" error from ElevenLabs by limiting concurrent TTS requests to 3 (their limit is 5, we leave headroom for on-demand requests).

**Changes**:
- Replaced `Promise.all` with a concurrency-limited pool in `story-page-audio-flow.ts`
- Added `MAX_CONCURRENT_TTS = 3` constant
- Pages now process 3 at a time instead of all at once

**Files Modified**:
- `src/ai/flows/story-page-audio-flow.ts`

---

#### `f928846` - Fix 404 error for missing logo.svg

**Type**: Bug Fix

**Summary**: Replaced references to non-existent `/logo.svg` with existing `/icons/magical-book.svg`.

**Files Modified**:
- `src/app/story/play/[sessionId]/page.tsx`

---

#### `f7e7130` - Add fallback to draft story text when AI compilation fails

**Type**: Bug Fix / Resilience

**Summary**: When the Gemini model returns empty text or fails during story compilation, the system now falls back to using the unpolished draft story text instead of throwing an error.

**Changes**:
- Added fallback when model returns empty text on retry
- Added fallback when JSON parse fails on retry
- Added fallback for any retry errors
- Debug flags (`fallbackToDraft`) for monitoring which stories used the fallback

**Files Modified**:
- `src/ai/flows/story-text-compile-flow.ts`

---

#### `a7aafaa` - Restore pagination test admin page

**Type**: Feature Restoration

**Summary**: Restored the `/admin/paginationTest` page for testing AI-driven story pagination flows.

**Changes**:
- Created `/admin/paginationTest` page with story and output type selectors
- Created `/api/storyPagination` API route to expose `storyPaginationFlow` for testing
- Displays paginated pages with entity IDs and image descriptions
- Includes diagnostics panel for debugging

**New files**:
- `src/app/admin/paginationTest/page.tsx`
- `src/app/api/storyPagination/route.ts`

**Modified files**:
- `docs/API.md` - Added `/api/storyPagination` documentation

---

#### `f0f9718` - Simplify storybook viewer for parents

**Type**: UI Improvement

**Summary**: Removed technical clutter from the parent-facing storybook viewer.

**Changes**:
- Removed Book ID from header (not useful for parents)
- Removed image prompt display on each page
- "View Story Text" now links to the resolved story reader (`/child/{childId}/story/{storyId}/read`) instead of the legacy compiled page which was showing unresolved placeholders

**Modified files**:
- `src/app/storybook/[bookId]/page.tsx`

---

#### `d195644` - Fix "Images Still Generating" false positive on read page

**Type**: Bug Fix

**Summary**: The storybook read page incorrectly showed "Images Still Generating" even when all illustration pages were ready.

**Changes**:
- The viewer page excluded `title_page` from image readiness checks, but the read page did not
- Title pages don't have images, so including them caused the check to fail
- Aligned the read page logic with the viewer page by filtering out `title_page`, `blank`, and pages without `imagePrompt`

**Modified files**:
- `src/app/storybook/[bookId]/read/page.tsx`

---

#### `30ced48` - Add image upload to Story Output Types

**Type**: Feature

**Summary**: Admins can now upload images for story output types in addition to AI generation.

**Changes**:
- Created `/api/storyOutputTypes/uploadImage` route for uploading images
- Added Upload button alongside Generate button on story output type cards
- Images are stored in Firebase Storage at `storyOutputTypes/{typeId}/...`

**New files**:
- `src/app/api/storyOutputTypes/uploadImage/route.ts`

**Modified files**:
- `src/app/admin/storyOutputs/page.tsx`
- `docs/API.md`

---

#### `5ab5e8e` - Auto-start default help wizard for new users

**Type**: Feature

**Summary**: New users now automatically see a startup wizard when they first log in, introducing them to the app and showing them how to access Help Tours in the future.

**Changes**:
- Added `isDefaultStartup` field to `HelpWizard` type - one wizard can be marked as the default
- Added `hasCompletedStartupWizard` field to `UserProfile` to track if user has seen it
- Created `StartupWizardTrigger` component that auto-starts the wizard for new users
- Added checkbox in HelpWizardForm to set a wizard as the default startup
- Updated parent-complete-guide wizard:
  - Marked as default startup wizard
  - Added page highlighting user menu with click action
  - Added page explaining Help Tours submenu
- Added `data-wiz-target="user-menu-help-tours"` to header for Help Tours submenu

**New files**:
- `src/components/startup-wizard-trigger.tsx`

**Modified files**:
- `src/lib/types.ts` (added isDefaultStartup, hasCompletedStartupWizard)
- `src/components/admin/HelpWizardForm.tsx`
- `src/components/header.tsx`
- `src/app/providers.tsx`
- `src/data/help-wizards.json`

---

#### `7f781db` - Fix help wizard pages to use click actions for overlay dialogs

**Type**: Bug Fix

**Summary**: Help wizard pages were incorrectly navigating to routes like `/child/help-child` to show profile editing, when the actual edit UI opens as an overlay dialog via a button click on `/parent/children`.

**Changes**:
- Updated parent-complete-guide wizard to use `action: "click"` with wizard targets for child and character editing
- Added two-page pattern: first page highlights the Edit button with click action, second page describes the opened dialog
- Added wizard targets to characters page (`character-card-*`, `character-edit-*`, `characters-add-button`)
- This pattern allows wizards to demonstrate overlay-based UI correctly

**Modified files**:
- `src/data/help-wizards.json`
- `src/app/parent/characters/page.tsx`

---

### 2025-12-30

#### `fab7510` - Fix help-child profile access for wizard demos

**Type**: Bug Fix

**Summary**: Help wizard demo profiles (`help-*` IDs) were blocked by client-side ownership verification.

**Changes**:
- Added exception in `useAppContext` to allow `help-*` prefixed child profiles
- These demo profiles have public Firestore access via security rules
- Now users can navigate to `/child/help-child` during help wizard tours

**Modified files**:
- `src/hooks/use-app-context.tsx`

---

#### `5ab5e8e` - Add writer and admin help wizard guides

**Type**: Feature

**Summary**: Created comprehensive help wizards for Writers and Administrators.

**Changes**:
- **Writer's Guide to Story Design** (21 pages): Covers content creation tools
  - Story Editor overview (types, phases, prompts, outputs)
  - Creating and configuring story types
  - Writing effective AI prompts
  - Output type configuration
  - Image styles and print layouts
  - Help wizard creation
  - Testing tools (story beat, arc, compile tests)
  - Run traces and regression tests

- **Administrator's Complete Guide** (22 pages): Covers admin-only features
  - System Maintenance (users, print orders)
  - User management and role permissions
  - Print order workflow
  - System Configuration (database, global prompts, kids flows)
  - Diagnostics and logging controls
  - AI flow logs and API documentation
  - Mixam catalogue and background tasks
  - Deleted items recovery
  - Security best practices

**Modified files**:
- `src/data/help-wizards.json`

---

#### `b43ff29` - Add comprehensive help wizard guides

**Type**: Feature

**Summary**: Created two end-to-end help wizards for parents.

**Changes**:
- **Complete Parent Guide** (22 pages): Walks through all parent features
  - Setting up child profiles
  - Managing characters
  - Viewing and managing storybooks
  - Print ordering
  - Parent settings and PIN setup
  - Understanding the child dashboard

- **Your Story Adventure** (21 pages): Shows the child's story creation journey
  - Child dashboard navigation
  - Story type and mode selection
  - Character selection
  - Story generation process
  - Reading stories with read-aloud
  - Creating illustrated storybooks
  - Art style selection
  - Book reading experience
  - Print book ordering

Both wizards use the `help-*` sample data for demonstrations and include wizard target highlighting where available.

**Modified files**:
- `src/data/help-wizards.json`

---

#### `c073713` - Persist HelpWizard state to survive page navigations

**Type**: Bug Fix

**Summary**: Fixed wizard being cancelled when clicking a link that navigates to a new page.

**Changes**:
- Wizard state (id and step) is now persisted to sessionStorage
- State is hydrated from sessionStorage on component mount
- Clicking links that cause full page navigations no longer loses wizard progress

**Root cause**: When clicking a link element, the browser navigates to a new page, causing the React app to remount. Since wizard state was only in React state, it was lost. Now the state survives page navigations via sessionStorage.

**Modified files**:
- `src/hooks/use-app-context.tsx`

---

#### `af8eb3e` - Fix HelpWizard positioning and Previous button

**Type**: Bug Fix

**Summary**: Fixed HelpWizard dialog going off-screen and Previous button closing wizard instead of going back.

**Changes**:
- Dialog now measures its actual height after render and repositions accordingly
- Position is clamped to stay within viewport bounds (respects header height and margins)
- Added window resize handler to reposition dialog when viewport size changes
- "Bottom" positions now correctly place the dialog's bottom edge at the viewport bottom
- Added `goBackWizard()` function to AppContext to decrement wizard step
- Previous button now goes back a step instead of closing the wizard

**Modified files**:
- `src/components/help-wizard.tsx`
- `src/hooks/use-app-context.tsx`

---

#### `869bdaf` - Improve HelpWizard page editor UX

**Type**: Enhancement

**Summary**: Added insert page functionality and fixed data refresh after saving pages.

**Changes**:
- Added "Insert page after" button (+) to each page row for adding pages between existing steps
- Fixed page list not refreshing after saving edits (now uses `replace()` to update form state)
- Added step numbers to page list for easier identification
- Added tooltips to all page action buttons

**Modified files**:
- `src/components/admin/HelpWizardForm.tsx`

---

#### `7bc61cd` - Fix Firestore undefined field error in HelpWizard save

**Type**: Bug Fix

**Summary**: Fixed "Unsupported field value: undefined" error when saving HelpWizard pages with optional fields.

**Changes**:
- Created `removeUndefinedFields()` utility that recursively strips undefined values before Firestore save
- Created `parseFirestoreError()` utility for user-friendly error messages
- Updated HelpWizardForm to clean data before saving to Firestore
- Improved error toast messages to be more descriptive

**Root cause**: Firestore doesn't accept `undefined` values. When optional fields like `action`, `wizardTargetId`, or `highlightSelector` were not set, they had value `undefined` which caused the save to fail.

**New files**:
- None (utilities added to existing `src/lib/utils.ts`)

**Modified files**:
- `src/lib/utils.ts` - Added `removeUndefinedFields()` and `parseFirestoreError()`
- `src/components/admin/HelpWizardForm.tsx` - Use utilities when saving

---

#### `a49403d` - Improve HelpWizard click action visibility

**Type**: Enhancement

**Summary**: Improved the visibility and UX of the click action feature in HelpWizards.

**Changes**:
- Added visual badge indicator in wizard page list showing which pages have "Click" action
- Added 500ms delay after click action executes so users can see what opened
- Improved recorded step titles and descriptions:
  - Title now shows element being clicked (e.g., "Click 'user menu'")
  - Descriptions include markdown formatting and editing hints

**Modified files**:
- `src/components/admin/HelpWizardForm.tsx` - Added Click badge to page list
- `src/components/help-wizard.tsx` - Added delay after click action
- `src/hooks/use-path-recording.tsx` - Improved step titles/descriptions

---

#### `1a313d8` - Add help sample data seeding and route ID replacement

**Type**: Feature

**Summary**: Added ability to seed sample "help-*" documents for HelpWizard demonstrations, and path recording now automatically replaces dynamic IDs with help-* equivalents.

**Changes**:
- Created `help-sample-data.json` with demo documents for all major collections
- Created `/api/admin/help-sample-data` endpoint to seed/check the data
- Added "Seed Help Data" button to Help Wizards admin page
- Path recording now replaces dynamic route IDs with help-* IDs (e.g., `/child/abc123` → `/child/help-child`)

**Sample data IDs**:
- `help-child` (children)
- `help-character` (characters)
- `help-session` (storySessions)
- `help-story` (stories)
- `help-storybook` (storyBooks)
- `help-print-storybook` (printStoryBooks)
- `help-print-order` (printOrders)

**New files**:
- `src/data/help-sample-data.json`
- `src/app/api/admin/help-sample-data/route.ts`

**Modified files**:
- `src/app/admin/helpWizards/page.tsx`
- `src/hooks/use-path-recording.tsx`
- `docs/API.md`

---

#### `2dac294` - Add action field to HelpWizard for click automation

**Type**: Feature

**Summary**: HelpWizard pages can now have an `action: 'click'` property that clicks the highlighted element when the user advances. Path recording generates two steps per click: one to highlight and click, one to show the result.

**Changes**:
- Added `HelpWizardAction` type ('click') to types.ts
- Path recording now generates two pages per recorded click
- Added "Action on Advance" selector to HelpWizardPageForm
- Help wizard executes click action on advance when configured
- Added HelpWizardPage and HelpWizardPosition types to SCHEMA.md

**Modified files**:
- `src/lib/types.ts`
- `src/hooks/use-path-recording.tsx`
- `src/components/admin/HelpWizardPageForm.tsx`
- `src/components/admin/HelpWizardForm.tsx`
- `src/components/help-wizard.tsx`
- `docs/SCHEMA.md`

---

#### `36ef09f` - Add timeout and retry config to ElevenLabs TTS calls

**Type**: Bugfix

**Summary**: Added `timeoutInSeconds` and `maxRetries` options to ElevenLabs TTS calls to prevent "fetch failed" errors on Cloud Run. The default timeout was causing intermittent failures.

**Changes**:
- Added `timeoutInSeconds: 120` and `maxRetries: 2` for story audio flows
- Added `timeoutInSeconds: 60` and `maxRetries: 2` for on-demand TTS API
- Added `timeoutInSeconds: 30` and `maxRetries: 2` for voice previews

**Modified files**:
- `src/ai/flows/story-page-audio-flow.ts`
- `src/ai/flows/story-audio-flow.ts`
- `src/app/api/tts/route.ts`
- `src/app/api/voices/preview/route.ts`

---

#### `42f05e0` - Fix ElevenLabs unsupported_language error

**Type**: Bugfix

**Summary**: Removed the `languageCode: 'en-GB'` parameter from ElevenLabs TTS calls. The `eleven_multilingual_v2` model auto-detects language from text and doesn't support the `languageCode` parameter, which was causing 400 errors.

**Changes**:
- Removed `languageCode` parameter from all ElevenLabs TTS calls
- Updated comments to clarify that eleven_multilingual_v2 auto-detects language
- Fixed error: "Model 'eleven_multilingual_v2' does not support the language_code en-GB"

**Modified files**:
- `src/app/api/voices/preview/route.ts`
- `src/app/api/tts/route.ts`
- `src/ai/flows/story-audio-flow.ts`
- `src/ai/flows/story-page-audio-flow.ts`
- `src/lib/tts-config.ts`

---

#### `89ba65a` - Exclude parent PIN dialogs from path recording

**Type**: Bugfix

**Summary**: When recording a HelpWizard flow with "Save My Path", clicks on parent PIN challenge dialogs are now excluded from the recording.

**Changes**:
- Added `data-path-recording-ui` attribute to all three DialogContent variants in PinForm
- Prevents PIN verification steps from being captured in wizard recordings

**Modified files**:
- `src/components/parent/pin-form.tsx`

---

#### `385e844` - Add role field to HelpWizards

**Type**: Feature

**Summary**: Added a `role` field to HelpWizards to control visibility based on user role. Parents see only parent wizards, writers see parent and writer wizards, admins see all.

**Changes**:
- Added `HelpWizardRole` type: 'parent' | 'writer' | 'admin'
- Added `role` field to `HelpWizard` type
- Added "Audience" selector to HelpWizard editor form
- Header filters Help Tours submenu by user role
- Admin wizard list shows role badge for each wizard

**Files Modified**:
- `src/lib/types.ts` - Added HelpWizardRole type and role field
- `src/components/admin/HelpWizardForm.tsx` - Added role selector
- `src/components/header.tsx` - Filter wizards by role
- `src/hooks/use-path-recording.tsx` - Include role in downloaded wizard
- `src/app/admin/helpWizards/page.tsx` - Show role badge in list
- `docs/SCHEMA.md` - Document new field

---

#### `e3992db` - Kids PWA parity with StoryBookOutput model

**Type**: Feature / Refactor

**Summary**: Brought `/kids/*` PWA routes to feature parity with `/child/*` routes by adopting the new `StoryBookOutput` model. New books are now stored in the `stories/{storyId}/storybooks/{storybookId}` subcollection and use v2 API endpoints.

**Changes**:

**Book Creation Flow**:
- Kids style selection now creates `StoryBookOutput` documents instead of updating Story directly
- Uses `calculateImageDimensions()` from print-layout-utils for proper dimensions
- Gets `printLayoutId` from selected output type's `defaultPrintLayoutId`
- Redirects to generating page with `storybookId` query param

**Generating Page**:
- Supports both legacy and new model based on `storybookId` query param
- Uses `/api/storybookV2/pages` and `/api/storybookV2/images` for new model
- Added rate-limited state UI with "Wizard Nap Time" messaging
- Added error state handling with friendly messaging
- Auto-redirects to /kids/books on completion

**New Books List Page**:
- Created `/kids/books` page mirroring child flow
- Shows books from both legacy and new model
- Displays cover thumbnails, output type, image style badges
- Shows generation status: "Making Art", "Art Coming", "Wizard Napping"

**Reader Updates**:
- Updated to support both legacy and new page paths
- Uses `storyId` query param to distinguish new model
- Legacy path: `stories/{bookId}/pages`
- New path: `stories/{storyId}/storybooks/{storybookId}/pages`

**Navigation Updates**:
- Kids home "Read a Book" → "My Books" linking to `/kids/books`
- Kids stories removed filter tabs, simplified to show all stories
- Story cards now show "Create Book" button for stories without books
- Story cards show "Read Book", "View Progress", "Check Status" based on state

**Files Created**:
- `src/app/kids/books/page.tsx` - New books list page

**Files Modified**:
- `src/app/kids/create/[sessionId]/style/page.tsx` - Create StoryBookOutput
- `src/app/kids/create/[sessionId]/generating/page.tsx` - Dual model support, v2 APIs
- `src/app/kids/read/[bookId]/page.tsx` - Dual model page paths
- `src/app/kids/page.tsx` - Updated navigation
- `src/app/kids/stories/page.tsx` - Simplified, added action buttons

---

#### `458a137` - Add HelpWizard export/import and path recording

**Type**: Feature

**Summary**: Added two features to simplify HelpWizard creation: JSON export/import for offline editing, and "Save My Path" recording to capture user clicks and generate wizard pages automatically.

**Changes**:

**Export/Import**:
- Added Export button per wizard (downloads JSON file)
- Added Import button at page header (creates/updates wizard from JSON)
- JSON format preserves wizard ID for re-import

**Path Recording ("Save My Path")**:
- Added "Save My Path" toggle in user menu (visible when Wizard Targets enabled)
- Records ALL clicks with page route and element selector
- Auto-generates CSS selectors for elements without `data-wiz-target`
- Downloads complete HelpWizard JSON file ready for import
- Visual indicator: banner turns red and pulses during recording

**Files Created**:
- `src/lib/css-selector.ts` - CSS selector generation utility
- `src/hooks/use-path-recording.tsx` - Path recording context and logic

**Files Modified**:
- `src/app/admin/helpWizards/page.tsx` - Export/Import buttons
- `src/app/providers.tsx` - PathRecordingProvider added
- `src/components/header.tsx` - Save My Path menu item and title dialog
- `src/components/wizard-target-overlay.tsx` - Recording mode visual indicator

---

#### `89f9b8d` - Add middleware to fix double-slash URL SecurityError

**Type**: Bug Fix

**Summary**: Added Next.js middleware to redirect URLs containing double slashes to normalized versions, preventing SecurityErrors when the App Router tries to use history.replaceState with malformed URLs.

**Changes**:
- Created `src/middleware.ts` to intercept requests with double slashes
- Redirects `//api-documentation` to `/api-documentation` (and similar)
- Prevents browser SecurityError: "Blocked attempt to use history.replaceState()"

**Files Created**:
- `src/middleware.ts`

---

#### `4995cee` - Fix race condition in useTTS causing null signal error

**Type**: Bug Fix

**Summary**: Fixed a race condition in the `useTTS` hook that caused "Cannot read properties of null (reading 'signal')" errors when TTS was called rapidly or cleanup effects ran during async operations.

**Changes**:
- Store AbortController in local variable before async operations
- Use local variable for fetch signal instead of accessing ref directly
- Prevents null reference error when stop() is called during getIdToken() await

**Files Modified**:
- `src/hooks/use-tts.ts`

---

#### `5ab5e8e` - Add background music generation for story creation

**Type**: Feature

**Summary**: Added AI-generated background music to the story creation flow. Music is stored per-story-type, plays when the child's avatar animation is shown during AI processing, and automatically ducks (lowers volume) when TTS (Read to Me) is speaking.

**Changes**:
- Added `backgroundMusic` field to `StoryType` schema for storing music config
- Created `/api/music/generate` endpoint using ElevenLabs Music API
- Added Music tab to Story Types admin page with prompt editor, generate button, and preview player
- Created `useBackgroundMusic` hook with Web Audio API for volume ducking
- Integrated background music in story play page - plays during processing state when avatar is shown
- Music automatically fades in/out and ducks to 10% volume when TTS speaks

**Files Created**:
- `src/app/api/music/generate/route.ts`
- `src/hooks/use-background-music.ts`

**Files Modified**:
- `src/lib/types.ts` - Added backgroundMusic to StoryType
- `src/app/admin/storyTypes/page.tsx` - Added Music tab and BackgroundMusicEditor component
- `src/app/story/play/[sessionId]/page.tsx` - Integrated background music playback

**Documentation Updated**:
- `docs/SCHEMA.md` - Added backgroundMusic fields
- `docs/API.md` - Added Music Routes section

---

#### `5ab5e8e` - Unify TTS preference to use autoReadAloud

**Type**: Enhancement

**Summary**: Unified the TTS preference field for story play page to use `autoReadAloud` instead of `speechModeEnabled`. Both the story play page (interactive story creation) and story read page (reading completed stories) now use the same `autoReadAloud` preference. The `speechModeEnabled` field is now deprecated.

**Changes**:
- Updated `useStoryTTS` hook to check `autoReadAloud` instead of `speechModeEnabled`
- Updated `SpeechModeToggle` component to toggle `autoReadAloud` instead of `speechModeEnabled`
- Added "Read to Me" toggle to VoiceSelector in parent settings
- Added `onAutoReadAloudChange` prop to VoiceSelector component
- Updated SCHEMA.md to mark `speechModeEnabled` as deprecated

**Files Modified**:
- `src/hooks/use-story-tts.ts`
- `src/components/child/speech-mode-toggle.tsx`
- `src/components/parent/VoiceSelector.tsx`
- `src/app/parent/children/page.tsx`
- `docs/SCHEMA.md`

---

#### `ab16242` - Switch to eleven_multilingual_v2 for en-GB language support

**Type**: Bug Fix

**Summary**: Switch ElevenLabs TTS model from `eleven_turbo_v2_5` to `eleven_multilingual_v2` to support `languageCode: 'en-GB'`. The turbo model doesn't support language codes, causing voice preview and TTS generation to fail with "unsupported_language" error. The multilingual model supports 29 languages including British English.

**Changes**:
- Changed ELEVENLABS_MODEL from 'eleven_turbo_v2_5' to 'eleven_multilingual_v2'
- Retained languageCode: 'en-GB' in all TTS calls for British English pronunciation

**Files Modified**:
- `src/lib/tts-config.ts`
- `src/app/api/voices/preview/route.ts`
- `src/ai/flows/story-audio-flow.ts`
- `src/ai/flows/story-page-audio-flow.ts`
- `src/app/api/tts/route.ts`

---

#### `dc50497` - Add Secret Manager configuration for Firebase App Hosting

**Type**: Configuration

**Summary**: Configure Firebase App Hosting to inject secrets from Google Cloud Secret Manager at runtime. This enables API keys (GEMINI_API_KEY, ELEVENLABS_API_KEY, etc.) to be available to the application when deployed via App Hosting.

**Changes**:
- Added `env` section to apphosting.yaml with secret references
- Configured all required secrets: GEMINI_API_KEY, ELEVENLABS_API_KEY, FIREBASE_SERVICE_ACCOUNT_KEY, MIXAM_USERNAME, MIXAM_PASSWORD

**Files Modified**:
- `apphosting.yaml` - Added secrets configuration

**Setup Required**:
After deployment, run: `firebase apphosting:secrets:grantaccess`

---

#### `e8ba6bf` - Fix UNAUTHENTICATED error for image generation on Cloud Run

**Type**: Bug Fix

**Summary**: Fixed image generation failing with UNAUTHENTICATED error on Cloud Run. The googleAI plugin was attempting to use Application Default Credentials instead of the API key when GOOGLE_CLOUD_PROJECT was set.

**Changes**:
- Explicitly pass GEMINI_API_KEY to the googleAI plugin configuration
- Ensures API key authentication is used regardless of environment (local or Cloud Run)

**Files Modified**:
- `src/ai/genkit.ts` - Pass explicit apiKey to googleAI plugin configuration

---

### 2025-12-29

#### `5ab5e8e` - Use name pronunciation for TTS

**Type**: Enhancement

**Summary**: When resolving text for TTS (Text-to-Speech), use the character/child's `namePronunciation` field if available instead of the display name. This ensures names like "Siobhan" are pronounced correctly as "shiv-AWN".

**Changes**:
- Added `namePronunciation` field to `Character` type (children already had it)
- Created `replacePlaceholdersForTTS()` function in resolve-placeholders.server.ts
- Updated `/api/tts` route to resolve placeholders with pronunciation
- Updated `story-page-audio-flow.ts` to use TTS-specific placeholder resolution
- Extended EntityEditor to show pronunciation field for both children and characters

**Files Modified**:
- `src/lib/types.ts` - Added namePronunciation to Character type
- `src/lib/resolve-placeholders.server.ts` - Added replacePlaceholdersForTTS function
- `src/app/api/tts/route.ts` - Resolve placeholders with pronunciation
- `src/ai/flows/story-page-audio-flow.ts` - Use TTS placeholder resolution
- `src/components/shared/EntityEditor.tsx` - Show pronunciation for characters too
- `docs/SCHEMA.md` - Document namePronunciation field on characters

---

#### `5ab5e8e` - Add images to storyOutputTypes and two-step book creation flow

**Type**: Feature

**Summary**: Added image support to story output types and redesigned the create-book flow into a two-step wizard with visual card selection.

**Changes**:
- Added `imageUrl` and `imagePrompt` fields to `StoryOutputType` type
- Created API route `/api/storyOutputTypes/generateImage` for AI image generation
- Created `story-output-type-image-flow.ts` for generating display images with Gemini
- Updated admin storyOutputTypes page with:
  - Image prompt field in the editor
  - Generate Image button on each card
  - Image preview display on cards
- Redesigned `/child/[childId]/create-book/[storyId]` page:
  - Split into two separate pages/steps
  - Step 1: Card-based output type selection with images
  - Step 2: Image style selection with hover expansion
  - Auto-advance on output type selection
  - Auto-create book on image style selection
  - Full-screen loading overlay during book creation

**Files Created**:
- `src/ai/flows/story-output-type-image-flow.ts`
- `src/app/api/storyOutputTypes/generateImage/route.ts`

**Files Modified**:
- `src/lib/types.ts`
- `src/app/admin/storyOutputs/page.tsx`
- `src/app/child/[childId]/create-book/[storyId]/page.tsx`
- `docs/SCHEMA.md`

---

#### `5ab5e8e` - Use storyOutputType's printLayoutId for image dimensions

**Type**: Feature Change

**Summary**: Image dimensions for storybook generation now come from the storyOutputType's printLayoutId instead of the child's defaultPrintLayoutId.

**Changes**:
- Updated `src/app/story/[storyId]/page.tsx` to use the selected storyOutputType's `defaultPrintLayoutId` when creating storybooks
- Removed the Default Print Layout selection from the child entity editor (it was redundant since output types control this)
- Updated SCHEMA.md to reflect this change

**Rationale**: The print layout should be determined by the output type (e.g., "Picture Book" vs "Coloring Pages") rather than the child profile. This provides more consistent output dimensions based on the type of book being created.

**Files Modified**:
- `src/app/story/[storyId]/page.tsx`
- `src/components/shared/EntityEditor.tsx`
- `docs/SCHEMA.md`

---

#### `ad90320` - Add system design and change history documentation

**Type**: Infrastructure

**Summary**: Added comprehensive system design documentation and change tracking.

**Changes**:
- Created `docs/SYSTEM_DESIGN.md` with full architecture overview
  - Technology stack with rationale for choices
  - Component interactions and data flow diagrams
  - Security model and performance considerations
  - Directory structure reference
- Created `docs/CHANGES.md` for tracking changes by commit ID
  - Append-only history format
  - Template for consistent entries
- Updated `CLAUDE.md` with new documentation requirements
  - System design must be read before major work
  - Changes document updated on every push

**Files Created**:
- `docs/SYSTEM_DESIGN.md`
- `docs/CHANGES.md`

**Files Modified**:
- `CLAUDE.md`

---

#### `4e8dd88` - Add documentation infrastructure and standing rules

**Type**: Infrastructure

**Summary**: Established documentation system for maintaining codebase knowledge.

**Changes**:
- Created `docs/SCHEMA.md` - Complete Firestore schema documentation
- Created `docs/API.md` - Full API route documentation (55+ endpoints)
- Created `docs/SYSTEM_DESIGN.md` - System architecture overview
- Created `docs/CHANGES.md` - This change tracking document
- Created `CLAUDE.md` - Standing rules for development workflow
- Added `showApiDocumentation` diagnostic switch to Admin panel
- Created `/api-documentation` page (visible when switch enabled)
- Updated `DiagnosticsConfig` type with new field

**Files Modified**:
- `src/lib/types.ts`
- `src/hooks/use-diagnostics.tsx`
- `src/app/admin/page.tsx`

**Files Created**:
- `CLAUDE.md`
- `docs/SCHEMA.md`
- `docs/API.md`
- `docs/SYSTEM_DESIGN.md`
- `docs/CHANGES.md`
- `src/app/api-documentation/page.tsx`

---

#### `442599e` - Add speech mode for interactive story creation

**Type**: Feature

**Summary**: Added speech mode that reads story text and options aloud during interactive story creation.

**Changes**:
- Added `speechModeEnabled` field to `ChildProfile` type
- Implemented TTS for story text and options during play
- Added toggle in child settings

---

#### `395e188` - Add duplicate wizard feature

**Type**: Feature

**Summary**: Allow duplicating help wizards in the admin panel.

---

#### `922f63c` - Add debug logging for helpWizards fetch

**Type**: Debug

**Summary**: Added logging to troubleshoot help wizard loading issues.

---

#### `210673e` - Remove deployment timestamp from home page

**Type**: Cleanup

**Summary**: Removed build timestamp display from landing page.

---

#### `d6262b9` - Add wizard target to parent main menu

**Type**: Feature

**Summary**: Added `data-wiz-target` attribute to parent navigation for help wizard targeting.

---

#### `c145339` - Add /logout route for emergency logout access

**Type**: Feature

**Summary**: Created dedicated logout route for cases where normal logout is inaccessible.

---

#### `8b83ad4` - Add per-user wizard targets permission

**Type**: Feature

**Summary**: Added `canShowWizardTargets` field to UserProfile for editor mode access control.

---

#### `40bdccb` - Fix wizard highlight overlay using box-shadow spotlight

**Type**: Bugfix

**Summary**: Fixed visual highlight effect for wizard targets using CSS box-shadow technique.

---

#### `b35c5b4` - Add wizardTargetId and position to wizard page schema

**Type**: Schema

**Summary**: Extended `HelpWizardPage` type with `wizardTargetId` and `position` fields.

---

#### `315f34d` - Auto-save wizard to Firestore when saving a page

**Type**: Feature

**Summary**: Wizard edits now auto-save to Firestore.

---

#### `08c2fa9` - Add favicon.ico fallback to public folder

**Type**: Bugfix

**Summary**: Added favicon.ico to public folder for browsers that don't support SVG favicons.

---

#### `ae87e32` - Exclude serviceAccount.json from Docker build

**Type**: Security

**Summary**: Prevented service account credentials from being included in Docker images.

---

#### `8cf0002` - Add app options logging to debug initialization

**Type**: Debug

**Summary**: Added logging for Firebase app initialization debugging (v3).

---

#### `cca3ef4` - Add version stamp to verify-pin error response

**Type**: Debug

**Summary**: Added version identifier to PIN verification errors for debugging.

---

#### `4b745f9` - Fix Firestore auth by using applicationDefault credentials

**Type**: Bugfix

**Summary**: Fixed Firestore authentication in production by using application default credentials.

---

#### `a862f54` - Add detailed logging for PIN verification auth debugging

**Type**: Debug

**Summary**: Enhanced logging for PIN verification flow troubleshooting.

---

#### `89e991e` - Fix Firebase Admin init race condition in PIN routes

**Type**: Bugfix

**Summary**: Fixed race condition in Firebase Admin SDK initialization affecting PIN routes.

---

#### `667132d` - Add magical book favicon and PWA icons

**Type**: Feature

**Summary**: Added custom favicon and PWA manifest icons with magical book theme.

---

#### `8c15cd1` - Fix Docker build: include docs/backend.json

**Type**: Bugfix

**Summary**: Fixed Docker build by including required backend configuration file.

---

## Change Type Legend

| Type | Description |
|------|-------------|
| Feature | New functionality |
| Bugfix | Fix for existing functionality |
| Schema | Database schema changes |
| API | API route changes |
| Security | Security-related changes |
| Infrastructure | Build, deployment, documentation |
| Cleanup | Code cleanup, refactoring |
| Debug | Debugging additions (temporary or permanent) |

---

## Template for New Entries

```markdown
#### `COMMIT_ID` - Commit message summary

**Type**: Feature | Bugfix | Schema | API | Security | Infrastructure | Cleanup | Debug

**Summary**: One-line description of what changed and why.

**Changes**:
- Bullet points of specific changes

**Files Modified**:
- List of modified files (for significant changes)

**Files Created**:
- List of new files (if any)

**Breaking Changes**: (if applicable)
- Description of breaking changes

**Migration Notes**: (if applicable)
- Steps needed to migrate
```
