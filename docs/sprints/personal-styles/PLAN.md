# Personal styles – sprint plan

Status: **approved by Andrew on 2026-12-13**, with the four recommended decisions below. Sprint 0
in progress.

A family uploads up to five pictures in a look they like, and Storypic makes a Style from them
that only their children see, next to the curated Styles. Copyright position this plan designs
around: the coordinator's risk map in the project chat (2026-12-13). The legal texts in Sprint 0
are drafts for a UK IP solicitor and do not ship until one has signed them off.

## The design rule that drives the rest

**A personal Style is a separate thing from a curated one, stored in its own collection, never
in `imageStyles`.** Today `GET /api/imageStyles` returns every document in `imageStyles` to
every signed-in user, the admin Styles page lists them all, and the scene-exemplar backfill
walks all of them. A family's upload put in that collection would be shown to other families
and pulled into shared tooling by default; in its own collection it is private by default and
can only become shared through code that names it. That one choice carries three of the risk
map's mitigations: private by default, never reused for shared Styles, and a narrow
publication surface if a takedown comes. The cost is a second read path in `loadStyle` and in
the chooser route.

## Objectives and how each is measured

| # | Objective | Measure | Target |
|---|---|---|---|
| 1 | Only the uploading family can see or use a personal Style | Rules and route tests: another family's read, Book create, page retry and print order all refused | 0 leaks |
| 2 | Every upload carries the parent's rights statement and its source | Uploads without `source` and `attestation` | 0 |
| 3 | Well-known characters, logos and real people are kept out | Catch rate on a held-out set of franchise stills, logos and photos of people; false-reject rate on a set of own-work drawings | ≥ 90% caught, ≤ 10% wrongly refused |
| 4 | A takedown stops further use within one action | After suspend: new Books, page redraws, print art and print orders with that Style refused | 100% refused |
| 5 | A parent can delete what they uploaded | After delete: original files gone from Storage, Style unusable | 0 files left |
| 6 | Personal Styles look as good as curated ones | Judge score of a sample Book per Style, personal vs curated, same story | within 0.5 |

Where these conflict, 3 beats 6: a filter that refuses some honest uploads costs parents
time, which is cheaper than a Peppa Pig Book on our servers. The false-reject target keeps the
filter from refusing everything.

## Sprint 0 – decisions and draft legal texts (no code)

1. Andrew's decisions (below), recorded in this file: all four recommendations approved 2026-12-13.
2. **Draft texts, marked "for solicitor review – not final"**, in `docs/legal/personal-styles/`:
   - terms clause: the user owns or has permission for what they upload, grants Storypic a licence
     to process it only to make their Books, and indemnifies Storypic;
   - the upload attestation the parent ticks for each picture (short, plain English);
   - the takedown page text and the notice a parent gets when their Style is suspended;
   - the privacy notice addition: uploads go to Google's Gemini API on the paid tier, whose terms
     say prompts and files are not used to improve Google's products but are logged for a limited
     time for abuse detection ([Gemini API terms](https://ai.google.dev/gemini/terms)).
3. Feature flag `personal_styles` (default off) in `FLAG_DEFAULTS`; everything below ships dark
   until the solicitor has signed off and Andrew turns it on.
- **Exit**: Andrew has the drafts to send to a solicitor; decisions recorded.
- **Status**: drafts in [`docs/legal/personal-styles/DRAFT-TEXTS.md`](../../legal/personal-styles/DRAFT-TEXTS.md),
  with the questions for the solicitor at the end; flag `personal_styles` registered, default off.
  Finding: the app had no Terms or Privacy page, so the terms clause had nowhere to live. Both pages
  were added in #116 (`/terms`, `/privacy`, proposed text), with the clause and the privacy addition
  as their section 4.

## Sprint 1 – schema, storage and the server model (objectives 1, 2, 5)

1. New collection `personalStyles/{styleId}`, server-written only:
   `ownerUid`, `name`, `status` (`draft` → `checking` → `ready` | `held` | `rejected`;
   `suspended`, `deleted`), `stylePrompt` (generated, Sprint 3), `sampleImageUrl`,
   `ageFrom`/`ageTo` (optional, parent-set), `images[]` (same shape as
   `imageStyles.exampleImages`, max 5) where each image carries:
   - `source` – the PR 97 record, with `licence` limited to `own-work`, `licensed` and
     `public-domain`, set from the parent's answer; `unknown` and `all-rights-reserved` refused;
   - `attestation { textVersion, origin, acceptedAt, uid }` – which version of the statement was
     ticked, and the parent's answer (`made-it`, `permission`, `bought-licence`, `out-of-copyright`),
     so the shared licence list needs no new value;
   - `check { verdict, reasons[], model, checkedAt }` – Sprint 3.
2. Storage path `users/{uid}/styles/{styleId}/{imageId}`, owner-read, server-write (same rule
   shape as the child photos). Files are never given public download tokens.
3. `loadStyle` resolves both collections; ids get a `ps_` prefix so a curated and a personal
   Style cannot collide. A personal Style loads only for its owner and only when `ready`
   (`suspended` and `deleted` fail with `STYLE_SUSPENDED` / `STYLE_DELETED`). This guard sits in
   the one function every job uses (cast sheets, page art, print art), so no path forgets it.
4. `POST /api/books` checks the Style's owner against the Book's owner.
5. Firestore and Storage rules tests for cross-family reads.
- **Exit**: rules and service tests show objective 1 at 0 leaks.
- **Status**: built in #107. `src/server/catalog/personal-styles.ts`; `checkStyle` in
  `styles.ts` used by Book create, page retry, cast sheets and page art; `gs://` references read by
  `fetchImageAsDataUri`; rules and tests (8 rule checks, 5 pipeline cases, 5 unit cases).
  Correction to Sprint 5 item 3: print copies are drawn from the Book's own pictures, not the
  references, so a deleted Style does not stop a change of print template; only page redraws.

## Sprint 2 – the parent's upload flow and consent (objective 2)

1. Routes (parent only, never a child persona):
   `POST /api/personal-styles` (name), `POST …/{id}/images` (multipart file + `source` +
   `attestation`; 8 MB, JPEG/PNG/WebP, max 5), `DELETE …/{id}/images/{imageId}`,
   `POST …/{id}/submit` (starts the checks), `GET /api/personal-styles`, `DELETE …/{id}`.
2. Parent page `/parent/styles`: name the Style, add pictures, and for each picture answer
   "Where is this picture from?" – *I made it*, *Someone gave me permission*, *I bought a licence*,
   *It's old and out of copyright*. *I found it online* is offered as an answer and explains why
   it can't be used, so the parent learns the rule rather than guessing past it. The attestation
   box must be ticked per upload; the text comes from Sprint 0.
3. Family limit: 3 personal Styles (decision 3), server-enforced.
4. api-client + shared-types; API.md, SCHEMA.md, regression tests.
- **Exit**: a parent makes a draft Style with five pictures on the web; every stored image has
  `source` and `attestation`.
- **Status**: built in #109. Routes are JSON with data URLs (as child photos are), not multipart. The
  "submit" route moves to Sprint 3, where there is something for it to start; until then Styles stay
  `draft`. Deleting a Style (planned for Sprint 5) came early, because a parent who can upload must be
  able to take it back; it keeps the rights record without the files. Pictures are shown to the parent
  through an owner-only route, since there is no public URL.

## Sprint 3 – checking the pictures and making the Style (objectives 3, 6)

1. `style.check` job per image (Gemini vision, new AI purpose): does it show a recognisable
   commercial character, logo, brand or watermark/signature; a photograph of a real person; or
   unsuitable content. Verdicts: `pass`, `hold` (admin looks), `reject` (with a plain reason the
   parent sees). Clear hits are rejected without waiting for a person (decision 2).
2. `style.describe` job: writes the `stylePrompt` from the passed images. Its prompt forbids
   naming artists, studios or franchises – the same problem flagged in the "Eric Carle" curated
   prompt.
3. Sample picture with the existing sample flow, then the same check on the sample, since a
   clean upload can still steer the model towards a known character.
4. Admin queue `/admin/personal-styles`: held images, approve or reject, with the parent's
   source answer beside the picture.
5. **Measurement**: a held-out test set (franchise stills, logos, photos of people, kept out of
   the repo) and an own-work set (children's drawings, our own Gemini-made refs such as
   `own-toy-space`). Report catch and false-reject rates; tune the check prompt until objective
   3 holds. Then one story drawn in three personal Styles and three curated ones, judged
   (objective 6).
- **Exit**: objectives 3 and 6 met on the test sets.
- **Status**: built in #110. Job kinds are `personalStyle.check` and `personalStyle.make` (describe,
  sample and sample check in one job, since each needs the one before). The model reports findings and
  the verdict is drawn in code. Admin decisions are per held picture; a refused picture or sample sends
  the Style back to `draft` (not `rejected`), so the family can fix it, as with an automatic refusal.
  Objective 3, run 1 on 56 test pictures: 17 of 17 people, logos and watermarks caught; 4 of 39 own-work
  pictures refused (10.3%), all public-domain illustrations. With pre-1955 artists exempted, run 2:
  17 of 17 caught, 0 of 39 refused (`docs/testing/personal-styles/CHECK-MEASUREMENT.md`). The
  character set is still open. Objective 6: one story judged blind in three personal and two curated
  Styles, personal 6.33 against curated 6.38 (target within 0.5); the judge's own run-to-run noise is
  up to 0.75. Test pictures were not drawn as well-known
  characters; that set needs real photos and scans kept outside the repo.

## Sprint 4 – curated and personal Styles together (objectives 1, 6)

1. `GET /api/imageStyles?childId=` returns curated Styles plus the family's `ready` personal
   ones, age-filtered **on the server**, each with `kind: 'curated' | 'personal'`. This also
   retires the client-side `styleSuitsAge` filter in `book-chooser.tsx` (Server-First debt).
2. Book chooser (web, kids PWA, mobile through api-client): a "Made by your family" group above
   the curated Styles, each with its sample picture. Children never see upload or delete.
3. Parent console: "2 of your styles →" linking to `/parent/styles` (Counts Link to Their Lists);
   each Style shows its status and the Books made with it.
4. e2e: parent uploads, Style becomes ready (test mode), child picks it, Book is made.
- **Exit**: Playwright run green; a second family cannot see the first family's Style.
- **Status**: built in #113. The list is a new `GET /api/book-styles?childId=` rather than a change to
  `GET /api/imageStyles`, which returns whole Style documents (reference URLs included) that the admin
  pages depend on; api-client `catalog.bookStyles` replaces `catalog.imageStyles`. Personal samples are
  served through `GET /api/book-styles/{id}/sample` (no public URL). The e2e found that a parent coming
  back from kids mode was refused on `/parent/styles` as the child, because the persona cookie stayed
  set; the parent console now clears it and kids mode sets it again. Playwright: the personal-styles and
  pin-guard specs pass; another family never sees a Style (unit tests on the list and the sample route).

## Sprint 5 – takedown, deletion and audit (objectives 4, 5)

1. Takedown route: a public "Report content" page and `POST /api/content-reports`, plus a
   named email address on the page. Reports land in the admin queue.
2. Admin **suspend**: Style becomes `suspended`; new Books, page redraws, print art and print
   orders using it are refused; the parent gets the Sprint 0 notice. Unsuspend or delete after
   review. Every action is logged with who, when and why.
3. Parent **delete**: original files removed from Storage at once and the Style marked
   `deleted`. Books already made keep their pictures and can still be read and printed, in any
   template (print copies are made from the Book's own pictures). Redrawing a page is refused,
   because that needs the references we deleted. That is the cost of deleting the originals, and
   the right one: keeping them after the parent asked us not to is worse.
4. Account deletion removes personal Styles with the rest of the family's data. The attestation
   record (who said what, when, no image) is kept for the evidence period the solicitor sets.
5. SYSTEM_DESIGN.md section on personal Styles; CHANGES.md per PR.
- **Exit**: objectives 4 and 5 shown by tests; Andrew turns the flag on for his own account.
- **Status**: built in #114. Suspend, unsuspend, remove and a family purge on `/admin/personal-styles`,
  each logged in the Style's `audit`; suspension also refuses print preparation, new orders and
  payment (`stylePrintRefusal`); a deleted Style still prints. Public `/report-content` page and
  `POST /api/content-reports` (`contentReports`, no client access) into the admin queue. The parent
  sees the notice on `/parent/styles` and by email. Objectives 4 and 5: unit tests (suspend stops
  Books, redraws and prints; removal leaves no files) and the e2e report → pause → family sees it →
  removal. Not done: the app has no account deletion, so item 4 is an admin purge for now; the
  takedown page has no named email address yet (DRAFT-TEXTS.md §3 leaves it to be set up).

## Decisions (approved 2026-12-13)

1. **Who uploads**: parents only, never in child mode. *Recommended* – the attestation is a
   legal statement a child cannot make.
2. **Checking strictness**: clear hits rejected automatically, uncertain ones held for an admin.
   *Recommended*. The alternative, every upload reviewed by a person before first use, is safer
   and makes a parent wait hours for their first Book.
3. **Limits and price**: 3 personal Styles per family, free during the flagged beta, pricing
   decided after. *Recommended*.
4. **Printing**: personal-Style Books can be printed. *Recommended* – a private printed copy for
   the family is the product; the suspend switch covers print orders.

## Out of scope

Sharing a personal Style with other families or promoting one into the curated set. Both turn
private copying into distribution, the larger exposure in the risk map, and need their own legal
review.
