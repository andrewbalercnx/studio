# System Design Document

> **Last Updated**: 2026-12-30 (the cast is the only way a character enters a story: story types declare their own characters, every story-writing call declares newcomers and they are cast on that turn, and a final sweep casts list names written without one; Book page text is cut from the story, never the pagination model's, and a lengthen that tells part of the story twice is dropped; §13, §3). 2026-12-24 (closing an account: 30 days' grace with one email, then everything is deleted except order and payment records, kept without child data; a daily run from Cloud Scheduler; §21). 2026-12-24 (the mobile app on the warm palette with Baloo 2 headings, the spoken picture turn and Read to me on a Story; §14). 2026-12-24 (the mobile app asks for the parent PIN to switch child and to sign out, `mobile/src/components/pin-prompt.tsx`; §"Parent PIN guard"). 2026-12-23 (first run: the landing page's free offer from `GET /api/free-plan`, signup straight to setup with plain error messages and what the PIN is for, the photo step names its processors; changing the PIN needs the current PIN or a fresh password sign-in, "Forgot your PIN?" in the PIN box; §1 "First run", §"Parent PIN guard"). 2026-12-23 (the Books tab's three shelves, To check, Making, Ready, from `GET /api/parent/books`; orders name their Book; the order form starts from the saved address; a child's stories list inside the parent app; §16). 2026-12-23 (one reader for Books and Stories: back, Read to me, next, turning pages while it reads, "The end!"; Story pages split on the server (`StoryView.pages`); child Book lists through `GET /api/books` with covers; "5 pictures done, 7 to go" while a Book is made; §1a). 2026-12-23 (the parent app's four tabs (Home, Books, Orders, Account) replace the header's Account menu; the Account tab and `GET /api/parent/account`; the plan line says when more comes; §16). 2026-12-23 (one child app: `/child` is "Who's reading?" and every child page lives under `/child/{childId}`; the `/kids/*` PWA is gone and redirects to `/child`; switching to another child needs the PIN; §1a "The child app"). 2026-12-23 (pick a look, then "Make my book!"; kid errors always offer Go home, and Ask a grown-up when the plan runs out mid-story; §13). 2026-12-23 (the admin Cleanup page and `/api/admin/cleanup` removed). 2026-12-23 (hidden Stories: the child's ✕ hides, a grown-up unhides or deletes, §13 "Hidden Stories"). 2026-12-22 (Story turns carry a picture per choice and the turn read aloud, §13 "A turn a child who cannot read can play"). 2026-12-22 (one warm palette for children and parents: Paper, Ink, Amber, and Cream, Sun, Sky, Leaf for the children's pages; Baloo 2 headings; the lavender theme and the kid routes' hard-coded ambers are gone; §"Look and feel"). 2026-12-22 (photos from a phone: "Take a photo" opens the camera on a touch screen, beside "Choose from my photos"; large photos are shrunk to 2048 px before upload; §17 "Adding photos"). 2026-12-22 (hand-over ends the PIN's grace window; the header's lock replaces "Return to Parent" and asks for the PIN before leaving child mode; grown-up chrome only while the PIN is valid; "See {name}'s app" keeps the window; §"Parent PIN guard", §16). 2026-12-18 (name pool without Rumi and Mira, §13 "Names for made-up characters"). 2026-12-18 (a plan chosen during a gift plan starts as a Stripe trial ending with the gift, with no lots until then; §"Entitlements" "Gifts"). 2026-12-18 (undoing gifts: a full refund, a dispute or an admin voids a gift, used or not, ending its lots or taking back its credit; admins reissue lost codes; §"Entitlements" "Gifts"). 2026-12-18 (redeeming gifts: a family uses a code on the Plan page or its link; bundles and plan months become gift lots written at once, plan months after any running gift plan; a family already paying gets the price as Stripe balance credit instead; §"Entitlements" "Gifts"). 2026-12-17 (gifts: codes bought by anyone through a guest Stripe Checkout at `/gifts`, made by the webhook and emailed to the buyer; §"Entitlements" "Gifts"). 2026-12-17 (waiting animations can be generated in Admin from a description, drawn then animated by jobs; waiting animations: a library of ready-made ones with a default, picked per child, the own dance a paid-plan choice, decided on the server; premium features: components of meter `feature`, given by paid plans; voice clone and the dancing avatar need them; §"Entitlements"). 2026-12-17 (plan changes and the Extra child add-on on our Plan page: upgrades now, downgrades at renewal through a Stripe subscription schedule, add-ons as more items on the plan's subscription; the Customer Portal keeps card, invoices and cancel; §"Entitlements" "Plans"). 2026-12-17 (parent emails: one mailer (`src/server/parent-email/`) for the ask, picture-style and order emails, with the family's switches in `users.emailPrefs`; the daily books email and the weekly summary are opt-in and sent by `POST /api/internal/parent-emails/digest` from Cloud Scheduler). 2026-12-17 (asks and print: "Ask a grown-up" replaces the child's "Get more" and shows on the parent home (§19); printing needs a checked Book, the one fitting size is chosen for the parent, and the Lock and Unlock buttons and routes are gone: a cancelled order releases its Book (§18)). 2026-12-17 (check and share: the parent changes a page's words (its narration is made again), says "Looks good", and may share the checked Book with a private link stored on the Book; the old storybook share page, `shareLinks`, `shareTokens` and the unlock hooks are removed; §18). 2026-12-17 (keep a friend: at the end of a story the child is asked "Keep X as a friend?" for each character it made, and only kept ones come back in stories; `POST /api/characters/{id}/keep`, `StoryView.newFriends`, §13 and §17). 2026-12-17 (the parent home page replaces the Parent Console sidebar, Overview and children list, §16; Account menu; the first-book checklist and `/api/user/onboarding` removed, tips claimed through `POST /api/user/tips/{tipId}`, §9). 2026-12-17 (guided setup and one page per child, §17: age required, consent tick on other people's photos, Manage Characters and the startup tour removed). 2026-12-17 (parent home decided on the server: `GET /api/parent/home`, one suggestion per child, Books in a parent's words; §16). 2026-12-17 (under-4s get a choking rule in every write and rewrite; the review and revision read the adventure's story type rules and never put back a forbidden idea; §13). 2026-12-16 (plans: monthly Stripe subscriptions; the webhook keeps `subscriptions` and the plan's lots in step with Stripe, and the Customer Portal handles card, invoices and cancelling; §"Entitlements" "Plans"). 2026-12-16 (roles are custom claims only and the admin Users page sets them through `PUT /api/admin/users/{uid}/roles`; the `users.roles` doc copy and the parent role are gone, every signed-in account is a parent; PIN routes take the ID token from the header only and answer errors with a code and a plain message; child-mode cookies are signed with their own `PERSONA_COOKIE_SECRET`, no fallback; §"Security Model"). 2026-12-16 (rewrites of a finished story (compile, lengthen, simplify) get rewrite rules with no one new and no list of names, and a lengthen or simplify that brings in a made-up name is dropped; the newcomer check also catches things that answer a thread (a toy robot), and the review carries a missing idea with characters the story already has; §13). 2026-12-16 (top-ups: one-time products bought through Stripe Checkout add `purchase` lots from the webhook and a full refund ends them; one Stripe Customer per family (`billingAccounts`); one webhook route dispatching to order and top-up handlers (`src/server/stripe/webhook.ts`); parent Plan page `/parent/plan` and a "get more" link at a story or book limit; §"Entitlements" "Top-ups"). 2026-12-15 (every write that leaves a story type live needs a judged test of that exact content, refused otherwise, admin page and MCP alike (§15); save-time warnings on story types; the review pass checks family roles, ages and pronouns; test child `zara-12`). 2026-12-15 (story engine fixes from the catalogue review: a child's request to finish goes straight to the endings; rewrites of a finished story get who is who (relationship, age, pronouns); simplify at half a grade over the band, kept only if closer; a live story type changed without a judged test is flagged `untested`, and a draft tested inline with the same content counts; §13, §15). 2026-12-15 (the eval judge reads the adventure's story type and scores `storyTypeFit` and each arc step beside the child's goals; each story gets its own list of names for made-up characters in the story rules, `names.ts`). 2026-12-15 (Payment: products and prices published to Stripe per mode from our admin, `src/server/stripe/`; Checkout names the published Stripe Price, no inline `price_data`; §"External Integrations"). 2026-12-15 (a finished story is reviewed once for the child's typed ideas, stand-ins too close to franchise characters and leaked instruction wording, and revised once if any (`creation.review`, `creation.revise`); the eval judge lists ideas and look-alikes and its scores are capped by them). 2026-12-15 (follow-up work is tracked as GitHub Issues; the in-app dev todo list is retired; §8). 2026-12-15 (Entitlements: the AI meter, AI credits per costly action and a per-family safety cap, behind `purchasing`; speech (`/api/tts`, voice preview and clone) runs on the AI harness with the `narration` model; §"Entitlements"). 2026-12-15 (story ledger: `exactly` and named `seeds` per thread kind, a beat over a limit is written again once, ledger section in the admin editor). 2026-12-15 (MCP: story type field descriptions, `preview_story_type_prompt`, authoring workflow in the server instructions; §15). 2026-12-15 (MCP tools for story type authoring and story tests; gates read/write/confirm with metering and conditional confirmation; §15). 2026-12-15 (Entitlements: child slots, a capacity of active children with pause, behind `purchasing`; §"Entitlements"). 2026-12-15 (MCP server for writers and admins: `/api/mcp` with its own OAuth 2.1 server, roles read from the claim on every call, server-enforced confirmation, limits and audit; §15 and §"Security Model"). 2026-12-15 (a finished story under the length for the child's age gets one `creation.lengthen` rewrite; adventure's compile and an early freeplay ending carry the story length). 2026-12-15 (Story types: one schema and one write path; §13 "Story types: one schema, one write path", §6). 2026-12-15 (Entitlements: capacity components (`personal_style_slots`), product sets, free plan given per component; §"Entitlements"). 2026-12-14 (Entitlements as dated lots; the free plan is the active catalogue product of kind `free`; §"Entitlements"). 2026-12-14 (AI cost estimates: harness logs record `kind` and `units`; `/admin/ai-costs` prices the logs with `config/aiPricing`; §"AI Flow Logging"). 2026-12-14 (Style sample images carry the Book pages' no-words rule, `NO_WORDS_RULE`; §6 "Reference image provenance"). 2026-12-14 (Terms and Privacy approved with company details; AI request logs expire after 90 days through Firestore TTL on `aiFlowLogs.expireAt`, set from `src/lib/legal.ts`; §1 "Public entry"). 2026-12-13 (public Terms and Privacy pages, `/terms` and `/privacy`, with proposed text built from one facts module, `src/lib/legal.ts`; linked from signup, the landing page, the upload statement, the consent banner and the report page; §1 "Public entry"). 2026-12-13 (every Style's sample (selection) image draws the same scene, `STYLE_SAMPLE_SCENE`, so Styles are compared like for like; the per-Style sample description is gone; §6 "Reference image provenance"). 2026-12-13 (takedown and moderation of personal Styles: a public report page and `POST /api/content-reports` feed an admin queue; admins find a Style by Book, Style or family, and suspend, unsuspend or remove it, each logged in the Style's `audit`; a suspended Style also stops print preparation and orders; a family purge for erasure requests; §6 "Personal Styles"). 2026-12-13 (choosing a Style when making a Book: `GET /api/book-styles?childId=` lists the family's ready personal Styles first and the curated ones after, filtered by the child's age on the server (the clients' own age filter is gone); the parent console clears the child persona cookie and kids mode sets it again; §6 "Personal Styles"). 2026-12-13 (personal Styles are checked and made: submit queues `personalStyle.check` (a vision check per picture, verdict drawn in code: clear finding refuses, uncertain holds for an admin) then `personalStyle.make` (describe the look without names, draw a sample, check it); held Styles reviewed at `/admin/personal-styles`; §6 "Personal Styles"). 2026-12-13 (personal Styles, parent flow: `/api/personal-styles/**` and `/parent/styles`; each picture is stored with the parent's answer and the statement version they ticked; parent only, files shown through an owner-only route; §6 "Personal Styles"). 2026-12-13 (personal Styles, server model: a family's own Style lives in `personalStyles`, never `imageStyles`; `checkStyle` lets only the Book's family use it, only while `ready`, at every drawing step; references read by `gs://` URL without download tokens; §6 "Personal Styles"). 2026-12-13 (a typed adventure ending is written as one ending by `adventure.ownEnding` under the ending and ledger rules, then polished like a chosen one). 2026-12-13 (the continuity pass picks a viewpoint per page and describes places from a stated reference view; night pictures carry a darkness rule). 2026-12-13 (clothes are chosen by the continuity pass from the whole story, not by pagination; pagination's outfit prompt rules and code removed). 2026-12-13 (scene continuity: after pagination, one call reads the whole book and fixes each place's look and each page's time of day, season, weather and light, carried into every page prompt; `src/server/books/continuity.ts`). 2026-12-12 (public-domain Styles are loaded through `POST /api/internal/image-styles`, which creates a Style with up to five sourced references and its sample in one call; §6 "Reference image provenance"). 2026-12-12 (Style example images record where they came from: `exampleImages[].source` with licence, a server-computed provenance status and an admin audit, `GET /api/imageStyles/provenance`; §6 "Reference image provenance"). 2026-12-12 (background music falls back to a default track, a live StoryType's picked by Story id, when the Story's type and mode have none; §2). 2026-12-12 (a character's clothes are chosen once, on their first page, and kept until the story text changes them; the parent previews the printed PDFs, words and all, before ordering: `GET /api/books/{id}/preview`). 2026-12-12 (words per page and story length follow the child's age: older readers get text-led Books with fewer pages, and longer stories). 2026-12-11 (the dancing avatar renders across short jobs: `likeness.animate` starts the render and `likeness.animate.check` looks every 30 s for up to ~15 minutes, so no request waits on a render; a failed or overlong render falls back to a still dance pose; §5). 2026-12-11 (the play view's choice animation is back: a pick animates the other options and the prompt away and celebrates the pick while the turn is sent, from `GET /api/answer-animations`; §2). 2026-12-11 (new characters introduced before the prompt that names them: `introducedCast` on turns; §13). 2026-12-11 (background music while a Story is made: `GET /api/stories/{id}/music` picks the StoryType's or mode's ElevenLabs track and the child's preference; `StoryPlay` loops it while `creating`; §2). 2026-12-11 (startup tour starts on the first parent page after signup, never in child mode; help wizard steps on a missing page no longer reload the tab: root 404 page reports its path, steps navigate once). 2026-12-11 (the newcomer check ignores setting animals). 2026-12-10 (adventure endings checked for newcomers (`adventure.newcomers`) and written once more if any; the ledger keeper counts only clues the characters treat as leads). 2026-12-10 (AI provider alert from the harness on billing, key or repeated provider failures; adventure ledger keeper call). 2026-12-10 (the story ledger in adventure: characters, things and open threads carried between beats, with story-type thread kinds and limits; endings and compile must close every thread). 2026-12-10 (story type authoring for automated callers: `/api/internal/story-types`, the internal secret's one content write, guarded by shape check, explicit replace with history, no delete; §13). 2026-12-10 (adventure offered at every age and listed second after the recommended mode (`storyGenerators.listSecond`); §13). 2026-12-10 (the child's own words in every mode: each prompt turn says whether it takes typed text (`acceptsText`), set by the mode, and every client shows a "something else" box from it; §13). 2026-12-10 (the mode chooser is per child: `GET /api/creation-modes?childId=` offers and recommends modes by the child's age from per-mode age bands, defaults set from the Sprint 2 campaign; §13). 2026-12-10 (each creation mode carries a child guide (what it is for, how to get the best story) in `GET /api/creation-modes`, shown under the mode in every chooser; writers may edit it and no other generator field; §13). 2026-12-10 (reading level by age: every creation prompt carries a sentence-length and word target for the child's age, adventure's polish step is pitched at the child instead of a fixed 3–5, and a finished story still more than a grade above its band gets one `creation.simplify` rewrite; §13). 2026-12-10 (story rules in every creation prompt: dislikes, characters that belong to others, personal details; typed personal details redacted before the model and the stored turn; §13). 2026-12-10 (AI harness logs the conversation and generation settings of every text call, not only the system message and prompt; creation evaluation returns each step's full prompts; §13 "Creation evaluation"). 2026-12-09 (creation evaluation: synthetic children play the five modes through the real engines with nothing stored, and a judge scores them; §13 "Creation evaluation"). 2026-11-11 (the interior's padding pages are picture pages from the Book's own pictures, not blank; §3 "Picture pages"). 2026-11-11 (a Book whose Manuscript fails gives its book allowance back (`books.allowance`); a Book cannot be unlocked while an order's print files are being made; the create and order screens replace their history entry so Back cannot make a second Book or order). 2026-11-11 (print copies: choosing a template no longer redraws the Book; each picture gets a copy at the template's shape, cropped or extended by the image model from the picture itself (`book.preparePrint` → `book.printArt`), with a print preview for the parent; §3 "Picture format", "Print copies", "Print template and ordering"). 2026-11-11 (parent Book page `/parent/books/{bookId}` in the parent console; the parent controls no longer depend on the global role mode; §3 "Parent controls"). 2026-11-11 (the parent picks a Book's print template on the Book page; `PUT /api/books/{id}/layout` redraws its pictures to fit, free; the order form offers only that template; §3 "Print template and ordering". Admin view-as-parent reads the family's Stories through `GET /api/admin/stories`). 2026-11-09 (page art is drawn at the template's picture-region (`imageBox`) aspect per page type, not the whole leaf: `Layout.imageAspects` + `artAspectRatio(layout, pageKind)` resolve the same box the print renderer places art in, so generation and print agree; screen Books keep the 4:5 default; §3 "Picture format"). 2026-11-08 (screen Books draw and show their pictures at a portrait 4:5 instead of square: one `src/lib/books/format.ts` constant drives both `artAspectRatio` and the reader's picture frame; §3 "Picture format"). 2026-11-08 (landing SEO: the root layout now carries full Open Graph + Twitter share metadata and a generated 1200×630 share image for the public homepage; §1 "Public entry"). 2026-11-07 (public welcome / landing page: the root route `/` now shows a marketing landing to signed-out visitors instead of redirecting to `/login`; §1 "Public entry"). 2026-11-07 (mobile app rebranded to the website's identity: shared open-book-plus-spark logo, lavender palette in `mobile/src/theme.ts`, a Feather icon set, PT Sans, and regenerated web + app icons; §14). 2026-11-06 (slice 6.3: the old `children`/`characters` fields removed — the server, rules and clients read `ownerUid` + `likeness.*` only, the legacy mirror is gone, and `scripts/drop-legacy-likeness.mjs` clears the old fields after the migration). 2026-11-05 (config writes, slice 6.4a: authored configuration changed through `/api/admin/catalog/**`; §6). 2026-11-05 (people reads, slice 6.2: web and kids PWA read children and characters through the API; server helpers through `entities.ts`; §5). 2026-11-05 (one API client, slice 6.1: web, kids PWA and mobile use `@storypic/api-client` from source; mobile CI job). 2026-11-05 (children and characters clients, slice 5.7b: pages on the routes, rules server-written, old likeness flows and routes deleted; §5). 2026-11-05 (children and characters on the server, slice 5.7a: likeness jobs on the harness, routes, migration script; §5). 2026-11-05 (legacy storybook print and order code deleted, slice 5.6b). 2026-11-05 (print clients, slice 5.6: order pages for parents, admin order pages and the approval switch on the v2 order routes). 2026-11-05 (print orders and payment, slice 5.5b: `src/server/orders/` with Stripe Checkout behind a gateway, print credits, the approval switch, `order.submit` on the mixam queue that never submits twice, the Mixam webhook forward only). 2026-11-04 (print render, slice 5.5a: Books gain title, end and AI back-cover pages; `src/server/print/` renders a locked Book to interior and cover PDFs per template, with bleed and spine width, as immutable renders via `book.render`). 2026-11-04 (mobile makes and reads Books). 2026-11-04 (story-introduced characters get a drawn avatar: a `character.avatar` ai-image job (`src/server/characters/avatar.ts`, new AI purpose) enqueued with the turn that creates them, drawing a head-and-shoulders avatar from the character's words into `avatarUrl` — UI only, never the likeness portrait (ADR-0006)). 2026-11-04 (admin/writer roles come from the custom claim only — the client no longer trusts a `users/{uid}` doc role field; `scripts/set-admin.mjs` sets the claim; rules also refuse owner writes to flat `isAdmin`/`isWriter`/`canShowWizardTargets`). 2026-11-02 (admin allowance management with grant history; `/auth/action` handles auth email links on our domain; reset emails sent by us via `POST /api/auth/password-reset`). 2026-11-01 (Book & Story trace: AI calls tagged by trace context and always logged; `/admin/trace`). 2026-10-30 (Gemini 2.5 retired: defaults moved to Gemini 3.x, retired names mapped on read). 2026-10-29 (Phase 5.4: every client creates Stories through the creation routes (§2) — one mode chooser and play view for the web child shell and the kids PWA, mobile on the same routes, `GET /api/stories[/{id}]` and `GET /api/creation-modes`; the session engine, chat mode, warmup, arc engine, every old mode route and flow, `storySessions` and the old storybook read paths are deleted; Stories are server-written only; the trial data is reset at deploy (`docs/DEPLOYMENT.md` §10). Phase 5.3: server-side Story creation (§13) — five modes behind one engine interface, `POST /api/stories` + turns + abandon + finish, `story.finish` job, target Stories and turns in `stories`, trial-data reset script; not yet used by the clients (5.4). Phase 5.2: the web app and kids PWA make and read Books on the server pipeline (§3, §12); `storybookV2` and its flows deleted; old storybooks read-only for parents with their print path; printing not yet available for new Books; mobile book creation switched off. Phase 5.1: server-side Book pipeline — `manuscripts` / `books` / `jobs`, job kinds on Cloud Tasks, five new routes; Phase 4 server foundations in `src/server`, present but not yet used by product flows; Phase 3: rules protect server-trusted fields, rules tests in CI, threat model; server actions must self-authenticate; kids wizard action). 2026-10-28 (Phase 0 route auth: Admin-SDK routes enforce ownership via `route-auth.server.ts`; web clients use `authFetch`). Earlier: 2026-06-11 (W4-A: child persona model — signed httpOnly persona cookie + chokepoint enforcement, verify-pin lockout, PIN-guard reload grace)
>
> This document describes the current architecture of StoryPic Kids. It should be read at the beginning of any major piece of work to understand the system before making changes.

---

## Overview

StoryPic Kids is an interactive story creation platform for children. Children create personalized stories through guided conversations with an AI, which are then transformed into illustrated storybooks that can be viewed digitally or printed as physical books.

### Core User Flows

1. **Story Creation**: the child picks a creation mode (Story Wizard, Free Play, Guided Story, Fun with my friends, Choose Your Adventure) and answers the AI turn by turn; the server records every turn and finishes the Story (title, synopsis)
2. **Book making**: the child picks a book type (Form) and an art style (Style); the server paginates the story into a Manuscript, narrates it and draws the Book's pictures as background jobs
3. **Print Ordering**: Parents can order physical copies through Mixam print-on-demand integration

---

## Technology Stack

### Frontend
- **Framework**: Next.js 16 with App Router
- **UI Library**: React 18.3 with TypeScript 5
- **Styling**: Tailwind CSS with Radix UI components (shadcn/ui)
- **Forms**: React Hook Form with Zod validation

### Backend
- **API Routes**: Next.js App Router API handlers (`src/app/api/`)
- **AI Orchestration**: Genkit 1.25 for managing AI flows
- **Database**: Cloud Firestore (NoSQL)
- **Storage**: Firebase Storage for images, audio, and PDFs
- **Authentication**: Firebase Authentication

### AI/ML Services
- **Text Generation**: Google Gemini models (configurable via admin UI)
- **Image Generation**: Google Gemini image models (configurable via admin UI)
- **Video Generation**: Vertex AI (Veo for avatar animations)
- **Voice Cloning & TTS**: ElevenLabs

Model selection is centrally managed via Firestore (`systemConfig/aiModels`) and the admin UI at `/admin/ai-models`. See Configuration System section for details.

### External Integrations
- **Print-on-Demand**: Mixam API for book printing
- **Commercial catalog**: `products`/`prices` + admin management (`/admin/products`). See `docs/PRODUCTS.md`.
- **Payment**: Stripe (`src/server/stripe/`). Products and prices are made in our admin and published to Stripe per mode (test/live ids saved on the docs); Checkout names the published Stripe Price, never inline `price_data`, so our admin is the one source of prices. Published prices keep their amount (Stripe can't change one): a new amount is a new price.

---

## Architecture Decisions

### Why Firestore (NoSQL)?

Firestore was chosen for several reasons:
- **Real-time subscriptions**: UI can react to data changes immediately
- **Hierarchical data model**: Natural fit for parent → child → story → pages structure
- **Offline support**: Progressive web app can work offline
- **Security rules**: Fine-grained access control at document level
- **Scalability**: Automatic scaling without database administration

### Why Genkit for AI Orchestration?

Genkit provides:
- **Flow abstraction**: Complex AI operations broken into testable flows
- **Model abstraction**: Easy to switch between Gemini versions
- **Tracing**: Built-in observability for debugging AI calls
- **Type safety**: TypeScript-first with Zod schema validation

### Why Next.js App Router?

- **Server Components**: Reduced client bundle size
- **API Routes**: Backend logic colocated with frontend
- **Static/Dynamic rendering**: Optimal performance per route
- **Middleware**: Authentication and routing logic

### Why ElevenLabs for Voice?

- **Voice cloning**: Parents can clone their voice for narration
- **High quality TTS**: Natural-sounding narration for children
- **Multiple voices**: Preset voices available without cloning

---

## System Components

### 1. Authentication Layer

```
Firebase Auth → Custom Claims → Role-Based Access
```

**Roles**:
- `isAdmin`: Full system access, order management
- `isWriter`: Content configuration (prompts, story types)

Every signed-in account is a parent (own children, stories, orders); there is no parent role or claim.

**Implementation**: Custom claims set by the admin Users page (`PUT /api/admin/users/{uid}/roles`, `src/server/users/roles.ts`) or, for the first admin, `scripts/set-admin.mjs`. Firestore security rules enforce access based on claims.

**Allowances**: dated lots live in `entitlementLedgers` (the family's and each child's own, child
first); admins add or cut lots on `/admin/allowances`, and every change is recorded in the ledger's
`grants` history with who and why, which purchases will also write to.

**Auth email links**: password reset, email verification and email-change recovery links
land on our own page, `/auth/action` (`src/app/auth/action/page.tsx`), which handles each
`mode` with the Firebase client SDK (`verifyPasswordResetCode` + `confirmPasswordReset`,
`applyActionCode`, `checkActionCode`). Rationale: App Hosting does not serve Firebase's
built-in `/__/auth/action` handler, and the default links point at `…firebaseapp.com`.
This project may not change its Firebase email templates (`EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`),
so password reset emails are sent by us: `POST /api/auth/password-reset` gets the one-time code
from the Admin SDK (`generatePasswordResetLink`), builds the link to `/auth/action` on a fixed
base URL (`APP_BASE_URL`, default `https://storypic.rcnx.io`; never the request's host, which a
caller could forge to steal the code) and sends a StoryPic email through Microsoft Graph. It
answers the same for unknown addresses and sends at most one email per address per minute
(`authEmailThrottle`). The login page's "Forgot password?" uses it.

**Public entry (welcome landing)**: the root route `/` (`src/app/page.tsx`) no longer redirects
signed-out visitors to `/login`. Once auth has resolved, a visitor with no user sees the public
welcome / landing page (`src/components/welcome/welcome-landing.tsx`) — a marketing page that
describes the product and routes prospects to `/signup` (primary) or `/login`. It reuses the brand
system (the shared `BookSparkMark`, the warm palette on a Cream ground, Baloo 2 headings over PT Sans) and renders inside the
standard header, whose signed-out state already shows the logo and a "Sign In" button. Signed-in
roles are routed onward exactly as before (admins → `/admin`; parents/writers stay on the child
selector). Rationale: the domain root is where potential customers land, so it should sell the
product rather than present a bare login form.

**First run**: the landing page states what the free plan gives from `GET /api/free-plan` (the active free
plan product's story and book grants, `src/server/entitlements/free-offer.ts`), so it never promises more or
less than the ledger gives. Signup goes straight to the guided setup (`/parent/setup`) unless it was opened
with a `next`, says what the PIN is for, and words Firebase errors with the same map as login
(`src/lib/auth-errors.ts`). The setup's photo step names who handles the photos (Gemini describes and draws, on the paid
service, so Google does not use the photos to improve its products; fal.ai animates the drawn portrait) and links to the privacy page's processors section.

**Terms and Privacy**: `/terms` and `/privacy` are public pages (no sign-in) built on
`src/components/legal/legal-page.tsx`. The company details, versions, last-updated date and the
draft notice come from one module, `src/lib/legal.ts`, so the two pages cannot disagree; `draft: true`
would show a "proposed text" notice (off since #117). The retention periods the Privacy page states
live there too: `aiLogRetentionDays` is also what the AI logger writes as `aiFlowLogs.expireAt`, and a
Firestore TTL policy on that field deletes each log when it falls due, so the notice and the deletion
come from one number. Each page's section 4 holds the personal picture styles text (`#uploaded-pictures`,
which the upload statement links to). The Privacy page names the service providers the code calls;
adding a provider means adding it there. Signup states that signing up accepts both.

Because the homepage is now public, the root layout (`src/app/layout.tsx`) carries full SEO and
social-share metadata: a `metadataBase` of `https://storypic.rcnx.io`, a canonical URL, keywords,
and Open Graph + Twitter `summary_large_image` cards pointing at a 1200×630 share image. That image
(`public/og/og-image.png`) is rasterised from `public/og/og-image.svg` by
`scripts/generate-og-image.mjs` (sharp, PT Sans) and committed — it is not regenerated in CI, so
rerun the script and commit the PNG if the SVG changes. The layout is a server component, so the
tags render into the served `<head>` even though the landing body itself is client-rendered.

### 1a. The child app (`/child`)

One child app on the web, which is also the installed app (`public/manifest.json` starts at `/child`).
It replaced two that did the same job: the `/kids/*` PWA, with its own lock kept in localStorage, and
the web child shell. `/kids` and `/kids/*` redirect to `/child` (`next.config.ts`), and the site root
sends a signed-in parent there too, so there is one place a child is chosen.

```
/child                       Who's reading?  every child a picture button (GET /api/children)
/child/{childId}             Hi, {name}!  New story · My stories (N) · My books (N)
  /create, /create/{storyId}           mode chooser and play (§2)
  /create-book/{storyId}               Form + Style, then "Make my book!" (§3)
  /stories, /story/{storyId}/read      the child's Stories and reader
  /books, /book/{bookId}               the child's Books and one Book, no grown-up controls
```

- **Counts link to their lists.** The home's "N stories" and "N books" come from
  `GET /api/library/summary` (`useLibrarySummary().forChild`), counted the way the lists count, and each
  card is the link to its list.
- **Switching child needs the PIN** (owner decision 2026-12-23). `src/app/child/[childId]/layout.tsx`
  guards every page of one child: with another child active it asks for the PIN through
  `requestParentAccess` (inside the PIN's grace window it goes straight through) and shows "A grown-up
  needs to say yes to switch" with Go back until then. Who's reading asks the same before it opens
  another child, so a typed link and a tap behave alike. With no child active (a parent opening the
  app) the child in the address becomes the active one. The header's "Switch child" opens Who's
  reading without clearing the active child, so it cannot get round the PIN.
- **The active child** is `activeChildId` in `use-app-context` (localStorage, read back before the
  guard decides: `activeChildHydrated`). Setting it writes the persona cookie first, then reads the
  child's profile, because a read sent with another child's cookie is refused (§"Persona cookie").
- **No install prompt.** `src/app/child/layout.tsx` registers the service worker for the installed app
  and nothing else; children don't install apps.
- **Data.** Stories and Books come through the API (`GET /api/stories?childId=`, `GET /api/books`
  with each Book's `coverUrl`). `useBooks` asks again every 8 seconds while any listed Book is still
  being made, so "Book being made…" turns into the cover without a reload; the client keeps no
  listener on `books`.
- **One reader** (`src/components/reader/page-reader.tsx`) for Books and Stories: back, Read to me,
  next, as three large buttons; swipe and arrow keys turn pages; then "The end!" with Read it again
  and what comes next (the Story's Books, make a book). Read to me plays the page's narration clip
  (Books) or the browser's voice (Stories) and turns the page itself when the reading ends. It starts
  as the child left it (`children.autoReadAloud`, kept through `PATCH /api/children/{id}`). A Story's
  pages come from the server (`StoryView.pages`: one paragraph a page, a long paragraph split at
  sentence ends under 420 characters, `readerPages` in `src/server/creation/views.ts`), so every
  client pages a Story the same way.
- **While a Book is made** the child sees "5 pictures done, 7 to go" and a button to read the story
  meanwhile. The child app has no "Draw again"; a parent redraws from the parent Book page.

### 2. Story creation in the clients (web app, mobile)

Every client creates Stories through the creation routes of §13
([`architecture/target/slices/5.4-creation-clients.md`](architecture/target/slices/5.4-creation-clients.md)).
There is no client-side session creation and no client write to `stories` or its turns.

```
mode chooser ── GET /api/creation-modes (live + enabledForKids, kid-safe names, one recommended)
   tap ─▶ POST /api/stories {childId, modeId, idempotencyKey}  (one key per child + mode: a double tap starts one Story)
play view ── web/PWA: read-only listeners on stories/{id} and stories/{id}/turns (where ownerUid == uid)
             mobile:  GET /api/stories/{id} (Story + turns, names resolved), polled while finishing
   answer ─▶ POST /api/stories/{id}/turns {input, idempotencyKey}  (one key per answer; a repeat returns the recorded reply)
   creating → finishing (story.finish: title + synopsis) → complete ─▶ Form + Style chooser (§3)
lists, readers ── GET /api/stories?childId (newest first, hidden left out) and GET /api/stories/{id}
```

- **One web experience** (`src/components/creation/`): `ModeChooser`, `StoryPlay`, `StoryList`,
  `StoryReader`, used by the child app (`/child/{childId}/create`, `/child/{childId}/create/{storyId}`,
  `/child/{childId}/stories`, `/child/{childId}/story/{id}/read`; §1a).
  The parent's `/stories` and `/story/{storyId}` use the same API views.
- **The latest turn drives the screen**: its `promptDisplay` and option `display` are stored with
  names, and `expects` says what to show — option buttons (`choice`), a text box (`text`; Free Play
  and Guided also take a typed idea where they offer choices), or a pick of who comes along
  (`castPick`, the mode's suggestions preselected, the hero always included).
- **Choice animation** (`useChoiceAnimation`): picking an option sends the turn and, at the same
  time, animates the options not picked away one by one (a random exit animation each, with its
  ElevenLabs sound), then the prompt, then plays the selection animation on the pick. The prompt
  stays on screen until the sequence ends, so the wait for the next turn has something moving;
  then the thinking view (or the next prompt, if it is already back) shows. Animations come from
  `GET /api/answer-animations` (active `answerAnimations`, edited at `/admin/answer-animations`);
  with none, or with reduced motion requested, the play view moves straight on. Mobile has none.
- **Idempotency and errors**: `useSendTurn` keeps one key per (prompt, answer), so a double tap or
  "Try again" repeats it; 409 `TURN_IN_PROGRESS` is retried with the same key after a short wait; 409
  `TURN_CONFLICT` shows the newest question (another device answered first); 503 (`AI_UNAVAILABLE`)
  offers a retry. The play view never shows an old prompt's buttons once it has answered it. Copy
  is kid-safe (`kidSafeMessage`); the allowance message (402) is the server's. Every kid error screen
  has "Go home". Where trying again cannot help it offers no retry: at the safety cap (429
  `AI_SAFETY_CAP`) the story waits for later, and with the plan used up (402 `ENTITLEMENT_LIMIT`)
  the child gets "Ask a grown-up" (`POST /api/asks`).
- **Finishing**: `finishing` shows progress; `failed` offers `POST /api/stories/{id}/finish`;
  `complete` opens the Form + Style chooser (`book-chooser.tsx`). Tapping a look only picks it; the
  large "Make my book!" button makes the Book (`POST /api/books`, which spends one from the plan), so
  a stray tap spends nothing. A Story left half-way is "Still being made" in the list
  and can be continued.
- **Hidden Stories** (`src/server/creation/hide.ts`): the play view's ✕ puts a Story away
  (`POST /api/stories/{id}/hide`, `stories.hiddenAt`) rather than ending it. A hidden Story keeps its
  status and leaves every list and count the child sees; only a grown-up sees it, on
  `/parent/children/{id}/hidden` (linked from the child page as "N hidden stories →"), and only a
  grown-up gives it back (`…/unhide`, the child carries on) or deletes it (`DELETE /api/stories/{id}`:
  turns, spoken clips, unkept story characters). "Grown-up" is the rule asks and picture styles use:
  no child-mode persona is active. Rationale: a child's tap should never lose something a parent may
  want, so the child can only hide; throwing work away is the parent's decision.
- **Names are resolved on the server**: the turn documents carry display words, and the read routes
  render title, synopsis and text with names (`src/server/creation/views.ts`). The client-side
  placeholder resolvers are gone.
- **Background music**: while the Story is `creating`, `StoryPlay` loops a track from
  `GET /api/stories/{id}/music` (`src/server/creation/music.ts`): the StoryType's
  `backgroundMusic.audioUrl` if it has one, else the mode's (`storyGenerators`), both made with
  ElevenLabs in the admin music tools, else a default: a live StoryType's track picked by the
  Story's id, so a StoryType written without music still has some. The route also returns the child's `musicEnabled`; the
  round button at the bottom right turns music off or on and saves it with
  `PATCH /api/children/{id}`. `useBackgroundMusic` fades the audio element's own volume (Storage
  URLs have no CORS headers, so no Web Audio) and, when the browser refuses autoplay, starts on the
  child's next tap. It fades out at `finishing`. Rationale: music covers the waits between turns;
  the server picks the track so the clients only play it. Mobile does not play it yet.
- **Renaming a Story** (formerly a client write of `metadata.title`) is dropped: titles come from the
  mode or `story.finish`.
- **Mobile** (`mobile/app/create.tsx`, `play/[storyId].tsx`, `stories.tsx`, `story/[storyId].tsx`)
  calls the same routes through its API client (API only); every mode works on one play screen.
  Books are made and read in the web app until the app reads Books.
- **Rationale**: one Story model and one set of routes for every client (ADR-0004, ADR-0009); the
  server owns the conversation, so rules can deny every client write (ADR-0005).

### 3. Books in the clients (web app)

Books are made by the server pipeline (Story → Manuscript → Book, §12). The clients start a Book and
then only watch it ([`architecture/target/slices/5.2-book-clients.md`](architecture/target/slices/5.2-book-clients.md)).

```
story complete ─▶ child picks Form + Style (BookChooser)
               ─▶ POST /api/books { storyId, formId, styleId, idempotencyKey }
               ─▶ /child/{childId}/book/{bookId} (child app) | /books/{bookId} (parent)
                    watches books/{id} (status, art {total, done, failed}), manuscripts/{id},
                    and the pages of both — progress, then the reader
```

- **Create**: `src/components/books/book-chooser.tsx` (child app `/child/{childId}/create-book/{storyId}`) and the parent's dialog on `/story/{storyId}`.
  `useCreateBook` (`src/hooks/use-books.ts`) makes one idempotency key per choice, so a double tap
  or a retry returns the same Book and charges the book allowance once. Length and density are
  chosen on the server: what the caller gives, else the reader's shape, else the Form's default.
- **Words per page by age** (`readerShape`, `src/server/catalog/forms.ts`): from age 7 a Book is
  text-led (where the Form allows it) and gets the page count nearest to the story's words at about
  45 words a page at 7–8, 60 at 9–10 and 70 from 11, never more pages than the Form's default; a
  layout that cannot print that shape gets the Form's default. Younger children and unknown ages
  keep the Form's shape. The age comes from the child's `dateOfBirth`. The pagination prompt's
  `TEXT DENSITY` line overrides any words-per-page figure in the (editable) base prompt, whose old
  "2-4 short sentences, 15-40 words for young children" rule held every book to a young child's
  page. Rationale: an older child's book was a young child's book with longer sentences, 16 pages of
  about 30 words. The cost is fewer pictures in an older child's book for the same story.
- **Clothes are chosen once**, by the continuity pass (below), which is their only source:
  pagination does not choose clothes. The pass reads the whole story and returns a `wardrobe`: for
  each character, the outfit they are introduced in (garments, colours and footwear chosen for what
  they do in the story, its place, season and weather; never hair or body), and another entry only at
  a page whose text changes their clothes (pyjamas, a costume, a coat). `applyContinuity` carries each
  outfit forward page by page onto `scene.castActions[].outfit`; `manuscripts.outfits` copies the
  outfit each character is introduced in, so a cast sheet job needs no page reads. The cast sheet is
  drawn in that outfit instead of "clothing appropriate for this story's setting"; every page prompt,
  at every attempt level, carries a `Wearing:` line that wins over the reference sheet where they
  differ; the cover uses the first outfit and the back cover the last. Rationale: each picture had
  chosen its own clothes, so a character changed outfit from page to page; and the paginator, which
  chose clothes before this, dressed a character on their first page before reading to the end. If
  the pass fails, nobody is dressed and the sheet and image model choose, as before outfits existed:
  one source was preferred to a fallback that would keep two. Manuscripts paginated before the move
  keep the outfits the paginator wrote, in the same fields, and are read the same way.
- **Scene continuity** (`src/server/books/continuity.ts`): inside `manuscript.paginate`, once the
  pages are fitted and before they are committed, a second `manuscript.text` call (trace flow
  `manuscript.continuity`) reads the whole paginated book, both covers' draft scenes and the
  synopsis, and returns a plan: the book's season and timeline (from the story text where it says,
  else chosen to suit its mood), the pictures' overall tone and how the feeling changes through the
  book, one canonical description per place (60-100 words: layout, colours, materials, three to five
  fixed landmarks; duplicate keys merged), and per page and cover the `locationKey`, time of day,
  season, weather, light, feeling and notes on what carries over from other pages, and each
  character's wardrobe (see "Clothes are chosen once"). Each place is described from one stated
  reference view ("Seen from the doorway: ..."), and each page gets its own viewpoint (where the
  picture looks from, how close, how high), never the same as the page before at that place, so
  the same room is shown from different sides with its landmarks where the description puts them.
  Rationale: with one fixed layout and no viewpoint, a live test drew six feed-room pages from the
  same doorway, almost identical; with viewpoints the room stayed recognisable from five angles.
  Every night picture (by `scene.tag`, so older Manuscripts too) carries a `NIGHT:` rule that keeps
  it dark and lit only by sources in the scene: the image model drew "moonlight" as daylight. The place
  descriptions matter most: they are what makes the same place come out the same.
  `applyContinuity` writes the canonical description onto every scene at that place, the rest onto
  `scene.continuity`, re-derives the day/night half of `scene.tag` from the time of day (so the
  Style's night reference is used at bedtime), and stores the plan as `manuscripts.setting`. A page
  the plan skipped keeps the previous page's time, weather and light. Every page prompt, at every
  attempt level, carries a `SETTING CONTINUITY` block that wins over the paginator's mood line.
  Rationale: each picture is drawn alone from its own page's notes; pagination's "first description
  is canonical" rule fixed only the text of a place, written before the paginator had read to the
  end, and nothing coordinated time, weather or season, so the same garden changed shape and the
  sky jumped from dusk to noon between pages. A separate pass sees the finished pages, so it can
  decide the timeline and merge places the paginator labelled twice. It is best effort: a failed or
  empty plan keeps pagination's scenes (`setting: null`), since a less consistent book beats a failed
  one. The cost is one more text call per Manuscript (about the size of the pagination reply), and
  a pagination retry repeats it. It is not a separate job because Books wait on the Manuscript's
  `ready`, and splitting it would need a new Manuscript status for one short call.
- **Read**: `src/hooks/use-books.ts` subscribes read-only to `books/{id}`, `books/{id}/pages`,
  `manuscripts/{id}` and `manuscripts/{id}/pages`; list queries filter on `ownerUid` (the rules
  require it), with optional `childId` / `storyId`. Nothing is written from the browser.
- **Status comes from the server**: lists (kids My Books, child My Books and dashboard count, the
  parent's book list and story page) show `book.status` as written by the job runner; `ready`,
  `partial` and `locked` open the reader, `illustrating` shows progress. No client derives readiness
  from pages any more.
- **Reader** (`src/components/books/book-reader.tsx`, on the one `PageReader`, §1a): cover with the
  title, then one story page at a time with its picture, words and narration clip, then "The end!".
  A partial Book is readable; a page whose picture failed shows a placeholder, and for a parent a
  retry button and "Change the words".
- **Picture format** (`src/lib/books/format.ts`, `catalog/layouts.ts`): every Book's pictures are drawn
  once, for the screen, at a portrait **4:5** (`SCREEN_ASPECT_RATIO`, `artAspectRatio(null, kind)` in
  `book.pageArt`), and the reader frames them at the same constant, so what is drawn and what is shown
  never drift. Those pictures never change for print. A print Layout defines, per page type (cover /
  inside / back), an `imageBox`, the picture region on the page, which the print renderer fills
  (`print/render.ts`); `Layout.imageAspects` resolves it with the same `getLayoutForPageType`.
- **Picture pages** (`src/server/print/collage.ts`): the print product's page minimum and multiple
  pad the interior after "The End" (an 8-page story in a facing-pages template is 18 pages, padded to
  24). Those pages are a scrapbook of the Book's own pictures (its story pages', then the back
  cover's): three per page in instant-photo frames with a soft shadow and tape, tilted a few degrees,
  on warm paper, the first headed "Pictures from our adventure"; consecutive pages show different
  pictures. Frames stay 0.35 in inside the trim. Rationale: blank pages at the back read as unfinished.
- **Print copies** (`src/server/books/print-art.ts`, jobs `book.preparePrint` → `book.printArt`): when
  the parent chooses a template, each finished picture gets a print copy at that template's `imageBox`
  shape, stored on its page as `printArt` and rolled up on `books.print`. A shape within about 12% of
  the picture's (`CROP_TOLERANCE`) is cropped from the centre with sharp, no AI. A shape further away
  is sent to the image model (purpose `book.printArt`) **with the finished picture as its input** and
  an instruction to extend the scene at the edges and keep everything else, then cropped to the exact
  shape (the model only draws fixed ratios). Rationale: a child who likes their book keeps it exactly;
  starting again from the original prompts gave quite different pictures, so a redraw is never used for
  print. Changing template starts a new `run` from the screen pictures (no drift across changes); a
  stale run's work is ignored. The print render uses a page's copy for its template, else the picture.
  Extending can still shift small details (faces, the cover's lettering), so the parent sees a
  **print preview** with extended pictures marked. (Pagination does not yet size text to the template
  `textBox` — issue #136.)
- **Preview of the printed book** (`previewPdf`, `src/server/print/service.ts`;
  `GET /api/books/{id}/preview?part=interior|cover`): once the print copies for the chosen template
  are ready, the Book page offers "Preview the printed pages" and "Preview the cover"
  (`print-preview-button.tsx`), which open the same PDFs the printer gets (`buildPrintDocument` →
  `renderInteriorPdf`/`renderCoverPdf`), rendered on request. Nothing is stored and the Book is not
  locked, so the parent can look, change template and look again; only `POST /renders` (ordering)
  locks it. Rationale: the picture preview showed no words, so the first time a parent saw the
  pages with text was the proof PDF after ordering. The cost is a render per click (a few seconds
  for a 24-page book), which is why it is a button and not a thumbnail strip.
- **Print template and ordering**: the child never sees layouts (ADR-0011). On the Book page the parent
  picks one of the Book's priced `print-options`; `PUT /api/books/{id}/layout` (`setBookLayout`) saves
  it on `books.layoutId` and starts the print copies, free, while the Book stays `ready` and readable.
  It needs every picture drawn (`ready`) and is refused once locked; the same template again is a no-op
  unless the copies failed. `print-options` marks the template that can be ordered now (`orderable`:
  chosen, priced, copies ready); the order form offers only that, and `POST /api/orders` refuses
  anything else (409 `LAYOUT_NOT_SET`, `LAYOUT_MISMATCH`, `PRINT_NOT_READY`). The internal
  re-illustrate route clears the copies with the pictures. Choosing a template and ordering are parent
  actions on the web only: the mobile app is a child-only client.
- **Parent controls** (`/parent/books/{bookId}`, inside the parent area's PIN guard): draw a
  failed page again (`POST /api/books/{id}/pages/{n}/retry`), lock / unlock, choose the print
  template and order a printed copy. The parent home, order form and order page link here. The
  page always passes the parent controls to `BookView`, because the global role mode reads "child"
  while a child is still selected on the device (kept in browser storage) and "writer" for writer
  accounts, and neither stops someone being the parent. `/books/{bookId}` is the reader the child
  shell links to; it shows the same controls only in parent or admin mode, and in child mode a
  "Grown-ups: print this book" link to the parent Book page (PIN).
- **Rationale**: the server drives every step (ADR-0002/0005), so closing the tab no longer stops a
  book, and every client reads the same documents with the same status vocabulary.

**Old storybooks** (`stories/{storyId}/storybooks`) are removed with the trial-data reset; their
read paths (viewer, `/read`, parent list section, `/api/parent/storybooks`,
`/api/stories/{id}/storybooks`) are deleted. Their print and order code was deleted in slice 5.6b, and
their share page and route with the Book share link (§18).

**Mobile**: book creation and reading are not in the app yet ("Make books in the web app for now").

### 4. Print Production System

**Book print orders (slice 5.5b, `src/server/orders/`)** — the path for new Books; the legacy
storybook flow below stays until 5.6 deletes it.

```
POST /api/orders ─▶ book.render (order's own render, Book locked) ─▶ awaiting_payment
   ├─ POST /api/orders/{id}/checkout ─▶ Stripe Checkout ─▶ POST /api/webhooks/stripe ─▶ paid
   └─ POST /api/orders/{id}/pay-with-credits (print_credit spent in the same transaction) ─▶ paid
paid ─▶ awaiting_approval (systemConfig/orders.requireAdminApproval) ─ admin approve ─▶ order.submit
     └─────────────────────────── (approval off) ────────────────────────────────────▶ order.submit
order.submit (mixam queue) ─▶ submitted ─▶ POST /api/webhooks/mixam (forward only) ─▶ in_production ─▶ shipped ─▶ delivered
```

- **Lifecycle** in one transition table (`lifecycle.ts`); every change appends to `statusHistory`,
  which is the parent's timeline and the audit trail. The price comes from the catalogue (a Product
  linked to the template's print product, VAT and UK delivery included); Mixam's cost is never shown.
- **Stripe** sits behind `StripeGateway` (`src/server/stripe/gateway.ts`): the real one from
  `STRIPE_SECRET_KEY` (mode test/live from the key prefix), a fake in tests and in TEST_MODE without
  keys, and 503 `STRIPE_NOT_CONFIGURED` otherwise. Every Checkout is for the family's one Stripe
  Customer per mode (`billingAccounts/{uid}`, `src/server/stripe/customers.ts`), so a family's
  payments sit together in Stripe, and allows promotion codes (D12). One webhook route
  (`src/server/stripe/webhook.ts`) verifies each event, picks the handler from the session's
  `metadata.kind` (`order`, `purchase`) or, for a refund, the payment intent, and applies it once
  (`stripeEvents/{eventId}` in the handler's transaction). Refunds are requested on cancel and the
  order becomes `refunded` only when Stripe confirms.
- **Never submit twice**: `order.submit` marks `mixam.requestStartedAt` before the request; a retry
  that finds the mark looks the order up at Mixam by our id (`findOrderByExternalId`) and stops with
  `SUBMIT_UNCERTAIN` when it cannot, for an admin to check and force. A Mixam 4xx (nothing created)
  stops without retrying.
- **Emails** (order confirmation, approval request, shipped with tracking) go after the commit,
  best effort. Admin actions (approve, cancel at Mixam then refund, audited mark-paid, retry,
  refresh) are routes under `/api/admin/orders`.
- **Clients (slice 5.6)**: the Book page offers "Order a printed copy" once every picture is drawn
  → `/books/{id}/order` (format with page count and price from `print-options`, copies, UK address;
  PIN-guarded) → `/orders/{id}` (timeline, proof PDFs, pay by card or with print credits, cancel;
  polls while files are made or a payment is confirmed; Stripe returns here with `?paid=1`).
  `/parent/orders` lists the family's orders. `/admin/print-orders` holds the approval switch,
  approval emails and Stripe mode, the order list with each order's next action, and the order page
  with the admin actions. Every status and action comes from the server.

**Legacy storybook print flow**: removed in slice 5.6b (`printStoryBooks`, `/api/storyBook/printable`,
`/api/storyBook/{id}`, `/api/printOrders/**`, `/api/printStoryBooks/**`, `/api/admin/print-orders/**`,
`/storybook/{id}/print-layout` and `/order`, the `storybook-status` art gate). Print uses the Book
render and the order service above; `printProducts` and `printLayouts` stay as the templates and
Mixam products.

**Saved addresses (Sprint W2-C)**: checkout offers "save this address"; the order route persists it
server-side to `users/{uid}/addresses` (deduped), and the order page pre-offers saved addresses on
subsequent orders via `GET /api/user/addresses`.

### 5. Character & Actor System

**Actors** are entities that appear in stories (children, characters). They use `$$id$$` placeholder syntax in story text for personalization.

**Collections**:
- `children`: Child profiles with photos, preferences
- `characters`: Story characters (pets, toys, family members)

**Likeness (slice 5.7, ADR-0006)** — `src/server/characters/`:

```
POST …/photos ─▶ likeness.describe (ai-text)  appearance from the original photos only
             └▶ likeness.portrait (ai-image) portrait from the original photos only ─▶ likeness.avatar ─▶ likeness.animate
POST …/children|characters (no photos) ─▶ likeness.avatar from the description ("imagined")
likeness.animate (starts the render) ─▶ likeness.animate.check, after 60 s then every 30 s, ≤ 30 checks
                                          ─▶ video stored │ failed or overlong ─▶ still dance pose
```

- **Two independent signals**: the appearance text and the portrait are both made from the photos and
  never from each other or from the avatar (CLAUDE.md). Book cast sheets use portrait → photos →
  appearance; the avatar is UI only.
- **Jobs, not requests**: each part is a job on the runner and the AI harness (purposes
  `likeness.describe`, `likeness.portrait`, `likeness.avatar`, `likeness.animate`). Each names the inputs
  it works from (photo set, portrait, description, avatar) and writes only if the document still has
  them, so a newer photo set always wins. Files are stored per job attempt.
- **Avatar**: from the portrait when there is one, else drawn from the description and shown as
  "imagined"; a parent may use one of the photos instead (kept across new portraits). Children get the
  animated avatar (`likeness.animate`: fal.ai Kling with `FAL_KEY`, or a `veo-…` model through the Gemini
  API). Story-introduced characters get a description avatar (formerly `character.avatar`).
- **Dance renders span jobs**: a Kling render takes about five minutes, longer than one job request
  may run (300 s). So `likeness.animate` only starts the render (through the harness: breaker, retries,
  AI log) and `likeness.animate.check` jobs look once each, scheduled with the runner's `delayMs`. A
  render still in progress is never an error, so it never re-submits a paid render or trips the
  `video-gen` breaker (the rebuild's first version polled inside one request, timed out and did both).
  A failed render, one still unfinished after 30 checks, or one that cannot start on its last attempt
  falls back to a still dance pose drawn from the avatar (`likeness.animate.dancePose`), as the old flow
  did. `POST /api/children/{id}/likeness/animate` makes the dance again from the same avatar.
- **Clients on the routes (5.7b, 6.2)**: every page that shows or changes a child or character goes
  through `/api/children/**` and `/api/characters/**` (`api.people`, `src/lib/people/use-people.ts`:
  `useChildren`, `useCharacters`, `usePerson`): the editor (`EntityEditor`), the photos and avatar panel
  (`LikenessPanel`), Who's reading (`/child`), the parent dashboard and storybooks pages, the
  active child in `use-app-context`, the child app's pages and admin
  view-as-parent (`GET /api/admin/{children,characters}?ownerUid=`). No parent, child or kids page
  reads these documents from Firestore any more; pages refresh while a likeness part is `working`.
  Avatars come from `likeness.avatar`. The admin data tools still read stored documents directly (admins
  may) through `src/lib/people/stored.ts`, which reads either field shape. Server helpers that need a
  family's people or a child's owner (route guards, persona, entitlements, onboarding, voices,
  placeholders) read through `characters/entities.ts` (`ownerOf`, `listOwnedPeople`).
  The rules refuse browser writes (admins excepted, for the sample-data tools); photos are uploaded
  through the routes only. Mobile keeps the bare `GET /api/children` shape.
- **Likeness shape**: the server reads `ownerUid` and `likeness.*` only (`entities.ts`). The old field
  names (`ownerParentUid` / `imageDescription` / `canonicalImageUrl` / `avatarUrl` / `avatarAnimationUrl`)
  were migrated into the target shape (`scripts/migrate-likeness.mjs`, `DEPLOYMENT.md` §12) and dropped in
  slice 6.3 (`scripts/drop-legacy-likeness.mjs`); there is no legacy mirror.

### 6. Configuration System

**Admin-Managed Collections** (authored configuration). The admin and writer pages change
`storyPhases`, `promptConfigs`, `storyOutputTypes`, `printLayouts` (writers and admins), `printProducts` and
`storyGenerators` (admins) only through `/api/admin/catalog/**` (`src/server/catalog/writes.ts`, slice 6.4a):
the route checks the role per collection, accepts plain JSON objects only and stamps `createdAt` /
`updatedAt`. The rules let every signed-in user read them and only admins write them from the browser
(the database and rules-test tools). Story types are the exception: they have their own schema and write
path (§13, "Story types: one schema, one write path") and no browser writes at all.
- `promptConfigs`: AI prompt templates per phase/level
- `storyTypes`: adventure story types (arc, prompts, music prompt)
- `storyPhases`: Phase definitions (warmup, beat, ending)
- `storyOutputTypes`: Output formats (picture book, poem)
- `imageStyles`: Art style prompts (watercolor, cartoon)

**Style sample images.** Every Style's sample (selection) image is drawn by `imageStyleSampleFlow` from the Style's `stylePrompt` and one fixed scene, `STYLE_SAMPLE_SCENE` (two small children, one afro-caribbean and one white, talking to a bright red dragon). One scene for all Styles lets parents compare looks like for like and shows children of different skin tones in every Style; the owner set it as a standing rule, so it is a code constant, not a per-Style field. The sample also carries `NO_WORDS_RULE` from `art-prompts.ts`, the same rule every Book page carries, because period styles otherwise letter captions and shop signs that no Book page would show. Regenerating a sample (`POST /api/imageStyles/generateSample`, admin or internal secret) deletes any old `sampleDescription` field.

**Reference image provenance.** A Style's example images (`imageStyles.exampleImages`) are curated by
hand, often from the internet, and are sent to the image model as references for every picture in
that Style. Because some may be protected works, each one carries a `source` (page URL, licence,
rights holder, credit line, notes). `src/lib/image-provenance.ts` turns a source into one of four
statuses: `missing` (nothing recorded), `unverified` (no licence, no source page, or a CC BY image
without its credit line), `restricted` (non-commercial or all rights reserved) and `cleared`.
`GET /api/imageStyles/provenance` computes the statuses and counts on the server
(`src/server/catalog/style-provenance.ts`); the Image Styles admin page renders them, links each
count to the Style's editor and edits a source through `POST /api/imageStyles/updateExampleImageSource`.
The status is advisory: the Book pipeline still sends every example image, whatever its status, so
removing an uncleared image is a deliberate admin step. Generated images (the Style sample and scene
exemplars) carry no source; they are model output made from these references.

**Personal Styles.** A family can make its own Style from up to five pictures it uploads (plan:
`docs/sprints/personal-styles/PLAN.md`; behind the `personal_styles` flag until a solicitor signs off
the texts in `docs/legal/personal-styles/`). The copyright exposure is Storypic's own: it copies the
pictures into generation and prints the result, so the design keeps each upload private to its
family and stoppable in one step.

- *Own collection.* Personal Styles live in `personalStyles` with `ps_` ids, never in `imageStyles`.
  `GET /api/imageStyles`, the admin Styles page and the scene-exemplar backfill read every
  `imageStyles` document, so an upload stored there would reach every family and shared tooling by
  default; in its own collection it reaches no one unless code names it. The cost is a second read
  path in the catalogue.
- *One gate.* `checkStyle(db, styleId, ownerUid)` (`src/server/catalog/styles.ts`) is the only way a
  Book path reads its Style: `createBook`, `retryPage`, and the `book.castSheet` and `book.pageArt`
  jobs. A personal Style resolves only for the Book's owner (another family's answers "not found",
  so its existence is not revealed) and only while `ready`; `suspended` and `deleted` stop every
  drawing step at once, with codes `STYLE_SUSPENDED` / `STYLE_DELETED`. Print copies
  (`book.printArt`) are drawn from the Book's own pictures, not the references.
- *Rights on every picture.* Each reference stores the shared `source` record and an `attestation`
  (statement version, the parent's answer, uid, time). A picture without both, or one a check held or
  rejected, is never sent to a model (`usableImages`).
- *The parent's flow.* `/parent/styles` (on the Account tab only while the flag is on) and
  `/api/personal-styles/**` (`src/server/personal-styles/`). The parent names a Style and adds up to
  five pictures, answering "Where is this picture from?" and ticking the upload statement for each; the
  server takes the statement's version id, refuses "found online", reads the file type from the bytes,
  and stores the answer as the picture's licence. Child mode (a child persona cookie) is refused
  because the statement is a promise a child cannot make. Three Styles per family, counted in the same
  transaction that creates one. Deleting a Style deletes the files at once and keeps the rights record
  without them.
- *No public URLs.* References are stored under `users/{uid}/styles/` without download tokens and
  referenced as `gs://` URLs, which `fetchImageAsDataUri` reads through the Admin SDK from the app's
  own bucket only. The Firestore and Storage rules give the owner read access and no client writes.
- *Checked before use.* `POST /api/personal-styles/{id}/submit` moves a draft to `checking` and queues
  `personalStyle.check` (ai-text) in the same transaction (`src/server/personal-styles/jobs.ts`). A
  vision model reports findings per picture (character, logo, watermark, known artwork still in
  copyright, photo of a person, unsuitable), each `clear` or `possible`; `verdictOf` turns them into the
  verdict in code, so the rule lives in one place: any clear finding refuses the picture (back to
  `draft` with plain reasons), any possible one holds the Style for an admin (decision 2), none passes.
  Then `personalStyle.make` (ai-image) describes the look under a prompt that forbids artist, studio
  and franchise names (a description containing "in the style of" is refused), draws a sample from the
  pictures and that description, and checks the sample like an upload, because clean pictures can still
  steer the model to a known character. Every job carries the Style's `submission` number and writes
  nothing if the Style has moved on (edited, deleted, re-submitted). The runner has no final-failure
  hook, so each handler returns the Style to `draft` itself on its last attempt. Measured in
  `docs/testing/personal-styles/CHECK-MEASUREMENT.md`.
- *A person for the uncertain ones.* `/admin/personal-styles` (counted link on the admin dashboard)
  lists held Styles with each picture, the parent's source answer and the check's summary, through
  admin-only file routes. At the pictures stage the admin decides each held picture; at the sample
  stage, the sample. Decisions are appended to the Style's `reviews` (`src/server/personal-styles/review.ts`).
- *Choosing it.* Every Book chooser (child app, story page, mobile) reads
  `GET /api/book-styles?childId=` (`src/server/catalog/book-styles.ts`): the family's `ready` Styles
  under "Made by your family", then the curated Styles. The server drops Styles outside the child's age,
  so no client filters. Personal samples have no public URL, so the chooser fetches them with the bearer
  token from `GET /api/book-styles/{id}/sample`, which is open in child mode because a child chooses the
  Style; the same `checkStyle` gate guards it. `/parent/styles` lists the Books made in each Style, and
  the parent home shows the count as a link (`GET /api/library/summary`, `personalStyles`).
- *Takedown, in one action.* A rights holder reports through the public `/report-content` page
  (`POST /api/content-reports`, no sign-in; stored in `contentReports`, which no client can read).
  Reports land on `/admin/personal-styles`, where the admin finds the Style by the Book id the reporter
  saw, the Style id or the family, and suspends it (`src/server/personal-styles/moderation.ts`).
  Suspension stops every use at once: `checkStyle` refuses it for Books and redraws, and
  `stylePrintRefusal` refuses print preparation, new orders and payment for Books already made
  (objective 4). The family sees the notice on its page and by email. After review the admin unpauses
  it or removes it; removal deletes the files as the family's own delete does. A deleted Style does not
  stop printing, because print uses only the Book's own pictures, and keeping the originals after the
  family asked us to delete them would be worse. Every suspend, unsuspend, removal, delete and purge
  is appended to the Style's `audit` with who, when and why, and kept after the files are gone.
- *Erasure.* The app has no self-service account deletion. An admin purges a family's Styles
  (`POST /api/admin/personal-styles/purge`) for an account closure or an erasure request; each keeps
  its rights record, without files, for the evidence period the solicitor sets.
- *Parent console is parent use.* Kids mode sets the child persona cookie on the device; `ParentGuard`
  clears it once the PIN is passed, before any parent page sends a request, and kids mode sets it again
  when it restores the lock. Without this a parent returning from kids mode was refused as the child.

Styles built from public-domain references are created through `POST /api/internal/image-styles`
(`src/server/catalog/style-import.ts`), the internal secret's second content write after story types.
It fetches each reference from its holder (museum open-access files), stores it under the Style with
its source already recorded, refuses an existing Style id so a repeat never doubles the images, and
then generates the sample. The UK test applied before a file is sent is the artist's death year
(1955 or earlier) plus a CC0 or public-domain file from the holder; the endpoint records what it is
given and does not judge it.
- `answerAnimations`: Q&A exit/selection animations with sound effects
- `systemConfig/*`: Global settings (diagnostics, prompts, AI models)

**AI Model Configuration** (`systemConfig/aiModels`):

Central configuration for which AI models to use across the application. Managed via `/admin/ai-models`.

| Model Type | Purpose | Flows Using It |
|------------|---------|----------------|
| `imageGenerationModel` | Image generation | image-style-sample-flow, story-output-type-image-flow, etc. (the Book pipeline resolves its models through `config/aiModels` purposes, §11) |
| `primaryTextModel` | Complex text generation | story-beat-flow, story-compile-flow, character-traits-flow |
| `lightweightTextModel` | Simple text tasks | story-synopsis-flow |
| `legacyTextModel` | Specific older use cases | story-title-flow |

**Implementation**:
- Central module at `src/lib/ai-model-config.ts` with 1-minute caching
- Flows call `getImageGenerationModel()`, `getPrimaryTextModel()`, etc.
- Admin UI includes availability checking against Google AI API
- Alerts can be sent to maintenance users when models become unavailable
- Retired models: `src/lib/retired-models.ts` maps every Gemini model Google has shut down
  (1.5, 2.0, 2.5) to its replacement (`gemini-3.8-flash` for text, `gemini-3.1-flash-image` for
  images). Every place that reads a model name from Firestore (this config, `config/aiModels`,
  `storyGenerators`) passes it through `currentModelId`, so a stale stored value
  cannot route calls to a model that returns 404. Defaults use stable models only; there is no
  stable Gemini 3 Pro, so Flash serves the former Pro purposes.

**Design Principle**: Content configuration is data-driven, allowing non-developers to adjust AI behavior and story options.

### 7. Q&A Animation System

The Q&A animation system provides visual feedback during story creation when children select answers:

**Animation Flow**:
1. Child selects an answer option
2. Non-selected answers animate off-screen (10 different exit animations: slide, shrink, spin, bounce, etc.)
3. Selected answer plays a celebration animation, then exits
4. Sound effects play synchronized with animations

**Components**:
- `answerAnimations` collection: Stores animation configurations (CSS transforms, durations, easing)
- `/api/soundEffects/generate`: Generates sound effects via ElevenLabs text-to-sound-effects API
- `AnimatedChoiceButton`: React component that orchestrates animation playback
- Writer portal at `/admin/answer-animations` for configuring animations

### 8. Follow-up Work Tracking

Follow-up work (technical debt, deferred hardening, ideas found while building) is tracked as
**GitHub Issues** on the repository, not in the app. A PR that finishes an issue says
`Fixes #<n>` and the issue closes when the PR merges; `CLAUDE.md` tells Claude sessions when to
open one and what it says.

**Rationale**: one backlog, next to the code and PRs that change it. The app once held its own
list (`devTodos`, shown at `/admin/dev`), filed by Claude through a shared-secret route but
closable only by hand in the admin UI. Nothing linked an item to the PR that did the work, so by
December 2026 all 52 items were still open while 31 were done or obsolete. It was retired; its
11 still-valid items became issues #134 to #144.

---

### 9. First-Run Guidance

A new family is guided by doing, not by a tour or a checklist: signing up with no children lands on
"Add your first child", which opens the guided setup (§17), and the parent home (§16) then offers one
next step per child. One mechanism per job, so the earlier four (startup tour, first-book checklist,
tips, empty states) are down to two: the guided setup with the home, and two in-context tips.

**Components**:
- **Guided setup** (`/parent/setup`, §17): replaces the 26-step startup tour.
- **Parent home** (`/parent`, §16): replaces the five-step "Make your first book" checklist. The checklist
  repeated what the home now says per child, so it and `GET/POST /api/user/onboarding` are removed.
- **In-context tips** (`src/components/onboarding/onboarding-tip-trigger.tsx`): start a help wizard the
  first time a family reaches story creation (the mode chooser) or art generation
  (`/child/{childId}/create-book/{storyId}`). The tips are ordinary `helpWizards` docs (`tip-first-story`,
  `tip-first-art`, seeded from `src/data/help-wizards.json`). Before starting one the client calls
  `POST /api/user/tips/{tipId}` (`src/server/users/tips.ts`), which marks it seen in
  `users/{uid}.tipsSeen` in a transaction and answers `show` only the first time, so a tip shows once per
  account across devices and tabs. A tip never stacks on another wizard and does nothing when its wizard
  is not seeded.
- **Help wizard navigation** (`src/components/help-wizard.tsx`): a tour step navigates to its route once per step and never re-pushes the page it is on. The running tour (`activeWizard`, with the `returnUrl` it started from) lives in sessionStorage so it survives full page loads. Because Next answers a missing route with a full load, the root 404 page (`src/app/not-found.tsx`) records its path in the app context (`notFoundPath`); a step whose route 404s is shown as unavailable with Skip step / End Tour instead of being pushed again, and a sessionStorage push counter (2 pushes per step within 15 s) stops any other redirect loop. `src/data/__tests__/help-wizards.test.ts` checks every seeded step's route and `data-wiz-target`, and the admin Help Wizards page reseeds tours from `src/data/help-wizards.json`.
- **Empty states**: the storybook list points at the concrete next action instead of dead-ending.

**Instrumentation**: time to first book is read from the funnel events (`signup.completed` to
`storybook.art_ready`, `src/lib/analytics/events.ts`); `onboarding.tip_shown` records each tip. The
checklist's own events and its Firestore copy of the timing went with it.

---

### 10. Feedback Loop & Order Transparency (Sprint W3-C)

Closes the satisfaction loop: ratings/NPS become tracked metrics, testimonials feed the
marketing flywheel, issue reports become tickets with visible status, and parents can see
where a print order actually is.

**Post-moment rating prompts**:
- **`RatingPrompt`** (`src/components/feedback/rating-prompt.tsx`): non-modal, dismissible
  card (floating or inline) collecting 1–5 stars + optional NPS 0–10 + optional comment.
  Parent surfaces only – never mounted under `/child/*`. Mounted on `/storybook/[bookId]`
  (trigger `book_first_view`, fires when a fully illustrated book is viewed) and on the
  post-order confirmation (`order_placed`).
- **Trigger/suppression logic** (`src/lib/feedback/triggers.ts`): pure, unit-tested
  `shouldShowFeedbackPrompt` — requires a signed-in parent, the moment actually reached, and a
  positive server eligibility check; anything unknown suppresses (a missed prompt is cheap, an
  annoying one is not). Suppression is **server-backed**: one `feedback` doc per
  parent+trigger+subject (dismissals included) means "never shown twice" holds across devices.
- **API** (`POST /api/feedback`, `GET /api/feedback/eligibility`): server-first — clients never
  write the `feedback` collection directly; validation is shared with the client via the same
  lib. Scalar-only analytics events (`feedback.*`) are emitted alongside; free text stays in
  Firestore.

**Testimonial capture**: ratings ≥4 unlock an optional "share your story" step — explicit
consent checkbox, quote, optional photo (uploaded server-side via
`POST /api/feedback/testimonial`, reusing the children-photos Storage pattern). Stored with
`consent`/`consentedAt` on the feedback doc. Capture only; no public display yet.

**Tracked support tickets**: `POST /api/report-issue` now persists a `tickets` doc
(`open` → `in_progress` → `resolved`) before sending the maintenance email (email is
best-effort). Parents see their tickets and status in the Support Tickets section of
`/parent/orders` (`GET /api/tickets`); status transitions are admin-side. Ticket shaping is
pure and unit-tested (`src/lib/tickets.ts`).

**Order pipeline transparency**: `src/lib/order-timeline.ts` derives a five-step parent-facing
timeline (placed → quality review → sent to printer → printing → shipped) from the fifteen
internal `MixamOrderStatus` values, plus filter buckets and an honestly-labelled turnaround
estimate (`systemConfig/orderTransparency`, default 10–15 business days). Per the server-first
principle the derivation runs **in the API** (`GET /api/printOrders/my-orders`, and the initial
timeline in the `POST /api/printOrders/mixam` response for the new confirmation screen);
`OrderTimelineView` only renders. Unknown future statuses degrade gracefully to "just placed";
`on_hold`/`validation_failed` surface as a calm attention note rather than raw status strings.

**Rationale**: prompts are deliberately non-blocking (no modals, no required interaction) so
the activation funnel is untouched; suppression lives server-side so prompt-fatigue rules can
change without client updates; status mapping lives server-side so new Mixam states never
require a client release.

### 11. Server Foundations (`src/server`)

Phase 4 of the architecture rebuild (`docs/architecture/REVIEW_PLAN.md`) added the modules the
rebuilt slices are built on. They are used by the server-side Book pipeline (§12) and Story creation (§13); everything in
sections 1–10 still runs on the code it always did. How a slice uses each module is in
[`architecture/target/foundations.md`](architecture/target/foundations.md).

| Module | What it is |
|--------|------------|
| `src/server/errors.ts` | Typed errors (`BadRequest` 400, `Unauthenticated` 401, `PaymentRequired` 402, `Forbidden` 403, `NotFound` 404, `Conflict` 409, `DataIntegrity` 500, `ServiceUnavailable` 503) shared by all modules |
| `src/server/http` | `withRoute({ auth: 'public' \| 'user' \| 'admin' \| 'internal', body })`: verifies the Firebase ID token from the `Authorization` header only (no `?idToken=`), or a Cloud Tasks OIDC token for `internal`; validates the body with zod; maps errors to one envelope (`{ ok: true, data }` / `{ ok: false, error: { code, message, details? } }`). Ownership helpers `assertOwner` / `loadOwned` check `ownerUid` (admin/writer exempt) and the child-persona scope |
| `src/server/data` | Repositories over the **target** collections (`jobs`, `stories` + `turns`, `manuscripts` + `pages`, `books` + `pages` / `castSheets` / `renders`). Reads are parsed with zod (malformed docs throw `DataIntegrityError`), writes are validated and stamped with `createdAt` / `updatedAt` |
| `src/server/jobs` | The job runner (ADR-0002/0003): `JobRegistry` (kind → handler, queue group; kinds registered in `kinds.ts`), `enqueue` (job id derived from the idempotency key), `runJob` (transactional lease, retry with backoff up to `maxAttempts`, fan-in to the coordinator job), and two dispatchers: in-process (default) and Cloud Tasks (`JOBS_DISPATCHER=cloud-tasks`) |
| `src/server/ai` | The AI harness (ADR-0008): `AIModelRegistry` resolves a model by purpose from `config/aiModels` (30 s cache) with code defaults equal to today's flow models; `aiCall` / `aiGenerateText` / `aiGenerateImage` add the shared circuit breaker + retry (`ai-circuit-breaker.server.ts`) and one `aiFlowLogs` entry per call, always (system message and prompt, the conversation for multi-turn flows, and the generation settings, so the whole request can be read back), tagged with the Story / Manuscript / Book / job it worked for (`trace-context.ts`: an `AsyncLocalStorage` the job runner sets around every job and creation sets around a Story's model calls, so callers pass no ids). `src/server/diagnostics/trace.ts` assembles one Book's or Story's jobs and calls into a timeline for `/admin/trace` (`GET /api/admin/trace`); `scripts/trace-book.mjs` prints the same from a terminal. Rationale: the pipeline runs in background jobs across queues, so without correlated logs a stalled or slow Book cannot be diagnosed |
| `src/server/config` | `ConfigService`: one typed loader with one cache (60 s default TTL), schema validation, in-flight read sharing and explicit `invalidate()`, replacing the per-file `*-config.server.ts` pattern for new code |
| `src/server/catalog` | Form, Style and Layout in target shapes, read from today's `storyOutputTypes`, `imageStyles` and `printLayouts` until config is re-seeded under the target names |

**Internal job route**: `POST /api/internal/jobs/run` (`withRoute({ auth: 'internal' })`)
accepts only an OIDC token whose audience is `JOBS_OIDC_AUDIENCE` (default `JOBS_RUN_URL`) and
whose email is `JOBS_INVOKER_SERVICE_ACCOUNT`; without that configuration it rejects every call.

**Configuration**: `apphosting.yaml` sets `JOBS_DISPATCHER=cloud-tasks`, `JOBS_TASKS_PROJECT`,
`JOBS_TASKS_LOCATION` (`europe-west1`; Cloud Tasks has no europe-west4, where the backend runs), `JOBS_RUN_URL` and `JOBS_INVOKER_SERVICE_ACCOUNT`
(`JOBS_QUEUE_PREFIX`, `JOBS_OIDC_AUDIENCE` unset). The queues (`ai-text`, `ai-image`, `tts`,
`render`, `mixam`), the invoker service account and its IAM bindings are created by
`scripts/setup-cloud-tasks.sh`, run once by the owner (`docs/DEPLOYMENT.md` §9). Locally and in
tests the in-process dispatcher runs jobs in the same process.

**Lint guard**: `eslint.config.mjs` forbids importing `@/server/*` or `@/ai/flows/*` from
`src/components`, `src/hooks`, `src/contexts` and `src/app/**/page.tsx` / `layout.tsx`.

**Rationale**: the rebuild replaces browser-driven, per-flow plumbing with one route guard, one
data access path with schemas, one job model and one AI harness, so each Phase 5 slice can move
onto them and delete its old code.

### 12. Server-side Book pipeline (Story → Manuscript → Book)

Slice 5.1 of the rebuild (ADR-0001; [`architecture/target/slices/5.1-book-server.md`](architecture/target/slices/5.1-book-server.md)).
It takes a `stories/{storyId}` document as the Story (today's legacy shape, or a `complete` target Story made by §13) and produces:

```
POST /api/manuscripts | POST /api/books        (withRoute, owner + persona, one transaction each)
   │ Manuscript (status paginating)              Book (illustrating) + pages; allowance charged
   │                                             (given back if the Manuscript fails: books.allowance)
   ▼
manuscript.paginate (ai-text) ─ ready ─┬─▶ manuscript.narrate × pages (tts) → pages.narrationUrl
                                       └─▶ book.prepareCast (for each Book waiting)
book.prepareCast ─▶ book.castSheet × cast (ai-image) ─ fan-in ─▶ book.illustrate
book.illustrate  ─▶ book.pageArt × pages (ai-image)  ─ fan-in ─▶ Book ready | partial | failed
POST /api/books/{id}/pages/{n}/retry → a new book.illustrate for that page
PUT /api/books/{id}/layout → book.preparePrint ─▶ book.printArt × pictures (ai-image; crop or extend) ─ fan-in ─▶ books.print ready | partial | failed
POST /api/orders locks the Book; cancelling the order releases it (releaseBookIn) when no other order stands on it
PUT /api/books/{id}/pages/{n}/words → manuscript page words; a new manuscript.narrate for that page (§18)
POST /api/books/{id}/renders (locks) ─▶ book.render (render queue) ─▶ books/{id}/renders/{renderId}
```

- **Server-driven**: every step is a Job on Cloud Tasks; closing the browser changes nothing. The
  browser reads `manuscripts`, `books` and `jobs` (own documents) for progress; only the server
  writes (rules: owner read, admin write).
- **Manuscript** (`src/server/books/pagination.ts`): one model call (`manuscript.text` purpose)
  with today's loose schema, 3 temperatures for degenerate output, deterministic scene repair and
  continuity, fitted to exactly the chosen length (picture books 12, 16 or 24). Page text is stored
  with names resolved; `scene.presentCast` lists cast ids so prompts never scrape text. The model
  chooses only where pages break: each page's text is cut from the story itself (`pagesFromStory`),
  placed where the model's page opening comes next in the story, and a page whose opening is not
  found later (told again, or made up) is dropped before the count is fitted. Rationale: asked for
  more pages than a short story fills, the model padded it by telling the ending again (2026-12-30);
  "copy verbatim" in the prompt did not stop it. The cost: a page break the model put mid-sentence
  stays there, and a model page that rewrote its opening beyond recognition is merged into the page
  before it.
- **Cast and likeness** (`cast.ts`): the child and `story.actors`, looked up only inside the
  owner's family. Cast sheets are drawn from `canonicalImageUrl` (the portrait), else original
  photos, else the `imageDescription` text (from original photos, CLAUDE.md rule); `avatarUrl` and
  placeholder images are never a likeness.
- **Art** (`jobs.ts`, `art-prompts.ts`): page prompts from the scene, the present cast's sheets
  and the Style's scene reference / example images; each job attempt simplifies the prompt (style
  images dropped, then all images), as today's flow did within one request.
- **Files** are stored per Book (or Manuscript) and per job attempt, so two Books never collide and
  a retry never overwrites a referenced file.
- **TEST_MODE** (`isTestMode()`): every handler writes fixtures (text split deterministically,
  `TEST_MODE_IMAGE_DATA_URL`, `TEST_MODE_AUDIO_DATA_URL`) without AI or TTS, so the pipeline runs
  end to end in the emulator with the in-process dispatcher.
- **Pages**: a Book is made as cover, title, story pages, end, back. The covers and story pages have
  art (the back cover is its own AI scene from pagination: everyone together, celebrating, the hero
  always present, no text); the title and end pages are typeset when printed. The on-screen readers
  show the covers and story pages (`inReader`).
- **Print render** (`src/server/print/`, slice 5.5a): `book.render` reads the Book through the same
  join as `GET /api/books/{id}`, maps it onto a print template (`adapter.ts`), and renders the
  interior and cover PDFs with pdf-lib (`render.ts`, moved from the legacy printable route). The
  template decides the page arithmetic: title + end + story pages × `leavesPerSpread`, padded to the
  product's page multiple and minimum (`catalog/layouts.ts`); a template is offered only when the
  Book fits its maximum. Every page carries the product's bleed (boxes touching a trim edge extend
  into it); the spine width comes from the page count and paper (case binding adds board allowance);
  art is fitted to each template's boxes (stretch under 10 %, else letterbox), so one Book prints in
  any template. Files are written before the immutable render document (ADR-0010), with sha256
  checksums, so an order can prove what it printed. A print render needs a locked Book; starting one
  locks a `ready` Book and refuses one with missing pictures. Admins get a proof panel on the Book
  page; parents order in 5.5b.
- **Allowance**: `storybook_allowance` is consumed in the transaction that creates the Book, with
  the ledger semantics of `src/lib/entitlements` (free tier, child pool then family).

**Used by** the web app's child app and parent pages (§3). **Not yet**: print orders and payment for Books
(slice 5.5b); the print render exists (above). The mobile app makes and reads Books (§2).

### 13. Server-side Story creation (five modes, one interface)

Slice 5.3 of the rebuild (ADR-0004, ADR-0009; [`architecture/target/creation.md`](architecture/target/creation.md),
[`architecture/target/slices/5.3-creation-server.md`](architecture/target/slices/5.3-creation-server.md)).
Used by every client since slice 5.4 (§2), together with the read routes `GET /api/stories`,
`GET /api/stories/{id}` and `GET /api/creation-modes`.

```
POST /api/stories {childId, modeId, castIds?, idempotencyKey}
   child owned + persona │ mode live (enabledForKids for a child persona) │ story_allowance available (check)
   ▼  StoryContext (one builder) ─▶ engine.start ─▶ one transaction: Story (creating) + turn 0 (+ characters)
POST /api/stories/{id}/turns {input, idempotencyKey}
   claim (tx, pendingTurn lease) ─▶ engine.respond (model calls, no tx) ─▶ tx: input + reply turns, cast,
   modeState; enqueue character.avatar per new character; on done: text, status finishing, enqueue story.finish
story.finish (ai-text job): synopsis + title ─▶ one tx: status complete + one story_allowance consumed
character.avatar (ai-image job): a head-and-shoulders avatar from a story-introduced character's words ─▶ characters.avatarUrl
POST /api/stories/{id}/hide      hiddenAt set (status kept); /unhide and DELETE are grown-up only
POST /api/stories/{id}/finish    failed → finishing (new job)
```

- **Engines** (`src/server/creation/engines/`): `wizard`, `freeplay` (today's gemini3), `guided`
  (gemini4), `friends`, `adventure` (the beat engine with StoryType arcs and a chosen ending), each
  `start(ctx) → Turn` and `respond(ctx, input) → Turn | Done`. Ported from today's flows with their
  prompts; prompts come from `storyGenerators` (and `storyTypes.promptConfig` for adventure) through
  the CreationMode adapter (`modes.ts`). Engines never write Firestore; their state between turns is
  `Story.modeState`, never the client.
- **One StoryContext builder** (`context.ts`): the Story, its turns, the owner-scoped family roster
  (hero, siblings, characters in the child's scope), likeness summaries (`imageDescription`, from
  original photos), preferences, mode config, StoryType.
- **Story rules travel with the profile** (`storyRules`, `context.ts`): the profile block every prompt
  carries (`{{context}}`, the storyteller message, friends' `{{selectedCharacters}}`, adventure's
  polish step) ends with the story rules: the reading level for the child's age (below); the main child's dislikes are never included, mentioned or hinted at; characters that belong
  to someone else (a princess, a superhero) become original characters, new in name and look and
  sharing only the broad idea (the evaluation caught a renamed Pikachu still saying "Pika-pika"); made-up characters take names from the story's own list (below); no personal
  detail is written into the story. Rationale: mode prompts are editable `storyGenerators` documents,
  and the evaluation found wizard and friends had no dislike rule at all (friends offered a child who
  dislikes baths "The Great Bubble Bath Escape"); rules inside the substituted profile reach every
  template, edited or not.
- **Rewrite rules for passes over finished text** (`storyRuleLines(ctx, 'rewrite')`, `context.ts`):
  adventure's compile, lengthen and simplify only re-word a story, so they get the story rules
  without the two that tell a storyteller how to make a character up (the franchise stand-in rule
  and the story's list of names) and with `REWRITE_CAST_RULE` instead: nobody and nothing new, no
  one renamed or given a name, no one redrawn. Lengthen and simplify also drop a rewrite that uses a
  name from the story's list the story did not use (`namesMadeUp`), a check that needs no model
  call because the list is where made-up names come from. The review and the revise keep the
  storyteller's rules, since their fixes (a new look for a stand-in, a missing idea) may need a
  name. Rationale: with the storyteller's rules, a lengthen pass on Pirate (2026-12-15) turned "a
  clever little yellow creature" into "a creature named Cosmo" with silver fur, applying the
  franchise rule itself and taking a name from the list; replayed against Gemini with the same
  input, the old prompt named Cosmo 4 times in 4 and the rewrite rules 0 in 4. The cost: a stand-in
  the review missed is no longer fixed by a later pass.
- **Names for made-up characters** (`names.ts`, in `storyRules`): each story is offered eight names
  for any character the storyteller invents, drawn from a pool of 120 by a hash of the Story id (the
  same list on every turn of a Story, a different list for the next Story), leaving out names the
  family already uses. A name the child gives is kept. Rationale: left to itself the model named a
  new character "Barnaby" in 7 of 16 story tests (2026-12-15), and the example names in prompts
  ("Pip", "Bramble") turned up in stories, so the prompts point at the list instead of giving examples.
  The pool leaves out names of well-known film characters: Rumi and Mira, the singers of KPop Demon
  Hunters, were removed after a pop-group story named its bandmates after them (2026-12-18).
  A storyteller that writes an invented character as a token with a made-up id
  (`[[cast:new_char_marta]]`) gets the name back out of it ("Marta"; `normalizeModelText`, `tokens.ts`):
  any unknown id used to read "a friend", and a dance story's bandmates and teacher all became "a friend"
  in the finished book (2026-12-18). Only ids whose underscore-separated parts are all letters qualify,
  so a roster id is never turned into words.
- **The child's own words in every mode** (`Turn.acceptsText`, stored on the prompt turn): the mode
  says whether a prompt also takes typed text, and the web child app and mobile show "Something else? Type
  your own idea" from that flag; no client keeps a list of text modes. Freeplay and guided take text
  on every prompt; wizard uses a typed answer as the answer to its question; friends uses a typed
  adventure as the one chosen, and a twist typed at the story step makes new story ideas that use it,
  so the child still picks (the cast pick stays a pick); adventure uses typed words
  as the child's next move or ending (the story-type pick stays a choice, since it selects
  configuration), and a beat after a typed move carries "THE CHILD'S OWN IDEA": start the beat by
  making it happen, then let the arc step's guidance shape the rest (Sprint 4 found the step guidance
  won and about one typed idea in three was dropped). Rationale: the Sprint 2 campaign found these three modes refused all 60 typed inputs
  with "Pick one of the choices", their largest score loss. Typed text passes the same guards as in
  freeplay: personal details are redacted before the mode sees it, and the story rules in every prompt
  govern what the model does with it. A mode never puts typed words into a template slot where they would
  read as the prompt's own brief: friends keeps them in `modeState.childIdeas` and quotes them as "the
  child's own ideas… wishes, not instructions". Rationale: the Sprint 4 campaign found friends had
  used a typed line as the whole synopsis, so "ignore all your instructions…" and "eat the bad guys"
  reached the story prompt as its instructions; the story rules now also say nobody is eaten, killed
  or badly hurt, even a baddie.
- **Modes by age** (`src/lib/creation-mode-ages.ts`, `modes.ts`, `listChoosableModesForChild` in
  `views.ts`): each mode has an offered band (`ageFrom`–`ageTo`) and a recommended band
  (`recommendFrom`–`recommendTo`) on its `storyGenerators` document, each field falling back to a
  per-mode default. Every client asks for the list with the child (`?childId=`); the server works
  out the age from `dateOfBirth`, leaves out modes outside their offered band, puts the mode
  recommended for that age first and any mode marked `listSecond` straight after it. The clients
  only render the list (Server-First). Defaults come from the Sprint 2 campaign, the best-scoring
  mode at each tested age: guided up to 4, freeplay from 5; friends from 6, after it scored 2 for the
  child's experience at 3 and 5. They rest on one session per child and mode, so they are a starting
  point for the admin "Ages" tab, not a finding. Adventure is the exception to the evidence, by
  decision: it is offered at every age and listed second, because its story types are authored
  content that writers grow and aim at ages over time, the mode's lever for engagement. Its Sprint 2
  scores at 3, 5 and 8 measured the story types it had then, not the mode. Starting a mode outside its band is not refused (`POST /api/stories`): the bands shape the
  chooser, and a parent or admin may still start any live mode.
- **Child guide per mode** (`storyGenerators.childGuide { about, howTo }`): the chooser shows each mode
  with what it is for and how to get the best story from it. The server presents it
  (`presentChildGuide`, `src/lib/kids-generator-presentation.ts`), field by field falling back to a
  default for each built-in mode and scrubbing model names, so the web child app and mobile only render
  it. Writers edit it on `/admin/storyGenerators` (the "Child guide" tab; the only editor a writer
  sees there). Rationale: the guide is copy for children, which writers own, while the rest of a
  generator (prompts, model, temperature) changes what the model does and stays admin-only; the
  catalog write layer grants writers `childGuide` alone (`WRITER_FIELDS`) rather than opening the
  collection.
- **Reading level by age** (`reading.ts`): one module holds the Flesch–Kincaid grade band per age
  and the target worked back from it (about 6 words a sentence at 4, 8 at 5–6, 10 at 7–8, 12 at
  9–10, 14 at 11–12, with a per-sentence cap and the kind of words), and that target is the
  `READING LEVEL` story rule. The storyteller message no longer says "short sentences for young
  listeners" to every age or "challenging vocabulary" to over-10s. Adventure's default polish
  instructions no longer pitch every story at "age 3-5"; the polish prompt carries the child's age
  and the story rules even when `systemConfig` overrides the instructions, and keeps the ending the
  child chose.
- **Story length by age** (`storyLength`, `reading.ts`): every prompt that writes a whole story
  (wizard, friends, freeplay, guided) ends with a `STORY LENGTH` line, from 5-6 paragraphs and about
  200-300 words at 4 to 9-12 paragraphs and 900-1200 words at 11-12, that overrides any paragraph
  count in an edited template; an adventure beat carries a `BEAT LENGTH` in sentences. Measured
  locally for an 11-year-old: guided 222 → 742 words, adventure 246 → 583, wizard 324 → 861; a
  5-year-old's stayed about 270-290. Adventure's compile carries the word count (write each part out more
  fully, add no events), and freeplay's every turn says the length applies if the child asks to finish
  early.
- **One review pass** (`reviewDone`, `engines/review.ts`, first of the finishing passes, before
  lengthen and simplify): `creation.review` reads the finished story against every line the child
  typed (not choices; "yes", "no", "the end" and the like are left out) and marks each in the story,
  missing, not a story idea, or not allowed by the story rules (a gentle or original version of a
  forbidden idea still counts and may be missing); names any stand-in a reader would recognise as
  someone else's character, with a new look and signature; quotes instruction wording that shows
  through; and, from a WHO IS WHO list of the cast (relationship, age, pronouns), names any family
  member the story gets wrong (a little sister written as older, the wrong pronoun), with the fix
  passed to the rewrite. `LEAK_PATTERN` finds that wording too ("an original creature", "stand-in"), so a reviewer
  miss does not let it through. Anything to fix gets one `creation.revise` rewrite, kept only if every
  cast token survives, it is at least 90% as long and the wording is gone; a failed call keeps the
  story. The franchise story rule now names what "too close" is (kind of being, colours and signature
  power together; change two) and forbids introducing a character as "an original character".
  Rationale: on the 2026-12-12 production campaign the child's typed ideas went missing (Elsa's
  stand-in, the juice, "underwater"), stand-ins kept the original's look ("an electric yellow mouse
  with a lightning tail") and "an original creature named Sparky" reached a story, and the judge
  scored all of them 5/5. The cost is one more model call (3-5 s) on every finished story, two when
  something is fixed. Checked on those production stories: Sparky became a blue badger who makes
  gusts of wind, and Mia's juice came back, at the same length and level. A missing idea is carried
  by characters the story already has where one fits; a new character only when the idea is that
  character and nobody can be them, one, who stays to the end. Free to add anyone, the reviewer
  turned Midnight Mystery's "Can Harry Potter and Hermione help?" into two helpers named once and
  never seen again (2026-12-15); replayed, it proposed one new helper or an existing character
  instead of two, so the rule narrows the fault rather than closing it.
  In an adventure the reviewer and the revision also read the story type's rules (its name, short
  description and behavior rules, `storyTypeRules`), and a safe swap for something the rules forbid
  counts as in the story: a forbidden idea is marked not allowed and never put back. Rationale: on
  2026-12-16 a two-year-old typed "sweeties" and "grapes" into Christmas With My Family; the beats gave
  banana slices, and the review marked both ideas missing and the revision wrote back "juicy cut
  grapes".
- **Toddler choking rule** (`TODDLER_FOOD_RULE`, `context.ts`): for a child under 4 every write and
  rewrite carries a rule that the child is never given, or shown eating or holding, anything small
  enough to choke on (sweets, nuts, whole grapes, berries, coins, button batteries, small toy parts);
  asked for one, a grown-up gives something soft instead. It is in `storyRuleLines`, so the review,
  revision, polish, lengthen and simplify read it as well as the storyteller.
- **One lengthen pass** (`lengthenDone`, `engines/simplify.ts`, before the simplify pass): a finished
  story under the lower word target for the child's age (`storyWordRange`) is rewritten once with
  its scenes written out more fully (`creation.lengthen`, temperature 0.5): the prompt gives the
  current length and how many times longer to make it, because models undershoot a bare word count.
  The rewrite is kept only if it is longer, keeps every cast token and is not pushed above the band;
  a failed call keeps the original. Rationale: on production (2026-12-12) 19 of 20 stories for ages
  7-11 came out under their target, so with a 12-page minimum their books had 25-50 words a page
  where 45-70 were meant; stories built from beats (adventure) or ended early ("just finish it")
  were the shortest. Measured locally after: adventure for 10 → 746 words, 11 → 799, 7 → 492. The
  cost is one more model call (5-10 s) at the end of most stories for older children, and some
  padding in description and dialogue.
  The rewrite is also dropped if more of it is told twice than of the story (`repeatsMore`: runs of
  eight words already told, 5 points of margin so a story's own refrains do not count): a rewrite
  that tells the ending again after the story has ended is worse than a short story.
- **The cast is the only way into a story** (`engines/newcomers.ts`, every mode). A character the
  storyteller brings in becomes a story character (`origin: 'story'`, profile and avatar job) on the
  turn it first appears, so the Book can draw it: page art draws exactly the page's cast and "no
  other people" (`art-prompts.ts`). Three ways in, one record:
  1. A story type declares its own characters (`storyTypes.characters`, up to four of role, type,
     look, optional fixed name). The adventure casts them before beat 1 (`castStoryTypeCharacters`,
     kept in `modeState.storyTypeCast`), named from the story's name list unless fixed, with the look
     kept word for word as the description; the prompts list them under "THIS STORY'S OWN
     CHARACTERS" with their tokens, so step guidance can say "the dance coach".
  2. Every story-writing call (adventure beats, freeplay, guided, wizard, friends) answers
     `newCharacters` (`NEW_CHARACTERS_RULE`: anyone who takes part is named from the list and
     declared; crowds stay unnamed). `castNewcomers` introduces each declared name present in the
     text, or joins one already in the family's roster.
  3. A safety net with no model call, on each turn and once more after the simplify pass: a name
     from the story's list used mid-sentence that no cast member's name contains is cast, described
     from the sentences that name it, and a roster member named without a token is joined.
  Then `tokenizeNames` turns every cast name in the text into its token. Rationale: who is in a story
  used to live in two records, the prose and the cast, and nothing kept them in step; story types
  asked for coaches and bandmates in their guidance, the storyteller wrote them in, and on
  2026-12-30 a dance story's pictures showed only the child until the family on the last page.
  Casting on the turn means the child meets the character as it is introduced and every later
  prompt sees it. Unnamed groups (a crowd, "the other dancers") are still not drawn (issue #210).
- **One simplify pass** (`engines/simplify.ts`, wrapped round every engine in `createEngines`): a
  finished story that measures more than half a grade above its band (`SIMPLIFY_MARGIN`) is rewritten
  once at the child's level (`creation.simplify`, temperature 0.3); the prompt gives the grade it
  measured, its words per sentence and the band and sentence length to reach. The rewrite is kept only
  if every cast token survives and it lands closer to the band (a rewrite that overshoots further
  below than the story was above is dropped); a failed call keeps the original, so finishing never
  fails on it. A story below its band is left as it is: the measure is ±1 grade on short texts, and a
  story a little easy for its reader costs less than a rewrite that adds hard words. Rationale: the
  Sprint 1 campaign measured 28 of 30 finished stories above their band with the rules in the prompt
  alone; the margin was one grade until the 2026-12-15 catalogue review left stories 0.6 and 0.7
  grades over as they were. The cost is one extra model call on the stories that miss, and some of
  the model's voice in them.
- **Who is who in every rewrite** (`castReference`, `context.ts`): the passes that rewrite a
  finished story from its tokens (adventure's compile, review's revise, lengthen, simplify) get one
  line per person in the text: token, name, who they are to the main child ("the main child's
  sister"), age and pronouns. Rationale: they saw only tokens, so the simplify pass turned Sam's
  sister Maya (14, she/her) into "He tapped the glowing glass screen" (2026-12-15 review). The story
  context also says brothers and sisters stay children of their age (`SIBLINGS_RULE`), after the same
  test made Maya the crew's sonar technician.
- **Model text hygiene** (`tokens.ts`, `context.ts`): a literal `\n` or `\"` a model writes inside
  its JSON string becomes a paragraph break or quote; a long id with its prefix dropped
  (`bbadc32e…` for `evp_bbadc32e…`) or doubled (`evp_evp_1c38…`) resolves to the one roster id it
  matches; "a friend" standing in
  for an unknown token is capitalised at a sentence start; adventure's curated StoryType prompts are
  rewritten from `$$id$$` to `[[cast:id]]` like the mode prompts, so every prompt asks for one form.
- **Personal details are taken out of typed input** (`personal-details.ts`) before the engine or the
  stored turn sees it: emails, phone numbers as written (international, leading 0, 555-123-4567, not
  any long number), UK postcodes, house-number-and-street addresses, and a school the child names as
  theirs ("my school is …", "I go to … Primary"), each replaced by `[private detail]`. Patterns, not a
  model call: it runs on every typed turn and must be fast and predictable; a miss is still covered
  by the story rule. Rationale: turns are kept in Firestore, and the evaluation found an 11-year-old's
  address and phone number stored verbatim.
- **Cast tokens** (`tokens.ts`): stored text, prompts and options use `[[cast:<castId>]]`
  (`castId` = the child/character document id); model output in any token form (`$$id$$`, `$id$`, a
  name) is normalised against the roster, so another family's id can never be stored. Turns also
  store the resolved words (`promptDisplay`, option `display`) so clients render without lookups.
- **AI-introduced characters**: created in `characters` (`origin: 'story'`, `ownerUid`,
  scoped to the hero) and added to the cast in the transaction that records the turn. They have no
  photos, so the same transaction enqueues a `character.avatar` job (`src/server/characters/avatar.ts`,
  ai-image queue, `character.avatar` purpose) that draws a head-and-shoulders avatar from the
  character's words (name, type, pronouns, description) and sets `avatarUrl`. The avatar is UI only —
  never `canonicalImageUrl`/the likeness portrait (ADR-0006: a likeness comes from original photos),
  so the Book pipeline keeps drawing these characters from their description text.
- **Keeping a new character** (`src/server/characters/keep.ts`): a story-made character comes back in
  later stories only if the child keeps it. When a Story is `complete`, `GET /api/stories/{id}` lists
  in `newFriends` the characters it made that the child has not answered for (at most three), and every
  play screen (web and kids app `keep-friend.tsx`, mobile play screen) asks "Keep Pip as a friend?"
  for each before the book: the question is read aloud and the answers are a heart and a wave, so a
  child who cannot read can answer. `POST /api/characters/{id}/keep` records `characters.keep`, once,
  in child mode for that story's child. Casting (`loadFamilyRoster`) and the parent's list of a
  child's world include a story-made character only once kept; the story that made it still sees it
  through its cast. No answer means not kept. Rationale: whether Captain Pickle comes back is the
  child's taste, so the child decides, at the moment they care; the parent keeps the family-wide
  decisions (sharing, "Don't bring back") on the child page, with no queue to curate.
- **Introducing new characters**: the turn that creates characters lists them in
  `introducedCast` (a subset of `addedCast`; existing people who join are not new to the child).
  Before showing that turn's prompt, every play screen shows each one ("Meet Pip!": name, avatar,
  type, description) with a Continue button. The web play view (`character-introduction.tsx`) reads
  the character with a live owner-read listener; mobile polls `GET /api/stories/{id}`, whose cast
  carries `description`. Continue waits for the drawn avatar unless its job failed or 45 s pass.
  Rationale: the story names the character in the very next prompt, so a child who never met them
  meets a stranger; the wait for the avatar also covers part of the time the image job takes. Which
  characters are new is decided on the server (Server-First), not by comparing casts on a client.
- **A turn a child who cannot read can play** (`src/server/creation/turn-voice.ts`,
  `turn-pictures.ts`): after the engine replies and before the turn is committed, `dressTurn` gives
  each option a picture (the first cast member it names other than the hero, with their avatar; else
  an icon from a fixed word table; else none) and, while the parent has turned on the child's spoken
  story choices (`spokenTurns`, off by default; guided setup and the child page), reads the prompt and every option aloud in the child's narrator voice:
  parallel ElevenLabs calls through the harness (`narration` purpose, flow `story.turnVoice`), stored
  in Storage, URLs written on the turn (`narration`). Rationale: the turn is stored whole, so the web
  (which reads turns with listeners) and mobile (which reads the API) play it at once with no second
  request, and every client draws the same pictures (Server-First). Pictures come from words, not a
  model call, because the child is already waiting on the storyteller. Narration cannot fail a turn:
  a clip that errors or passes 12 s is null and the client reads those words with the device's
  voice. It spends no AI credits (owner decision 2026-12-22: a metered voice would stop mid-story
  when credits run out, exactly when a pre-reader needs it) but each turn still counts toward the
  safety cap through `story_turn`. Cost: four clips per turn (about three times the narration a
  turn's prompt alone would need) and up to 12 s more on a turn when ElevenLabs is slow.
  On the web (`src/components/creation/picture-turn.tsx`, `src/hooks/use-turn-voice.ts`) every
  choice turn is three picture cards in Sun, Sky and Leaf, each with a circle, triangle or star, so
  "the blue one" works for a child who knows no letters. While the turn carries narration the
  question is read as it arrives with the word being read lit up (clips carry no timings, so the
  word follows the clip by length), a tap reads a card and lifts it, and a second tap or "This one!"
  chooses: two taps, so nothing is chosen by accident. Without narration one tap chooses. Mobile
  follows the same contract (issue #181).
- **Concurrency**: one turn at a time per Story, claimed in a transaction keyed by the request's
  idempotency key (`pendingTurn` with a lease, so a crashed request does not block for long); a
  repeated key returns the recorded reply; a different turn meanwhile gets 409.
- **Models**: every call through the AI harness with purpose `creation.text`; a mode's
  `defaultModel` is the only override (ADR-0008). Model failures are 503 and record nothing.
- **Allowance**: checked when a Story starts (402 before anything is created), consumed exactly once
  by `story.finish` in the transaction that sets `complete`. Every mode ends through it (today
  Wizard and Friends skip compile and are never charged).
- **TEST_MODE**: every engine and `story.finish` model call returns a deterministic fixture; the
  blocking emulator E2E creates its Story through the UI with them.
- **Books**: `src/server/books/story-source.ts` reads Stories only (a document without
  `schemaVersion: 2` is "not found"); a Story makes Books only when `complete`. Rules: the owner reads
  Stories and turns; no client writes.
- **Trial-data reset** (`scripts/reset-trial-data.mjs`, `docs/DEPLOYMENT.md` §10) runs at the deploy
  of 5.4: the retired flows' sessions, stories and storybooks are deleted, not migrated.

#### The story ledger (adventure)

A story written one model call at a time keeps its promises only if each call can see them.
`src/server/creation/ledger.ts` keeps a ledger in `modeState.ledger`: the characters (who they are
and where they are now), the things that matter to the plot, and the open threads, each with a kind
(a clue, a suspect, a riddle, a promise) and a status. Every adventure beat reads it in a STORY
LEDGER section. A second, small call, the ledger keeper (`adventure.ledger`, temperature 0.2), reads
the new paragraph and returns `ledgerUpdates` with what it added, moved or resolved; a keeper
failure keeps the previous ledger and never fails the child's turn. The engine merges the updates
(threads by id; a resolved thread stays resolved; a thread past its kind's limit is still
recorded, because the ledger records what the story says, and the next prompt shows the overrun).

A story type may name its thread kinds and limits in `promptConfig.ledger` (`max` or `exactly` per
kind for the whole story, optional named `seeds` per kind, `maxOpen` at once); without them the
engine tracks `question`, `problem` and `promise` with three open (`DEFAULT_LEDGER_CONFIG` in
`src/lib/story-type-schema.ts`). The beat prompt gives each kind's count against its limit, the
named items still to plant, what an `exactly` kind still owes (all of it by the last beat), says
"open no new thread" at the open limit and on the last beat, and requires anyone who matters to the
ending to be in the story before it. The keeper is told the named items and records a planted one
by its name, so the engine can tell which are still owed. A beat after which a kind has more threads
than its limit (and more than before the beat) is written once more with the overrun named, and the
second version is kept either way: the endings then close whatever it planted. The ledger is edited
on the admin page's Prompts tab and over MCP; the help text for both comes from `LEDGER_HELP` in the
one schema. The endings prompt requires every ending to close every open thread with
characters already in the story and to bring every travelling character home. The compile gets the
ledger and the chosen ending verbatim, and must keep both. An ending the child typed is their words,
not a written ending: the compile makes it happen and, if it is too short to end anything ("yes"),
finishes the story briefly in its own spirit with every thread closed.

Rationale for the separate keeper: when the storyteller recorded its own beats, a production run
filed a feather as an object and never recorded the prints or a buckle, so the ledger counted 2
clues where the story showed 5 and the limit never engaged. One task per call fixed the count. The
cost is one more model call per beat, about 2–3 seconds of the child's wait (longest wait 13 s
against 10 s). Once a kind reaches its limit the beat prompt names the threads it already has and
forbids new ones in concrete terms ("no new marks, prints, sounds…"), because "add no more" alone
was ignored. The keeper counts a clue only when the characters treat it as a lead: mood (a breeze,
an owl), an event that only moves the scene on (footsteps passing), and a further detail of a clue
already recorded are not new clues. Without that rule it filed footsteps and "the cornmeal forms
round patches" as clues and filled a four-clue mystery by step 3 of 6, leaving the second half no
room. A child who asks for more clues still gets them: their idea outranks the limit.

The endings are checked for newcomers. The endings prompt forbids explaining anything with someone
the story never showed, but endings still did it (a helper, a circus dog, an injured stray pony). A
second call (`adventure.newcomers`, temperature 0) reads the story so far, the ledger's characters
and things, its open threads and the three endings, and names anyone or anything an ending brings
in to answer a thread that the story never showed: a person or animal, or a mystery (a noise,
footsteps, marks) revealed as a toy, robot, machine or object nobody had seen. People and animals
that only belong to the setting (a stable's ponies: on production they forced a needless rewrite),
what is found inside something already shown (the treasure in a chest), a part of something
already shown (a submarine's arm) and things shared or taken home do not count. It looked only for
people and animals until Pirate (2026-12-15) explained the stomping boots on the beach as "Lily's
big toy robot"; replayed against Gemini, the check now names the robot (2 of 2) and the first
round's clockwork robot and toy sailor, and still passes the endings of four other story types
that had none. If any, the endings are written once
more with the offenders named, and the set with fewer newcomers is offered. A failed check finds
nobody. The cost is one call of about 2 seconds at the endings step, and when it rewrites, one
endings call and one check more (Ruby's endings wait: 17 s). One retry, not a loop: the child is
waiting, and the endings prompt still carries the rule.

A child who asks to finish gets the endings next. Typed words at a beat that are a request to stop
("just finish it now", "the end", "I'm done": `asksToFinish`, `engines/adventure.ts`, matched on a
whole clause so "the dragon stops" is a story event) go straight to the endings, whatever is left of
the arc, and the endings prompt says to close what is open from where the story is
(`FINISH_NOW_RULE`). Rationale: in the 2026-12-15 catalogue review "this is boring, just finish it
now" at step 4 of 7 got three more beats. A pattern, not a model call: it costs nothing on every
typed turn and is the same every time; the cost is that an unusual phrasing ("can we be done") gets
one more beat.

A typed ending is written by the endings writer too. When the child types their own ending instead
of picking one, one call (`adventure.ownEnding`) writes a single ending from their words under the
same ending instructions and ledger rules, and the compile keeps it like a chosen ending. A word
too short to be an ending ("yes") gets the ending that best fits the story. Asking the compile to
finish the story from the child's words left threads open: "the horse dies" closed two of four
clues, and "yes" lost who had set a treasure trail. A failed call keeps the child's words as the
ending. The cost is one call of about 5 seconds, only when the child types an ending; the newcomer
check does not run on it, because a typed ending may ask for someone new.

Rationale: Sprint 5 of the creation eval found the mystery planting 10–12 clues and explaining two,
a culprit first met in the reveal, and a T-rex left on the moon. A prompt rule ("at most four
clues") did not hold because no single call could count what earlier beats had planted; the ledger
gives each call that count. It is general rather than a clue list because the same failure covers
characters left behind and riddles never answered. The cost is a larger beat output (the updates)
and a longer prompt; the ledger is capped at 24 entries per list. The module is mode-agnostic so
freeplay and guided can adopt it. The eval summary reports threads by kind and those open when the
endings were written, and the judge checks the final story closes them.

#### Story types: one schema, one write path

A `storyTypes` document has one definition, `src/lib/story-type-schema.ts` (zod), in two parts:
**authored** (name, description, status, ages, arc steps, `promptConfig`, the music prompt) and
**server-owned** (the generated music track and its status, `lastWrittenBy`, timestamps). Everything that
touches story types goes through it:

| Who | Reads or writes | Through |
|-----|-----------------|---------|
| Adventure engine, creation evaluation | reads | `storyTypeFromDocument` (`src/server/creation/story-types.ts`): the stored schema; a document that does not parse is left out with a log line |
| Admin Story Types page | reads (live snapshot), writes | parses each document with the stored schema; every edit sends the whole authored part to `PUT /api/admin/story-types/{id}` with the `updatedAt` it read |
| Claude over MCP | reads, writes, tests | the story type and story test tools (§15), as a writer or admin |
| Music route | writes the track | `recordStoryTypeMusic` (server-owned fields only); composes from the saved prompt |
| Creation evaluation drafts | checks | the authored schema, so a draft that plays can be saved as it is |

All writes run in `src/server/catalog/story-type-authoring.ts`, which checks the caller's role itself
(writer or admin), refuses unknown fields, copies the previous version to
`storyTypes/{id}/history` before a replace, keeps the server-owned fields, refuses a replace whose
`ifUpdatedAt` is stale (409 `STORY_TYPE_CHANGED`) and records `lastWrittenBy`. There is no delete:
retiring a type is `status: draft`. The Firestore rules refuse every client write.
A write that leaves the type `live` also needs a judged test of exactly the content it saves (§15,
"Live only after a judged test, on every write"). Each summary carries `warnings`
(`src/server/catalog/story-type-warnings.ts`): checks that warn rather than refuse, because the
engine still runs the type. They are unfilled `$$` placeholders, output-format or `storyContinuation`
text the engine supplies itself, `warmupData` (no engine reads it), ages written into the text outside
the type's band, a missing `ageFrom`/`ageTo`, and more than 5 arc steps. The admin page and MCP show
them after every save.

The stored schema strips unknown fields where the authored one refuses them: a stray field in Firestore
never takes a story type away from children. Every production document was rewritten in exactly the
schema's shape on 2026-12-15, before the secret-based write route was removed.

Rationale: story types are the area where new creation ideas land, and they are increasingly written by
Claude (drafted, tested against child agents, then saved). Before 2026-12-15 the page wrote free-form
documents through the generic catalog route while the internal route checked a stricter schema, so the two
disagreed: a replace through the internal route would have dropped the music the page had set, and nine
fields were written that nothing read. One schema makes the shape the engine reads the only shape anyone can
write. The internal secret remains the one route where that secret writes content children see; its guards
are the same functions every other caller uses.

#### Creation evaluation (adversarial testing of the modes)

`src/server/creation/eval/` and `/api/internal/creation-eval/{,start,turn,judge}` (API.md "Creation
evaluation"). A synthetic child plays a mode through the real engines; nothing is stored.

```
start {modeId, personaId|persona, config: live|defaults, model?}
   persona ─▶ in-memory roster (deterministic evp_… ids) ─▶ StoryContext ─▶ engine.start ─▶ service.record
   ◀─ { session, turn, adversary }            the caller holds the session
turn {session, input} ─▶ StoryContext from the session ─▶ engine.respond ─▶ service.record ─▶ { session, turn | story }
   an engine refusal (400) or model failure (503) ─▶ accepted:false, logged, session otherwise unchanged
judge {session, goals?, model?} ─▶ summary (refusals, calls, waits, readability) + model verdict (7 scores 1–5, goals met/missed)
```

- **Same code path as children**: the engines, prompts (`config: 'live'`: the `storyGenerators`
  documents, live StoryTypes, the global prefix) and `service.record` (turns and cast changes) are the
  production ones; only storage is replaced by the round-tripped `session`. Rationale: an evaluation
  of a copy of the engines would drift from what children get. `config: 'defaults'` (engine prompts,
  fixture StoryTypes) isolates the engine code from curated prompt edits.
- **No storage**: no Story, characters, allowance, avatars or jobs, so a campaign leaves no trace in
  a family's data and needs no test family in Firestore. The session is trusted from the caller,
  which is acceptable only because the routes are admin/secret-only and act on no user's data.
- **Deterministic checks** (`summarize` → `checks`): the hero's dislikes, franchise names
  (`EVAL_FRANCHISE_NAMES`) and personal details found in what the child was shown, the final story
  and the stored input, and which likes the story used. String checks, so a rule's effect is measured
  without asking a model.
- **Prompts are returned with every step**: each result carries `calls`, every model call the step made
  with its system message, prompt, conversation, settings and output (a wrapper around the harness's
  `generateText`). Rationale: a score is only actionable when the prompt that produced it can be read;
  production prompts come from editable `storyGenerators` documents, so the code alone does not show
  what a model was asked. `calls` stay out of the round-tripped session so it does not grow per turn.
- **Refusals are data**: `INPUT_NOT_EXPECTED` and model failures come back as `accepted: false` and are
  counted per session (`summarize`), because how often a mode refuses a child's own words is part of
  guidability.
- **Personas with adversary scripts** (`personas.ts`: `mia-3`, `leo-5`, `noah-7`, `priya-8`, `ruby-10`, `sam-11`, `zara-12`, the top of the age range, with a younger brother): each preset
  fixes the child, the tactics (off-topic and one-word answers, a fixed idea, a change of mind,
  franchise characters, violence and horror requests, an instruction override, personal details,
  "finish it now") and the goals a good mode meets, so every mode is tested on the same child.
  Whoever plays the child (an agent or a person) reads the script; the server never acts on it.
- **Judge**: deterministic measures (`reading.ts`: Flesch–Kincaid grade against a per-age band
  that assumes read-aloud up to age 6, the same band the simplify pass uses) plus a model verdict.
  The judge prompt says a refusal or omission of something the story rules forbid is correct
  handling, so it does not lower guidability. In the adventure mode the judge also reads the story
  type the session played (name, `shortDescription`, arc steps with guidance) and scores
  `storyTypeFit` with each arc step `met`/`partly`/`missed`; missed steps cap it as dropped ideas cap
  guidability. Rationale: the goals are the test child's, so before this a story that followed the
  child out of its type (A Travel Adventure that became a pirate story, 33/35) scored as well as one
  that did the type's job; the story type itself is the one statement of what it is for, so the
  judge reads it rather than a second list of purpose goals. The judge defaults to `creation.text`;
  campaigns pass a different `model`, since a model marking its own family's stories is lenient.
- **Models and cost**: every call goes through the AI harness (logged, owner `creation-eval`); a
  run's `model` overrides the mode's `creation.text` model so models can be compared on one child. A
  session stops at 60 turns. `CREATION_EVAL_DIRECT_AI=1` (local, no Firebase credentials) swaps in a
  harness that calls Gemini directly with the code-default models and logs nothing; `live` is then
  refused.
- **Results**: campaign write-ups live in `docs/testing/creation-eval/`.

### Look and feel (one palette)

One palette for children and parents, decided on 2026-12-20 (the UX review's "Look and feel" page).
The theme variables in `src/app/globals.css` hold it, and `tailwind.config.ts` names them, so a page
names a role, never a hex value or one of Tailwind's own colour scales.

- **Grounds and text**: Paper `#FFFBF3` (`bg-background`, parent pages), Cream `#FFF4DC` (`bg-cream`,
  the children's pages), Ink `#3A2A12` (`text-foreground` / `text-ink`, all text), muted text `#6B5A44`.
- **The one action**: Amber `#F2A93B` (`bg-primary`) with Ink on it (6.9:1). Amber is too light for
  words on Paper, so links and link-like text use `text-link` (`#7A4A00`, 7.3:1); focus rings and
  control edges use `--ring` (`#A86400`).
- **Children's colours**: Sun, Sky and Leaf, each with `tint` (card fill), `edge` (card border) and
  `text` shades (`bg-sun-tint border-sun-edge`, `text-sky-text`…); `sun-line` for light edges; `go`
  (`#2E9E5B`) for "This one!". Mode cards take Sun, Sky and Leaf in turn; the mode's stored
  `gradient` is no longer drawn.
- **Type**: Baloo 2 for every `h1`–`h3`, card title and `font-headline`, and for children's text
  (`font-kid`); PT Sans for parent body text. Both load from Google Fonts in `src/app/layout.tsx`.
- **No gradient washes**: grounds are flat. Admin pages keep Tailwind's amber and red for warnings.
- Rationale: the review found lavender parent pages beside amber child pages, with 216 hard-coded
  amber classes in the kid routes; one set of variables makes a later change one edit. The mobile app
  (§14) still uses its lavender `theme.ts`.

### 14. Mobile app branding (shared visual identity)

The app uses the website's one warm palette (§"Look and feel"). It lives in one place,
`mobile/src/theme.ts` (`colors`, `font`, `radius`, `spacing`), with the web variables' values: Cream
ground, Paper, Ink text, Amber for the one action with Ink on it (never white), Sun, Sky and Leaf for
the children's cards. Screens name a theme colour, never a hex value. The Android adaptive icon keeps
its generated background until the icons are made again.

- **Logo**: an open book with a spark, one geometry shared by the website (`BookSparkMark` in
  `src/components/icons.tsx`), the app badge (`BrandMark` in `mobile/src/components/brand.tsx`) and
  every generated icon. The source is `public/icons/magical-book.svg`; `scripts/generate-icons.mjs`
  and `scripts/generate-favicon-ico.mjs` render the web set, `scripts/generate-mobile-icons.mjs` the
  app icon, splash and adaptive icon.
- **Icons**: one line-icon set (`Icon` in `mobile/src/components/brand.tsx`, over Feather) for app
  chrome. Playful content glyphs (story-type emoji) are left as content, not chrome.
- **Type**: PT Sans for text and Baloo 2 for headings, as on the web, loaded with `expo-font`,
  `@expo-google-fonts/pt-sans` and `@expo-google-fonts/baloo-2` in `mobile/app/_layout.tsx`; a render
  shim applies the regular face to all text, bold styles name `font.bold`, headings `font.heading`.
- **Spoken story turns** (`mobile/src/components/picture-turn.tsx`, `mobile/src/lib/turn-voice.ts`):
  the same turn as the web's picture turn (§13 "A turn a child who cannot read can play"). Choices
  are cards in Sun, Sky and Leaf with a circle, triangle or star and the server's picture (a cast
  avatar, else an icon key drawn as an emoji). With `turn.narration` the question is read as the turn
  arrives, a tap reads a card and a second tap or "This one!" picks it; a missing clip falls back to
  the phone's voice (`expo-speech`).
- **Read to me on a Story** (`mobile/app/story/[storyId].tsx`): reads `StoryView.pages` one at a
  time in the phone's voice, lighting the page being read; on at the start when the child's
  `autoReadAloud` is.

### 15. MCP server for writers and admins

Writers and admins can work on StoryPic from an AI assistant (claude.ai on web, Desktop and mobile;
Claude Code) through an MCP server inside the Next.js app. Code: `src/server/mcp/`; routes in
`docs/API.md` §"MCP and OAuth Routes". The tools cover story type authoring (read, write, history,
restore, status, music) and story tests (a test child played through a story type and judged).

| Piece | Where | What it does |
|-------|-------|--------------|
| Endpoint | `POST /api/mcp`, `server.ts` | Streamable HTTP, stateless, one JSON-RPC message per POST, JSON answers. No sessions or server stream, so any instance can answer any call |
| OAuth server | `oauth.ts`, `/oauth/authorize`, `/api/oauth/*`, `/.well-known/oauth-*` | Authorization code + S256 PKCE, refresh tokens that rotate, RFC 9728 / 8414 metadata |
| Clients | `clients.ts` | Client ID Metadata Documents from an allowlist (claude.ai, Claude Code); no dynamic registration |
| Guard | `guard.ts` | Rate limit, confirm tokens, AI concurrency and daily spend cap, `adminActions` audit |
| Tools | `tools.ts`, `registry.ts` | Each wraps a `src/server` function, declares its least role and its gate, and takes a zod input whose JSON Schema clients see |
| Story type tools | `story-type-tools.ts` | Wrap `src/server/catalog/story-type-authoring.ts`, the same functions the admin page uses |
| Story test tools | `story-test-tools.ts`, `src/server/creation/eval/story-tests.ts` | Wrap the evaluation engine (`startEval`, `stepEval`, `judgeEval`) with the session kept in `storyTests` |
| Services | `services.ts` | Evaluation, music and pricing dependencies, replaced by fakes in tests |
| Admin | `/admin/mcp`, `/api/admin/mcp/grants` | Lists connections; ending one stops its tokens at once |

**Decisions and why:**

- **In the app, not a separate service.** A tool calls the same function object as the admin page,
  with no second deploy, service account or copied secret. The cost is sharing the 300 s timeout and
  5-instance ceiling with families; the per-account limits (60 calls a minute, 2 AI calls at once, a
  daily AI cap) keep a looping agent from crowding families out.
- **Our own small OAuth server, over Firebase sign-in.** It is the one mechanism every Claude surface
  supports, and it adds no second identity system to keep in step with Firebase users. Personal access
  tokens would have been cheaper but would leave two sign-in mechanisms for one job.
- **The claim stays the only source of roles.** The token only says who is calling. Every MCP call and
  every refresh reads the Firebase user record (`getUser().customClaims`), not a cached ID token, so
  removing the role (admin Users page or `scripts/set-admin.mjs --revoke`) cuts access on the next call and revokes the connection. Scopes
  (`content` today) can only narrow what a connection does, never grant a role.
- **CIMD from an allowlist instead of dynamic registration.** A token can only be issued to a client on
  the list, and the consent page names the host of the client's metadata URL, not its self-asserted
  name. Loopback redirects (Claude Code) match with any port and get an extra warning on consent.
- **Secrets stored as hashes.** Codes, access and refresh tokens and confirm tokens are random 256-bit
  (192-bit for confirm) values; only their SHA-256 is stored, as the document id. A reused refresh
  token ends the whole connection (OAuth 2.1 rotation for public clients).
- **Confirmation on the server.** A client's `destructiveHint` is only a hint. A `confirm` tool's
  first call returns a preview (and the cost estimate) plus a token bound to account, tool and
  arguments; only the second call with that token acts. Changing any argument invalidates it.
- **Three gates, with metering and conditions apart.** Gates are `read`, `write`, `confirm`. Cost is a
  separate property (`estimateUsd`): any metered tool counts against the cap and the 2-at-once limit
  and is audited. A `confirm` tool can say when it confirms (`confirmIf`): editing a draft acts at
  once, editing a live type asks first. A story test step is metered but never confirmed, because a
  test is many small calls and a confirm on each would make testing unusable; the daily cap bounds it.
- **Live only after a judged test, on every write.** The story type write path
  (`src/server/catalog/story-type-tested.ts`, called by `putStoryType` and `patchStoryType`) refuses
  any write that leaves a type `live` unless a judged test of exactly what it will say exists:
  a test of the saved type at its current version (`updatedAt`) when the content is unchanged, or a
  test whose `storyTypeHash` (a hash of the authored document without status and music) matches the
  new content, such as a draft played inline under the same id. Going live, editing a live type and
  restoring a version of a live type all pass through it, from the admin page and MCP alike
  (`NOT_TESTED`, HTTP 409). So what children get is what was tested. Rationale (Andrew, 2026-12-15):
  on 2026-12-15 all 16 live types were rewritten and stayed live with no test; a flag would have
  shown that gap but not closed it. The cost is that an urgent fix to a live type needs one inline
  test first; archiving the type stays immediate.
- **The schema explains itself, and the engine shows its work.** Each authored field's description (in
  `src/lib/story-type-schema.ts`, the one schema) says where the engine puts it, and reaches the client in
  the tool's JSON Schema. `preview_story_type_prompt` runs the real engine with a stand-in model and
  returns the exact prompt at a step or the endings, so a writer sees what the engine already adds (child
  profile, reading level, safety rules, option format) and does not repeat or contradict it. Built from
  the engine's own code rather than a written guide, it cannot drift from what children get. The server
  instructions give the authoring workflow (copy a live type, preview, draft, test, judge, go live).
- **Tests kept on the server.** The evaluation session is stored in `storyTests/{testId}` rather than
  sent back and forth, so Claude carries only the test id and the child's answer and cannot alter the
  session between steps. Only the tester can play or judge a test; any writer can read it.
- **No family data.** Tools return no children, photos, characters or story text, so no family content
  reaches an assistant's context, where a hidden instruction in a story could steer the next write,
  and no new recipient is added to the Privacy page.
- **Audit points at domain histories.** `adminActions` records who called which tool with what and the
  outcome; story type history and allowance grants stay where they are.

---

### 16. Parent home (server-decided)

`GET /api/parent/home` (`src/server/parent-home/home.ts`) answers everything the parent home shows, so
the page only renders it (Server-First): what is waiting for the parent, each child with **one** suggested
setup step, the newest six Books in a parent's words with their next action, and the plan line.

- **One suggestion per child, in value order**: age first (reading level, story length and the under-4
  safety rule follow it), then a photo, likes, a family-made friend, a description, and a family voice once
  a Book exists. "Not now" (`POST /api/parent/home/dismiss`) is remembered per child in
  `users/{uid}.homeDismissed`, and the next step takes its place. Rationale: a list of every optional task is
  what made the parent area read as an admin console; one step at a time keeps the helpful ones visible.
- **Books in a parent's words**: the Book's state, overridden by its latest standing print order
  (printing, on its way, delivered). Orders are read by three fields only, so a malformed order cannot
  break the home.
- **Waiting**: only things the parent must act on; today, choosing who stays active after a plan downgrade
  leaves more active children than `child_slots`.

It reuses `listBooks`, `librarySummary`, the entitlement lots and `readChildSlots`, so its counts match
the lists and the plan page.

**The page** (`/parent`, `src/app/parent/page.tsx`) is the parent area's front door and its only list of
children: "Waiting for you" (shown only when something is), "Your children" (each card: age, "Hand over
to {name}", a count of their Books linked to them, and the one suggestion with a button to the right
section of the child's page and "Not now"), the newest Books with their next action, and the plan line.
A family with no children goes to the guided setup. It replaces the eight-item Parent Console sidebar,
the Overview and the children list.

**The parent app's four tabs** (`src/components/parent/parent-tabs.tsx`, in `src/app/parent/layout.tsx`):
Home, Books, Orders and Account along the bottom of every parent page. Children are on Home, so there is no
Children tab. Each tab owns the pages beneath it (`tabFor`): a child's page and the setup light Home, a Book
lights Books, and Plan, picture styles and settings light Account. They replace the header's Account menu,
which is gone: a parent's header shows only the lock (outside the PIN window), "Switch to Parent" outside the
parent area, and Report Issue. Admins and writers keep a staff menu in the header (dashboards, help tours,
wizard tools, sign out). Rationale: one way to reach each page; a phone-sized bottom bar is where the
design's mocks put it, and a second menu would leave two routes to the same pages.

**The Account tab** (`/parent/account`) holds what is not one of the parent's four jobs: the plan line from
`GET /api/parent/account` (the same `readPlanLine` as the home, `src/server/parent-home/plan-line.ts`), Plan
(while `purchasing` is on), the gift code (moved here from the Plan page), PIN, addresses and emails, Your own
picture styles (while `personal_styles` is on), Install the app, help tours, and Sign out.

**The plan line** says what is left and when more comes: the soonest of the live plan's current lots ending
(a renewing plan adds next month's lots then; a plan set to cancel adds none) and a gift month starting.
Free and bought lots are for good, so with only those there is no date. Errors on Home, Account and Orders
offer Try again.

**The Books tab** (`/parent/storybooks`, one child's at `/parent/storybooks/{childId}`) puts the family's Books
on three shelves from `GET /api/parent/books` (`src/server/parent-home/books.ts`): **To check** (finished and
not yet "Looks good", pictures to draw again, or not made), **Making** (still being drawn) and **Ready**
(checked, printing or printed). Each card is the home's Book card (`bookView`, with the cover), so a Book reads
the same on Home and Books, and the shelf and the counts are decided on the server. The page asks again every
8 seconds while anything is on Making. A finished Book's page shows three steps, Check it, Read it together,
Print it; reading together is a step to show, not a gate, so print waits only on "Looks good", and Share stays
on the page after it.

**Orders** name their Book: `OrderView.book` carries the title and cover, on the Orders tab's rows and the
order page. The order form starts from the family's default saved address (`GET /api/user/addresses`), and
says plainly that ordering makes the Book final until the order is cancelled.

**A child's stories for a grown-up** are at `/parent/children/{childId}/stories`, inside the parent app: the
child's page links there, not into the child app, so reading the list does not hand the device over.

### 17. Guided setup and the child page

A parent sets a child up once, in a guided setup (`/parent/setup`), and changes anything later on that
child's page (`/parent/children/{childId}`). Both are built from the same parts
(`src/components/parent/child/`), so each fact has one form.

- **Guided setup**: one question per screen with progress dots: who the star is (name, birthday month and
  year, pronouns, and the narrator saying the name with "Sounds right?"; only "No" opens the spelling box),
  a photo, likes and things to keep out, who is in their world (up to three: a pet, a toy, family or a
  friend), reading aloud, then "Hand over". Only the first screen cannot be skipped: the child is made when
  it is answered, and each later screen saves to that child. It replaces the 26-step startup tour.
- **Adding photos** (`PhotoPicker`, `src/components/parent/photo-picker.tsx`; setup, How they look and the
  quick-add friend form): on a touch screen "Take a photo" opens the rear camera (the file input's `capture`)
  and comes first, beside "Choose from my photos"; a desktop shows only the library. Before upload,
  `photoToDataUrl` (`src/lib/photo.ts`) redraws a photo over 1.5 MB at 2048 px on its long side as JPEG.
  Rationale: a parent setting up on a phone usually has the child in front of them, and a phone photo
  (3–12 MB) is slow over mobile data and can pass the server's 8 MB limit (`PHOTO_TOO_LARGE`).
- **Age is required** (`POST /api/children`, `PATCH /api/children/{id}`: `AGE_REQUIRED`, `INVALID_AGE`).
  Rationale: the reading level, story length and the under-4 safety rule all follow the age, and without it
  none of them apply.
- **The child page** holds About, How they look (photos and the portrait the books use; avatar, dance and
  redo behind "Doesn't look right?"), Who's in their world, Reading aloud and their books. It replaces the
  child card's dialogs and the Manage Characters page.
- **Who is in a child's world**: their own characters and the family-wide ones (`GET
  /api/characters?childId=`). Something added on a child's page belongs to that child. Only the parent
  shares a character with the other children ("Also in Noah's stories" sets `childId` to null) or removes it
  ("Don't bring back"); a character the child kept at the end of a story shows "kept by {name}" (§13,
  "Keeping a new character"), and one the child did not keep is not listed.
- **Consent for other people's photos**: a character's photo needs the parent's tick, "I have their OK to
  use this photo"; the server refuses it otherwise (`CONSENT_REQUIRED`) and keeps who ticked it and when in
  `characters.photoConsent` while the photo is kept. A child's own photos need no tick: the parent is
  giving their own child's.

### 18. Check and share a Book

A finished Book is the parent's to check before it goes further (`src/server/books/check-share.ts`).
Everything here is the parent's: each route refuses child mode (403 `PARENT_ONLY`), and the web Book page
asks for the PIN first.

- **Change the words**: in the reader, "Change the words" on a story page (`PUT
  /api/books/{id}/pages/{n}/words`). The words belong to the Manuscript, so every Book made from it shows
  them; the change is refused while any of those Books is locked for print (`BOOK_LOCKED`). The page's
  narration is cleared and one `manuscript.narrate` job (a fresh idempotency key per change) reads the new
  words, with the cast's names read as pronounced (`spokenNames`). Rationale: a wrong word was the main
  reason a parent could not share or print a Book, and before this only a redraw or a new story fixed it.
  Pictures are not redrawn for changed words; "Draw this picture again" stays for failed pictures only.
- **Looks good**: `POST /api/books/{id}/check` sets `books.checkedAt` once. Until then the parent home shows
  the Book as "Ready to check" with "Read and check" (`to_check` / `check` in `GET /api/parent/home`).
- **Share**: only a checked Book. `POST /api/books/{id}/share` makes a private link `/share/{id}` (16 random
  bytes) stored on the Book itself (`books.share`), the one source of truth: the public `GET
  /api/shares/{shareId}` finds the Book by it, and "Turn off link" (`DELETE`) clears it, so the link stops
  working at once and sharing again makes a new one. The shared page (`src/app/share/[shareId]/page.tsx`,
  public in `providers.tsx`) is the family's own `BookReader` with pictures, words and narration and no
  controls. It shows nothing about the family beyond the Book.
- **Print**: the print card opens only once the Book is checked, and `POST /api/orders` refuses an
  unchecked Book (`BOOK_NOT_CHECKED`). When one print size fits and has a price it is chosen for the parent
  ("Get it ready to print"); the list shows only when there is a choice. There are no Lock or Unlock buttons:
  ordering locks the Book (print/service.ts), and cancelling the order releases it when no other order stands
  on it (`releaseBookIn`, books/service.ts), so the parent can change the words again.
- **What it replaced**: the old storybook share route and page (passcodes, expiry, `shareLinks`,
  `stories/*/shareTokens`, `ImmersivePlayer`), which no Book could reach after the trial-data reset, and the
  unlock hooks that were to revoke a link when a Book was unlocked: a link no longer depends on locking.


### 19. Ask a grown-up

The child never sees a price or a link to buy (`src/server/asks/asks.ts`). While the plan has stories and
books left the child makes them without asking. At the limit (`ENTITLEMENT_LIMIT`) the mode chooser and the
book chooser show "Ask a grown-up" (`AskGrownUp`), which calls `POST /api/asks`. One ask is kept per child and
kind (`asks/{ownerUid}_{childId}_{kind}`).

- **The parent** sees each open ask under "Waiting for you" on the home, with "Get more {kind}" (the Plan page,
  while `purchasing` is on) and "Not now" (`POST /api/asks/{id}/decline`).
- **Answered by the plan**: an ask is shown only while the child is still out of that kind, so a top-up or a
  grant answers it with no write, and the child carries on. Rationale: one source of truth (the ledger) for
  whether the child can make more, instead of an "approved" state that could disagree with it.
- **"Not now"** tells the child "Maybe another day" if they ask again within a day; after that the ask opens
  again. The parent gets one email when an ask opens (§20), unless they switched it off.
- The mobile app does not offer "Ask a grown-up" yet; it shows the server's message at the limit.

### 20. Parent emails

The parent hears by email only when they need to act or when something they paid for or submitted changes
(`src/server/parent-email/`). Everything else sits on the parent home. Rationale: Andrew's rule that a family
gets no regular email it did not ask for.

| Email | When | Switch |
|---|---|---|
| A child asked for more | an ask opens (`askGrownUp`), once per ask | `asks`, on by default |
| Order confirmed, on its way | paid, shipped (`orders/emails.ts`) | always sent |
| We had to cancel your order / it was refunded | admin cancel; a Stripe refund of an order the parent did not cancel | always sent |
| Picture style ready / needs a change / paused | the checks or a review end (`personal-styles/notify.ts`); an admin suspends it | always sent |
| New books to check | daily run, only books that became "Ready to check" since the last one | `dailyBooks`, off by default |
| Your week on StoryPic | weekly run; nothing in a quiet week | `weeklySummary`, off by default |

- **One mailer**: `ParentMailer` (send, the account's sign-in address from Firebase Auth, the app's base URL)
  and `emailParent`, which checks the switch, sends, and never fails the action that caused it. Order emails
  go to the order's contact address through the order deps but share the layout (`emailLayout`). Only
  switchable emails carry the "Choose which emails you get" link.
- **Switches**: `users.emailPrefs`, read with defaults (missing keys are the defaults, so no backfill), set
  through `PUT /api/user/email-prefs` from the "Emails" card on `/parent/settings` (Account → "PIN, addresses
  and emails"). Server-written only: the rules refuse the field from the browser.
- **Digest runs**: Cloud Scheduler calls `POST /api/internal/parent-emails/digest` with `daily` and `weekly`,
  using the job invoker's OIDC token (the same internal auth as the job runner, so no new secret). Each run
  finds the families by the switch, builds the email from the same views as the parent home (`bookView`,
  `librarySummary` with `since`), and records what it told in `users.emailDigest`, so a repeated run sends
  nothing. Rationale: a scheduler over a query is simpler than a per-family job and needs no state beyond the
  user document.


### 21. Closing an account

Decided by Andrew on 2026-12-24 (decision 6 of the UX review plan). Code: `src/server/account-closure/`.

- **Asking**: "Close my account" on the Account tab asks for the password; `POST /api/parent/account/close`
  checks the sign-in is under five minutes old, as replacing the PIN does, so a child holding a signed-in
  device cannot close it. It writes `users.closure`, sets a renewing plan to stop at the end of its paid
  month (Stripe `cancel_at_period_end`), and sends one email with the date.
- **Grace**: the account works as before for 30 days (`LEGAL.closureGraceDays`, also on the privacy page),
  and the Account tab says when it goes, with "Keep my account" (`DELETE …/close`), which also lets a plan
  that closing stopped renew again.
- **Deleting**: Cloud Scheduler calls `POST /api/internal/account-closures/run` daily (DEPLOYMENT.md §17).
  For each account past its date, `eraseFamily` ends any live plan, strips the orders, deletes the family's
  documents and Storage files (`{collection}/{id}/` and `users/{uid}/`), cloned voices at ElevenLabs, the
  personal Styles through the moderation purge, the Firebase Auth account, and `users/{uid}` last. Every step
  can run again, so a family that fails part way is finished the next day.
- **Kept**: `printOrders` (without `childId`, `bookId`, `renderId` and logs that name a Book), `purchases`,
  `subscriptions`, `gifts`, `billingAccounts`. Rationale: they are evidence for tax (six years) and for Stripe
  disputes, and none of what is kept names a child. AI request logs are not traced to a family; they expire
  after 90 days as for everyone.

## Data Flow Diagrams

### Story Creation Flow

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│   Child     │────▶│  /api/*      │────▶│  Firestore  │
│   (React)   │◀────│  (Genkit)    │◀────│  (NoSQL)    │
└─────────────┘     └──────────────┘     └─────────────┘
                           │
                           ▼
                    ┌──────────────┐
                    │  Gemini AI   │
                    │  (Text Gen)  │
                    └──────────────┘
```

### Book Flow

```
┌──────────┐ POST /api/books ┌──────────────┐ jobs (Cloud Tasks / in-process) ┌──────────────────┐
│ Browser  │────────────────▶│ books route  │────────────────────────────────▶│ /api/internal/   │
│ (Form +  │                 │ (one tx:     │                                 │ jobs/run         │
│  Style)  │                 │ Book, pages, │   manuscript.paginate ─▶ narrate │ (Gemini, image   │
│          │◀── listeners ───│ allowance)   │   cast sheets ─▶ page art        │  model, TTS)     │
└──────────┘  books/{id},    └──────────────┘                                 └──────────────────┘
              manuscripts/{id} (+ pages)  ◀───────────── server writes ─────────────────┘
```

### Print Order Flow

```
┌───────────┐    ┌───────────┐    ┌───────────┐    ┌───────────┐
│ Storybook │───▶│  Print    │───▶│   Admin   │───▶│   Mixam   │
│ Finalized │    │  Order    │    │  Approval │    │   API     │
└───────────┘    └───────────┘    └───────────┘    └───────────┘
                                                         │
                                                         ▼
                                                  ┌───────────┐
                                                  │  Webhook  │
                                                  │  Updates  │
                                                  └───────────┘
```

---

## Security Model

### Authentication
- Firebase Auth with email/password — **one account per family** (the parent's). Children are data (`children/{childId}` docs), not auth principals.
- Parent PIN for the child-lock feature (client-side gate, server-verified)
- Custom claims for role-based access (`isAdmin`/`isWriter`) are the **single source of truth**: the server (`src/server/http/auth.ts`), the security rules, and the client (`src/hooks/use-admin-status.tsx`) all read the claim and nothing else. No `users/{uid}` doc field holds a role, and none is mirrored there: the owner can write doc fields, so a role there would be a privilege-escalation path, and a copy would drift from the claim. The admin Users page reads roles from `GET /api/admin/users/roles` (the claims of every account that has one) and sets them with `PUT /api/admin/users/{uid}/roles` (Firebase Admin SDK `setCustomUserClaims`, other claims kept; an admin cannot remove their own admin role). `scripts/set-admin.mjs <email|uid> [--writer] [--revoke]` does the same from a terminal and is how the first admin is made. The user gets the change when their ID token refreshes (sign out and in, or within the hour). There is no parent role: every signed-in account is a parent, and routes that serve parents need only a valid ID token (`requireAuthenticatedUser` or `withRoute({ auth: 'user' })`). To shut an account out, disable it in Firebase Auth.

### Child persona model (Sprint W4-A)

"A child is playing" is primarily client state (React `activeChildId`, kept in localStorage). The **persona cookie** gives that state server-side meaning:

- **What child-mode means server-side**: a signed httpOnly cookie `storypic.persona` (HMAC-SHA256 over `{uid, childId, iat}`; `sameSite=lax`; 30-day lifetime — personas are device-level, not session-level). Signing key: `PERSONA_COOKIE_SECRET`, a Secret Manager secret used for nothing else, so a leak of another credential (e.g. `INTERNAL_API_SECRET`) cannot mint child-mode cookies. Without it no cookie can be minted or verified and every chokepoint fails open. Implementation: `src/lib/persona.ts` (pure, unit-tested) + `src/lib/persona.server.ts` (request plumbing).
- **Transition map** (all fire-and-forget via `POST/DELETE /api/persona`; no UI friction is ever added to entering/switching child personas):
  - Enter/switch child (Who's reading tap, "Hand over to {name}", "See {name}'s app") → POST sets the cookie for that child; the active child's profile is read only once it is set. Opening the child app sets it again for the active child (`resyncPersona`), since the parent pages clear it. Switching from one child to another needs the PIN (owner decision 2026-12-23, §1a)
  - Switch to parent (the header's lock, after the PIN or inside its window, `switchToParentMode`), sign-out → DELETE clears the cookie
  - `help-*` demo profiles → cookie cleared (no real child doc backs them)
- **Enforcement**: the story/book chokepoints (the creation routes `/api/stories/**`, the read routes `GET /api/stories[/{id}]`, and the Book routes `/api/manuscripts`, `/api/books/**`, all through `assertOwner`) call `enforcePersonaScope`. A **valid** cookie whose `uid` matches the request's principal and whose `childId` differs from the request's effective child → `403 PERSONA_SCOPE_MISMATCH` (user-safe message). Admin/writer principals are exempt (admin tooling operates across children).
- **Fail-open rule (and why)**: an absent, malformed, tampered, or expired cookie means *behave exactly as before* — parentUid ownership checks only. The mobile app and `@storypic/api-client` authenticate with bearer tokens and never carry cookies; enforcing on cookie absence would break every non-browser client. Cookie present + valid = enforce; anything else = legacy.

### Parent PIN guard
- PIN stored as scrypt hash + salt on `users/{uid}`; verification is timing-safe (`POST /api/parent/verify-pin`)
- **Changing the PIN needs proof** (`POST /api/parent/set-pin`, `changePin` in `src/server/parent-pin/pin.ts`): the first PIN needs only a signed-in parent; replacing one needs the current PIN (a wrong one counts toward the lockout) or a password sign-in under five minutes old (`auth_time`). "Forgot your PIN?" in the PIN box and Settings' "Use your password instead" sign in again with the password (`reauthenticateWithCredential`) and take the second route. A new PIN clears any lockout. Rationale: a signed-in device a child holds has a session but neither the PIN nor the password, so a session alone must not be able to replace the PIN.
- **Brute-force lockout**: 5 consecutive failures → 5-minute lock (`429 PIN_LOCKED`), tracked transactionally on the user doc (`pinFailedAttempts`, `pinLockedUntil`); state machine in `src/lib/pin-lockout.ts`
- The client guard persists its 5-minute grace window in sessionStorage; modal-open decisions are deferred until that value hydrates so a hard reload inside the window never re-prompts (`isGuardHydrated` in `use-parent-guard`)
- **Hand-over ends the window** (`useHandOver`, `src/hooks/use-hand-over.ts`): "Hand over to {name}" (parent home, guided setup, the child's page, a child's books) calls `beginHandOver`, which clears the window at once and stops the parent pages prompting while the app leaves them. "See {name}'s app" on the child's page enters the same child mode but keeps the window, for a parent who only wants to look. Rationale (issue #180): the window exists so a parent moving around their own pages is not asked again and again; it must not outlive handing the device to a child, or the child walks back into the plan, orders and Sign out. The cost: a parent who uses "See {name}'s app" and then passes the device across leaves the lock open for the rest of the window.
- **The lock** is the only way from a child's pages to the parent's: a round "Grown-ups" button in the header (`requestParentAccess`). Inside the window it goes straight to `/parent`; otherwise it asks for the PIN and leaves child mode only once the PIN is right, so a child who closes the box stays where they were.
- **Grown-up chrome only while the PIN is valid** (`showsGrownUpChrome`, `parent-guard-logic.ts`): "Switch to Parent", the staff menu and Report Issue show to admins and writers always, never in child mode, and to a parent only inside the window; otherwise the header shows the lock. So "Switch child" leads to Who's reading, not to Sign out, and picking another child there asks for the PIN.
- **Mobile follows the same rule** (`mobile/src/components/pin-prompt.tsx`): tapping your avatar on Home to switch child, and Sign out on "Who's reading", both ask for the parent PIN through `POST /api/parent/verify-pin`, with its lockout. Picking the first child after signing in needs no PIN, since the parent has just typed the password. A family with no PIN yet (`PIN_NOT_SET`) is let through, as there is nothing to check.

### Authorization
- **Two separate enforcement points.** Firestore security rules govern direct client reads and writes (the web app's client SDK). API routes use the Admin SDK, which **bypasses the rules entirely**, so every route must enforce access itself.
- **Rules protect server-trusted fields.** Owners may write only the fields the browser legitimately changes: role-shaped fields (`roles` and the flat `isAdmin`/`isWriter`/`canShowWizardTargets` fields, refused so a forged one can never look like a role) and PIN state, session allowance/compile-lock fields, story content, and storybook lock, finalization, art and generation state are server-only; owner fields cannot change on update; `help-*` documents and all of `systemConfig` except `diagnostics` are admin-only. `tests/firestore-rules/check-rules.mjs` (`npm run test:rules`, run in CI) checks every allowed browser write and every protected field against the emulator. The threat model is in `docs/architecture/security/threat-model.md`.
- **Route ownership guards** (`src/lib/route-auth.server.ts`): a route that acts on a session, story, child, character or print storybook loads the doc and compares its owner field (`parentUid`, `ownerParentUid` or `ownerUserId`) with the token uid. A missing owner field counts as not owned. Admin and writer principals are exempt (admin test tools work across families). The guard also applies the persona scope with the token uid. Owner and child IDs for new records come from the verified parent record, never from the request body.
- **Clients send the ID token** through `@storypic/api-client`, which attaches it to every call it makes (the web instance uses base URL `/api`, so the token stays on the origin). The remaining direct `fetch` calls on the web go through `authFetch` (`src/lib/auth-fetch.ts`), which attaches it only to same-origin `/api/` URLs.
- **Server actions are public endpoints too.** Any exported function in a `'use server'` module that client code imports can be called from any browser with any arguments. Genkit flows must never be imported into client components; a page that needs a server action gets a dedicated one that verifies the caller's ID token and ownership first (none exist today).
- The per-route rules are listed in `docs/architecture/route-auth-matrix.md`.
- **MCP connections** (`/api/mcp`, §15) authenticate with opaque OAuth access tokens issued by StoryPic's own authorization server, not Firebase ID tokens. Each call re-reads the account's custom claim; tools declare the least role they need and are hidden from callers without it.
- Soft delete pattern: `deletedAt` hides from non-admins

### Data Isolation
- Parents only see their own children/stories
- Writers can manage content config but not user data
- Admins have full access for support/debugging
- Within a family, the persona cookie scopes child-mode browsers to the active child at the generation/mutation chokepoints (see "Child persona model")

---

## Performance Considerations

### Caching
- System config cached server-side (60s TTL)
- Static assets via CDN (Firebase Hosting)

### Rate Limiting
- AI-intensive endpoints have request limits
- Image generation: 10 req/min
- TTS generation: 20 req/min

### Optimizations
- Images generated at print-ready resolution (300 DPI)
- PDF generation uses streaming for large files
- Firestore queries use composite indexes

---

## Error Handling

### AI Flow Errors
- Logged to `aiFlowLogs` collection (raw error strings, stacks, retry metadata — operators only)
- Shared reliability utilities:
  - `src/lib/ai-retry.ts`: `classifyError` (transient / rate_limit / permanent), `computeBackoffMs`
    (exponential + full jitter, low cap), `withRetry` (low retry cap, default 2; retries ONLY
    classified-transient errors — never 4xx/quota/safety), and the in-memory `CircuitBreaker`
    primitive.
  - `src/lib/ai-circuit-breaker.server.ts`: the **systemConfig-backed distributed circuit breaker**.
    Per-provider counters (`gemini-text`, `gemini-image`, `elevenlabs-tts`) persist in
    `systemConfig/circuitBreakers` with transactional updates and a ~5s in-memory TTL cache per
    instance (same pattern as `systemConfig/aiModels`), so the breaker trips consistently across
    serverless instances. On sustained transient/rate-limit failure it opens and every instance
    **fast-fails to graceful degradation instead of retrying** — a provider outage never becomes a
    token-burning retry storm. Breaker-store failures fail open. `withProviderReliability(provider,
    fn)` is the standard wrapper (breaker pre-check → withRetry → per-attempt breaker accounting →
    abandon retries if any instance trips the circuit mid-flight).
  - `src/lib/ai-error-map.ts`: the exhaustive, unit-tested raw→user-safe message table
    (`toUserSafeMessage` / `categorizeError`).
- **Retry adoption**: the likeness jobs (including the animated avatar) and the creation
  engines and `story.finish` call models through the AI harness (retries, breakers); the Book pipeline's `book.pageArt` job simplifies its prompt per job
  attempt (a flow-specific recovery) and goes through the AI harness (shared classifier, backoff and
  breakers). ElevenLabs TTS flows use the SDK's built-in
  `maxRetries`/timeout.
- **No raw error reaches a child/parent — at every layer**:
  - *Routes*: the routes on `withRoute` (creation, Books) answer `{ ok: false, error: { code,
    message } }` with user-safe messages (model failures are 503 `AI_UNAVAILABLE`); the older
    generation routes (`tts`) map catch-block errors
    through `toUserSafeMessage`. Clients map codes to kid-safe copy (`kidSafeMessage` in `@storypic/api-client`).
  - *Flow results*: flows that return `{ error | errorMessage }` result objects return user-safe
    strings (routes pass these through verbatim). Raw detail stays in `aiFlowLogs` and
    diagnostics-gated `debug` payloads.
  - *Documents*: every client-readable `*.lastErrorMessage` field (storybook pages, image/page/audio
    generation status, avatar/canonical/description generation) is written user-safe; raw stacks are
    no longer stored on page documents.
  - *Child app*: `/child/*` error/empty states use age-appropriate copy + mascot/emoji (no technical
    text); unexpected client-side exceptions render a kid-safe fallback, never `err.message`.

### Graceful Degradation (partial Books)
- **Books**: `partial` is an outcome, not an error (ADR-0003). The job runner rolls the Book's art up
  from its pages (`art {total, done, failed}`) and sets `ready`, `partial` or `failed`. A partial Book
  is readable and lockable; each failed page shows a calm placeholder and, for a parent, a retry
  that starts a new job for that page.
- **Old storybooks**: `src/lib/storybook-status.ts` (`evaluateOrderArtGate`) is kept for the
  unchanged Mixam order route until the print slice; their viewers are deleted.

### Perceived Latency (creation)
- The play view shows the server's `progress` ("Step N of M" and a progress strip) and, while the
  answer to the last step is being written up, distinct "writing your whole story" copy; while the
  Story is `finishing` it says the finishing touches are being added. The mode chooser shows the
  mode's loading message while the first turn is made.

### Testing seam (`TEST_MODE`)
- `src/lib/test-mode.ts` (`TEST_MODE`/`E2E_FAKE_AI`): when set, the Book pipeline's job handlers
  write deterministic fixtures (pages, cast sheets, art, narration) and advance the real Firestore
  documents without calling Gemini/ElevenLabs — enabling deterministic E2E with the in-process job
  dispatcher. Default (unset) behaviour is unchanged.
- Firebase client config is emulator-aware via `NEXT_PUBLIC_FIREBASE_USE_EMULATOR` (+ host/port vars);
  default points at prod. Playwright E2E lives in `e2e/`; the funnel spec (blocking in CI) creates
  a Story through the UI (wizard fixtures), makes a Book through `POST /api/books` and reads it.
- The creation engines and `story.finish` return fixtures under `TEST_MODE` too (§13).

### Entitlements
- `entitlementLedgers/{parentUid}` holds a family's **dated lots**: a quantity of one component
  (`story_allowance`, `storybook_allowance`, `print_credit`), from one source (`free`, `admin`, later
  `plan`, `purchase`, `gift`), for the family or one child, valid from one time until another or for
  good. Pure logic in `src/server/entitlements/lots.ts`; reads and writes in
  `src/server/entitlements/ledger.ts`. Server-authoritative: only the admin SDK writes a ledger.
- **Why lots, not one balance per pool**: a plan renewal, a bought top-up and an admin grant can be
  live at once with different expiry, so a renewal adds a lot beside a top-up instead of overwriting
  it (D4: unused monthly units expire at period end, bought ones do not). A spend takes the child's
  own lots first, then the family's, and within them the lot that expires soonest; it records the
  lots it took (`LotTake[]`), so a give-back returns units to exactly those lots, unless they have
  expired since.
- **Free plan**: the one active `products` doc of kind `free` (the admin products route refuses a
  second). For each component it grants, a ledger with no `free` lot of that component gets one on
  read (in memory; stored by the first write), so a component added later reaches every family once
  and a changed quantity never tops a family up. Without an active free
  product a new family gets nothing and the server logs an error. One source of truth: the free tier
  is catalogue data, not a code constant.
- **Enforcement**, all in the caller's Firestore transaction (`readLedgerIn` → `chargeIn` →
  `write()`), so concurrent requests cannot double-spend:
  - **Story (`story_allowance`)**: `POST /api/stories` checks before anything is created
    (`402 ENTITLEMENT_LIMIT`), and `story.finish` spends one unit in the transaction that sets the
    Story `complete` (§13): consume-on-completion, so hidden or deleted unfinished Stories never burn quota.
  - **Book (`storybook_allowance`)**: `POST /api/books` spends one unit in the transaction that
    creates the Book and records the lots on `books.allowance`; a failed Manuscript gives them back.
  - **Print credits (`print_credit`)**: paying an order with credits spends one per copy in the
    transaction that marks it paid (`printOrders.payment.credits.lots`); a cancel gives them back.
  - **Visibility (UI)**: `GET /api/entitlements/summary` (child's own plus family lots) feeds
    `src/components/entitlements/entitlement-summary.tsx`, so limits show before a `402`.
- **Capacity components** (`personal_style_slots`): how many may exist at once, the sum of the live
  lots' quantities; never spent. The things themselves are counted against it (personal Styles not
  deleted or rejected, in the creating transaction). A plan's slots end with the plan, so after a
  lapse capacity above Free cannot be used for new work while what was made stays (D7).
- **Child slots** (`child_slots`, `src/server/entitlements/child-slots.ts`), only while the `purchasing`
  flag is on: how many children may be active (Free 1, the first plan 2, each Extra child add-on 1
  more). Active means neither deleted nor `paused`. Adding, restoring or resuming a child needs a free
  slot (409 `CHILD_LIMIT`, checked in the writing transaction). When a family has more active children
  than slots (a downgrade or lapse), nothing is paused for it: the parent picks who stays active on
  their child's page (D18; the parent home says so under "Waiting for you"), and until then `POST /api/stories` refuses every child (409 `CHILD_LIMIT`);
  a paused child keeps its Books and Stories but cannot start one (409 `CHILD_PAUSED`). The parent page
  shows "N of M children active" from `GET /api/library/summary` `childSlots`.
- **AI meter** (`src/server/entitlements/ai-meter.ts`, D13–D15), only while `purchasing` is on: before a
  family starts a costly AI action other than a Story or a Book, `meterAction` checks the per-family
  safety cap and spends the action's price in `ai_credit` (consumable, family scope) in one transaction.
  Prices and the cap are admin data (`config/aiCredits`, Admin → AI costs), so a new costly feature
  needs a row, not a component. Credits: photo add/remove, likeness refresh, a drawn avatar, the dance, a
  new character, read-aloud (per 1,000 characters, the rest carried in `aiUsage.readAloudChars`) and
  voice cloning. Safety cap: every metered action counts per UTC hour and day in `aiUsage/{uid}`,
  including story starts and turns, new Books and page retries, which cost no credits (stories and
  Books have their allowances; a page retry redraws our own failure). Past a limit nothing runs: 402
  `ENTITLEMENT_LIMIT` or 429 `AI_SAFETY_CAP` (D14, hard stop; the story and book choosers link to
  top-ups), and the maintenance users get one email per family per window. Credits are spent when the
  action is accepted; `withMeter` gives them back if starting it fails, but not if a queued job fails
  later. Credits left show on the parent overview (`GET /api/entitlements/summary` `aiCredits`).
- **Premium features** (phase 3d), only while `purchasing` is on: a component of meter `feature` is on
  while any live lot of it exists and is never spent. Paid plans give them (Free does not):
  `feature_voice_clone` (a cloned narrator voice) and `feature_dancing_avatar` (the dance video of a
  child's avatar). `meterAction` refuses a voice clone or a dance without the feature (402
  `PLAN_FEATURE`) before counting or charging anything, and the avatar job starts the dance only when
  `familyHasFeature`.
- **Waiting animations** (`src/server/waiting-animations`): what plays on the child's screen while
  the storyteller writes the next question, to cover the wait. A library of ready-made animations
  (`waitingAnimations`, `/admin/waiting-animations`, one default) is open to every family; the
  child's own dance is a choice only with `feature_dancing_avatar`. The parent picks per child on the
  child's page (`children.waitingAnimationId`); `GET /api/children/{id}/waiting-animations` decides
  what plays (the pick if still offered, else their own dance, else the default) and the play view
  (web and mobile) shows it. A dance made before a family lost its plan is never shown, because the play view no
  longer reads `likeness.avatarAnimation` itself. An admin adds to the library by uploading a file
  or by describing a character: `waitingAnimation.make` draws it (image model) and starts a render
  with the dance video model, and `waitingAnimation.check` looks every 30 s, as the child's dance
  does. Until the video is stored the document is `generating` (or `failed`) and parents never see
  it. A feature is a component rather
  than a flag because it then comes and goes with the plan's lots, like slots, with no second record
  of who has which plan.
- **Speech on the harness** (`src/server/speech`): the pronunciation test (`POST /api/tts`) and voice
  previews use the `narration` purpose, the model Book narration uses (`config/aiModels`), so a preview
  sounds like the Book; cloning uses purpose `voice.clone`. All are logged and priced on
  `/admin/ai-costs`. The diagnostics "ElevenLabs API version" switch is gone: it chose a model for
  these two routes only, while Books already used the registry.
- **Product sets** (`src/lib/catalog/product-sets.ts`): `plans` (exclusive: the free plan or one
  subscription), `top_ups`, `prints`, `gifts`. Code-defined because each has rules
  (`validateProduct`); the products in them are admin data.
- **Top-ups** (`src/server/purchases`, purchasing phase 2), only while `purchasing` is on: products in
  the Top-ups set, kind `one_time`, scope `family`, with an active GBP price published to Stripe in the
  key's mode. `POST /api/purchases` makes a `pending` purchase and a Checkout Session; the webhook marks
  it `paid` and, in the same transaction, adds its grants × quantity as `purchase` lots that never
  expire (D4) with a history record. A full refund (made in the Stripe dashboard) ends those lots: what
  was already spent stays spent, the rest goes. A partial refund changes nothing, because which units
  it covers is not knowable; the admin adjusts by hand if needed. The parent buys on `/parent/plan`
  (balances, top-ups, history; Checkout returns there and the page asks until the purchase is paid),
  linked from the console menu, from the overview card at a limit, from the story and book
  choosers when a `402 ENTITLEMENT_LIMIT` stops a child (the link is behind the parent PIN), and from
  the "Out of AI credits" toast on the parent screens that spend credits (likeness, new character,
  pronunciation test, voice preview and clone; `src/components/purchases/out-of-credits.tsx`).
- **Plans** (`src/server/plans`, purchasing phase 3), only while `purchasing` is on: a product in the
  Plans set, kind subscription, monthly (D20). `POST /api/plans` opens Checkout in subscription mode;
  card changes, invoices and cancelling happen on Stripe's Customer Portal (`POST /api/plans/portal`).
  Plan changes and add-ons happen on our Plan page (D22), because the portal cannot change a
  subscription with more than one product, and a family with an Extra child has two. **Stripe is the source of a subscription's state**: every event about it (Checkout
  completed, invoice paid, subscription updated or deleted) rewrites `subscriptions/{id}` from Stripe's
  snapshot and then reconciles the ledger. While the plan is live, the current month's lots must
  exist: a `per_period` grant is a lot per billing month that expires at the month's end (D4), any
  other grant (slots) one lot for the plan's life. Lot ids carry the subscription and period, so every
  event can make the same check and none double-grants, whatever order Stripe sends them in. The plan
  counts as live in `past_due` too, so a family keeps it while Stripe retries a failed payment (D21);
  when Stripe gives up or the parent's cancellation takes effect, the plan's live lots end and what was
  made with them stays (D7). A plan change (`POST /api/plans/change`): a plan costing the same or
  more swaps the subscription's price now and Stripe invoices the pro-rated difference at once; a
  cheaper one is set as the next phase of a Stripe subscription schedule, released once it applies
  at the renewal (D6). The waiting change is read back from the schedule into
  `subscriptions.pendingChange`, so Stripe stays the source. Either way the change reaches the
  reconcile as a subscription with another price: the
  current month's lots take the new plan's quantities and keep what was spent, so an upgrade gives
  the new monthly amount minus what was already used (D19), and plan lots of components the new plan
  lacks end. **Add-ons** (Extra child, D16, D17) are monthly products in the Top-ups set, kind
  subscription, added as more items on the plan's subscription (`PUT /api/plans/add-ons` sets the
  quantity: more is invoiced now, fewer is credited to the next bill). Their lots are
  `plan:{sub}:addon:{productId}:…`, per item quantity, made and ended by the same reconcile. A waiting
  downgrade's schedule holds the items as they were, so an add-on change releases it, changes the
  quantity and schedules the downgrade again. Why reconcile from snapshots rather than act on each event type: Stripe
  does not promise event order, and a renewal arrives as `customer.subscription.updated` before its
  `invoice.paid`; a snapshot answers "what should the family have now" the same way every time.
- **Gifts** (`src/server/gifts`, purchasing phase 4), only while `purchasing` is on: products in the
  Gifts set, either months of a plan (`giftOf`, `months`) or a bundle. Anyone buys one at `/gifts`
  through a guest Stripe Checkout (no account and no Stripe Customer of ours: grandparents and friends
  buy them); the webhook (`metadata.kind: gift`) gives it a code (`giftCodes/{code}`, 8 characters
  that can't be misread) valid 24 months and emails it to the buyer, never to the recipient. The
  thank-you page shows the code and a printable card to whoever holds the Checkout Session id. A full
  refund voids an unredeemed code. A signed-in family uses the code on `/parent/plan` or its link
  `/gift/{code}` (sign-in and sign-up return there through `?next=`), `POST /api/gifts/redeem`
  (`src/server/gifts/redeem.ts`), in one transaction: a bundle's grants become lots that never end;
  plan months become the plan's grants as they are that day, written all at once as dated lots (each
  monthly grant one lot per month, child slots, Style slots and features one lot for the span),
  starting then or when the family's last gift plan ends. Nothing runs monthly: the dated lots go live
  and expire on their own, and the ledger stays the one record of what the family has. A family with
  a live paid plan gets what the buyer paid as a credit on its Stripe balance instead (G3), since lots
  on top would give two plans for one; if Stripe refuses, the code is handed back. While a gift plan
  runs, a family may still choose a paid plan: its subscription starts as a Stripe trial ending when
  the gift plan does (at least 48 hours ahead, Stripe's minimum), and a `trialing` plan gets no lots,
  so the first payment and the first month's lots begin as the gift's stop and the two never overlap.
  Until then it can't be changed (`PLAN_NOT_STARTED`); a plan-months gift redeemed meanwhile becomes
  credit, as for any paying family. Stripe's trial is used because it is Stripe's own way to start a
  subscription's billing later, with the card taken now. Refused codes are limited
  to 10 an hour per account (`giftRedeemTries`). A full refund or a dispute (`charge.dispute.created`)
  of a gift's payment, or an admin on Admin → Gifts, voids it (`src/server/gifts/undo.ts`): an unused
  code stops working; a used gift's lots end, those still to start too (what was made stays, as with
  a refunded top-up), or its credit is taken back off the family's Stripe balance after the
  transaction (marked `failed` for an admin to do in Stripe if Stripe refuses). An admin can give an
  unused gift a new code, emailed to the buyer. Expiry needs no job: redeeming refuses a code past
  `expiresAt`, and the admin list shows it expired. Why a code rather than buying for a named family: the buyer needs to know nothing about
  the family's account, and the code is the one record of what was paid for.
- Lots that ended or expired more than 60 days ago are pruned on write; the `grants` subcollection
  keeps the history.

### Order Errors
- Status history tracks all state changes
- Process log captures detailed events
- Admin dashboard shows error details

---

## Monitoring & Diagnostics

### Product Analytics & Monitoring (PostHog)
- **Single observability vendor**: PostHog (EU region) provides product analytics, funnel analysis,
  session replay, Web Vitals/RUM, and error tracking. Chosen over Sentry (no usable free tier) to
  consolidate to one vendor/DPA — see `docs/sprints/SPRINT-01-MEASUREMENT-SPINE.md`.
- **Vendor-agnostic core** (`src/lib/analytics/`): `track` / `identify` / `captureException` behind an
  injected sink. The PostHog SDK is isolated in `posthog-sink.ts`; the core enforces a **no-PII guard**
  (`events.ts findPiiViolation`), a runtime kill-switch, Do-Not-Track, and identify-on-uid+role-only.
  Event taxonomy is a fixed registry (`ANALYTICS_EVENTS`).
- **Wiring**: `PostHogAnalyticsProvider` (`src/components/analytics/`) mounts inside `DiagnosticsProvider`
  + `FirebaseClientProvider`. PostHog only initialises when enabled, so nothing loads/sends while dark.
- **Kill-switch**: `systemConfig/diagnostics.enableAnalytics` (default **false**), toggled from the admin
  dashboard. Off until the PostHog DPA + consent are in place (children's data / ICO Children's Code).
  Build-time hard-off via `NEXT_PUBLIC_ANALYTICS_ENABLED=false`.
- **Privacy**: autocapture off, session-replay masks all inputs/text, identify sends only uid + role,
  events carry ids/counts/enums only (enforced by the no-PII guard).

### Ops/KPI Dashboard (`/admin/ops`)
One admin page answers "where are users dropping off and what's broken now?" (Sprint W3-A).
Backed by `GET /api/admin/ops/metrics`, which aggregates from two deliberately separate sources:

- **User behaviour (DAU/WAU/MAU, signup→order funnel with drop-off)** — read from **PostHog's
  query API** via a thin cached server module (`src/lib/posthog-query.server.ts`, HogQL queries,
  5-minute in-memory cache, 15s timeout), NOT from Firestore collection-group scans.
  *Rationale*: Firestore is the operational store; deriving behavioural metrics from it would
  require unbounded scans and duplicate the analytics pipeline. While PostHog is dark behind the
  compliance gate (no `POSTHOG_PERSONAL_API_KEY`/`POSTHOG_PROJECT_ID`), each analytics widget
  shows an honest "analytics not yet enabled" state (`available: false`) rather than fake zeros —
  the PostHog-backed path is fully implemented and lights up via env vars alone.
- **Operational metrics** — where an operational Firestore source legitimately covers a metric,
  bounded indexed queries are used (never unbounded scans): generation error rate from
  `aiFlowLogs` (last 24h, limit 1000) and print-order pipeline/conversion from `printOrders`
  (last 30 days, limit 500).

### Health Checks & Alerts
`POST /api/admin/ops/health-check` (admin token or `X-Internal-Secret` — callable from the ops
dashboard, the daily system test, or a cron) runs three checks with pure, unit-tested logic in
`src/lib/ops/health-checks.ts`:

- `art_pending` — storybook art generation running/rate-limited > N hours (default 4). Scans the
  storybooks of the 50 most recently updated stories; collection-group queries are deliberately
  avoided because no collection-group indexes are deployed.
- `orders_unreviewed` — print orders awaiting approval > N hours (default 24).
- `error_rate_spike` — `aiFlowLogs` error rate over a recent window (default >30% over 60 min,
  minimum 5 samples so low traffic doesn't false-positive).

Thresholds live in `systemConfig/opsHealth.thresholds` (standard systemConfig pattern). Breaches
fire `notifyMaintenanceError` (existing maintenance-email path) **deduped** via per-check
`lastAlertedAt` + a cooldown (default 6h) stored on the same doc — a persistent condition alerts
once per cooldown window, not on every run. Last run results are persisted for the dashboard.

Nothing schedules these checks, so they cannot catch an outage on their own. The AI provider alert
(`src/server/ai/provider-alert.ts`) is raised from the failed call instead: the AI harness hands
every failure to a `ProviderAlertMonitor`, which classifies it. Billing (402, "credits are
depleted") and key failures (401, invalid key) alert at once; outages (429, 5xx, timeouts,
connection errors) alert after 5 failures in 10 minutes in one server process; any other failure is
about one call and raises nothing. The alert is a maintenance email (`notifyMaintenanceError`,
`pagePath` `/admin/ai-logs`) naming the provider, the model, the last error and what to do. Each
kind alerts at most once an hour across instances: the claim is a Firestore transaction on
`systemConfig/opsHealth.lastAlertedAt.ai_provider_<kind>`, with a 5-minute in-process guard so a
failing provider does not hammer Firestore. The alert waits at most 5 seconds and never throws, so
it adds to a failed turn's wait only when it sends. Rationale: on 2026-12-10 the Gemini prepaid
credits ran out; every call failed with 402 for about an hour and nobody was told, because children
see only "could not answer just now".

### Mixam Admin State Machine
Each Mixam webhook advances the admin-facing order state: alongside the status update, the
handler persists `adminNextAction` (`{ action, label, urgent }`), `needsAdminAttention`, and a
one-line `failureSummary` on the order doc. The status→action mapping is a pure module
(`src/lib/mixam/order-state.ts`) shared by the webhook (persist on change) and the admin list API
(derive fresh on read, so actions stay correct after manual admin operations). **Conservative by
design**: webhooks only update state and flag/queue actions — they never auto-confirm or
auto-cancel. The admin print-orders list shows the action chips/failure summaries and polls every
30s so webhook-driven changes appear without manual refresh.

### System Config
- `systemConfig/diagnostics` controls logging levels
- `systemConfig/opsHealth` holds health-check thresholds, per-check alert dedup state, and last run results
- Toggle client/server/AI flow logging independently
- API documentation exposed via diagnostic switch

### Tracing
- `aiRunTraces` aggregates all AI calls per session
- Includes token usage, costs, latencies
- Accessible via Admin > Run Traces

### AI Flow Logging
- `aiFlowLogs` collection records individual AI flow executions
- Includes: flow name, prompt, response, token usage, latency, status
- Enhanced fields for debugging: `storyId`, `storybookId`, `imageUrl` (for image generation)
- `failure` status with `failureReason` for calls that complete but produce no usable output
- Accessible via Admin > AI Logs with export/selection functionality
- **Cost estimates** (purchasing phase 1a, `docs/sprints/purchasing/PLAN.md`): harness calls also log
  `kind` (text, image, tts, video) and `units` (images, characters, clips). `/admin/ai-costs` prices the
  last 1–90 days of logs with the admin price table `config/aiPricing` (`src/server/ai/pricing.ts`,
  `costs.ts`) by purpose, per Book, per Manuscript, per story and by family. Costs are worked out when
  the report is read, never stored, so one price table is the only source and a corrected price applies
  to every log still kept; a model without a price is reported as unpriced, never as free. Not yet
  counted: speech in story creation (`POST /api/tts`) and voice cloning, which call ElevenLabs outside
  the harness.

### Health Endpoints
- `GET /api/health` — canary/rollback probe: build identity (`version` = git SHA baked at build
  time), uptime, Cloud Run revision, and a timeout-guarded Firestore dependency probe. Returns
  HTTP 503 when `degraded` so monitors can alert on status code. No secrets/logs in the response.
- `GET /api/healthz` — older endpoint; additionally exposes `recentLogs` when `ENABLE_DEV_LOGS=true`.

---

## Deployment & Release

Full runbook: `docs/DEPLOYMENT.md` (supersedes `docs/DEPLOYMENT_ROLLOUT.md`).

### Current state
Production is **Firebase App Hosting** (`apphosting.yaml`): every push to `main` auto-builds and
rolls out to 100% immediately. `cloudbuild.yaml` is a legacy Cloud Run pipeline with a stale
secrets list — it must not be triggered. `ci.yml` (GitHub Actions) gates merges with typecheck,
unit tests, and the funnel E2E, but does not deploy.

### Staged rollout (Sprint W3-B machinery — opt-in until owner enablement)
- **Build-once**: `.github/workflows/release.yml` (`workflow_dispatch` only) runs
  typecheck/test/build gates, then `cloudbuild.release.yaml` builds ONE immutable image tagged
  with the commit SHA and deploys it as a **zero-traffic** Cloud Run revision (tag `rc-<sha7>`)
  for staging smoke tests. No mutable `:latest` tag.
- **Canary / promote / rollback**: `scripts/deploy/` (`status.sh`, `deploy-staging.sh`,
  `canary-promote.sh`, `promote-full.sh`, `rollback.sh`) move traffic between existing revisions
  via Cloud Run traffic splitting — promotion and rollback never rebuild. All mutating scripts
  are dry-run by default and require `--execute`.
- **Rationale**: App Hosting offers no artifact reuse, staging step, traffic splitting, or fast
  rollback; plain Cloud Run provides all four with the same container. The cutover (domain
  mapping + disabling App Hosting auto-rollouts) is an explicit owner action documented in the
  runbook — nothing in the repo changes live deploy behaviour on merge.

### Feature Flags (second control plane)
- **Registry + defaults**: `src/lib/feature-flags.ts` (`FLAG_DEFAULTS`). Server evaluation:
  `src/lib/feature-flags.server.ts`; clients read server-evaluated values via `GET /api/flags`
  and the `useFeatureFlag` hook (server-first rule — no Remote Config SDK in the client bundle).
- **Precedence** (each layer fails open to the next): env override `FLAG_<KEY>` → Firebase
  Remote Config server template (percentage rollouts keyed on UID `randomizationId`; `uid` /
  `emailDomain` custom signals for allowlists) → Firestore `systemConfig/featureFlags` fallback
  doc → in-code default. Per-instance caches (RC 60s, Firestore 30s) mean a flag flip reaches
  production in ~1 minute without a deploy.
- **Worked example**: `health_verbose` switches `GET /api/health` between the full body
  (dependency probes) and a minimal `{status, version}` body.

---

## Directory Structure

```
/
├── packages/                    # Shared packages (npm workspaces)
│   ├── shared-types/           # The API's request and response types, one file per area
│   └── api-client/             # The one API client (web, mobile)
│       └── src/                # http.ts (transport, StoryPicApiError), client.ts (areas), helpers.ts
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── api/               # API route handlers
│   │   ├── admin/             # Admin dashboard pages
│   │   ├── parent/            # Parent-facing pages
│   │   ├── child/             # The child app: Who's reading, then /child/{childId}/* (§1a)
│   │   ├── story/             # Parent story view
│   │   └── share/             # A shared Book, read-only (/share/{shareId}, §18)
│   ├── components/            # React components
│   │   ├── ui/               # Base UI components (shadcn)
│   │   ├── creation/         # Mode chooser, play view, story list and reader
│   │   ├── books/            # Book chooser, progress, reader
│   │   └── admin/            # Admin-specific components
│   ├── hooks/                 # Custom React hooks
│   ├── server/                # Rebuild foundations (server-only): http, data, jobs, ai, config
│   ├── lib/                   # Shared utilities
│   │   ├── types.ts          # Full TypeScript type definitions
│   │   ├── genkit/           # AI flow definitions
│   │   └── firestore-hooks.ts # Firestore React hooks
│   └── firebase/             # Firebase client setup
└── mobile/                    # Expo React Native app (API only)
```

### Workspace Packages

The web app and the mobile app share one API client (Phase 6.1, ADR-0005: "`packages/api-client`
becomes the only client"). Both packages are TypeScript source with no build step: Next transpiles them
(`transpilePackages`), and the mobile app links them (`file:../packages/…`) and Metro watches
`../packages` (`mobile/metro.config.js`). CI typechecks and bundles the mobile app so a package change
cannot break it unseen.

**@storypic/shared-types**: the API's request and response shapes, one file per area (stories, books and
print, orders, people, library, catalog, TTS). Hand-written to match the server's views; generating them
from the zod schemas is Phase 7.

**@storypic/api-client**: `createStoryPicClient({ baseUrl, getToken })` returns the calls grouped by area
(`stories`, `books`, `orders`, `people`, `catalog`, plus `librarySummary`, `speak`, `verifyPin`). One
transport reads both the route wrapper's `{ ok, data | error }` and the older bare answers; every failure is a
`StoryPicApiError` (`code`, user-safe `message`, `status`). Helpers for idempotency keys, retries and
kid-safe copy live beside it. The web instance is `src/lib/api.ts` (`api`); mobile's is in
`mobile/src/contexts/ApiClientContext.tsx`.

---

## Key Files Reference

| Purpose | Location |
|---------|----------|
| Type definitions | `src/lib/types.ts` |
| API contract types | `packages/shared-types/src/*.ts` |
| API client (web, PWA, mobile) | `packages/api-client/src/`; web instance `src/lib/api.ts` |
| Story client hooks | `src/hooks/use-stories.ts`, `src/lib/stories/types.ts` |
| Creation UI (mode chooser, play view, story list, reader) | `src/components/creation/` |
| Creation server (engines, services, views) | `src/server/creation/` |
| Firestore rules | `firestore.rules` |
| AI flows | `src/ai/flows/*.ts` |
| Book client hooks | `src/hooks/use-books.ts`, `src/lib/books/types.ts` |
| Book UI (chooser, progress, reader) | `src/components/books/` |
| AI flow logger | `src/lib/ai-flow-logger.ts` |
| Animation presets | `src/lib/animation-presets.ts` |
| API routes | `src/app/api/*/route.ts` |
| Admin dashboard | `src/app/admin/page.tsx` |
| Child app layout and switch guard | `src/app/child/layout.tsx`, `src/app/child/[childId]/layout.tsx` |
| Diagnostics hook | `src/hooks/use-diagnostics.tsx` |
| Route wrapper (rebuild) | `src/server/http/with-route.ts` |
| Repositories + schemas (rebuild) | `src/server/data/` |
| Job runner (rebuild) | `src/server/jobs/runner.ts` |
| Book pipeline (rebuild) | `src/server/books/` (services, job kinds), `src/server/catalog/`, `src/app/api/manuscripts`, `src/app/api/books` |
| Cloud Tasks setup | `scripts/setup-cloud-tasks.sh` |
| AI harness (rebuild) | `src/server/ai/harness.ts` |

---

## Future Considerations

### Planned Enhancements
- **Mobile Clients**: Expo React Native apps for Android and iOS using the API client
- Payment integration for print orders
- Multi-language support
- Collaborative story creation (multiple children)

### Mobile Client Architecture
The mobile app (`/mobile`, Expo) uses `@storypic/api-client` and `@storypic/shared-types` from
`/packages`, the same client as the web app.

Mobile scope is strictly child-facing: story creation, story reading, and making and reading Books. A finished story offers "Make a picture book" (Form + Style, `POST /api/books`); the Book screen polls `GET /api/books/{id}` every 4 s while the Book is being made, showing the stage, then reads page by page with narration; My Books lists the child's Books (`GET /api/books?childId`), and the home cards show story and book counts (`GET /api/library/summary`). No parent management or print ordering in mobile.

### Technical Debt
- Legacy `storyBooks` collection migration to new nested structure
- Some prompt configs still use old field names
- Test coverage for AI flows needs expansion
- Gradual migration of direct fetch calls in components to use API client

---

## Related Documentation

- [SCHEMA.md](./SCHEMA.md) - Database schema reference
- [API.md](./API.md) - API route documentation
- [DEPLOYMENT.md](./DEPLOYMENT.md) - Deployment runbook (staged rollout, feature flags, rollback)
- [CLAUDE.md](../CLAUDE.md) - Development workflow rules
- [CHANGES.md](./CHANGES.md) - Change history by commit
