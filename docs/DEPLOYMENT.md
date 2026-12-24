# Deployment Runbook — Staged Rollout, Feature Flags, Rollback

> **Last Updated**: 2026-11-02 (§11: reset emails sent by the app, links on our domain). 2026-10-30 (§9.3: Cloud Tasks client kept external to the bundle; stuck finishing recovers). 2026-10-29 (Phase 5.4: §10 deploy order — export config → deploy app and rules → reset trial data. Phase 5.3: trial-data reset script, §10, run with slice 5.4. Phase 5.1: Cloud Tasks for the job runner, §9)
>
> This document supersedes `docs/DEPLOYMENT_ROLLOUT.md` (the original design
> sketch). It covers: what deploys today, the staged-rollout machinery this
> repo now ships, the one-time owner enablement steps, the routine release
> workflow, and the rollback-in-anger one-pager.

---

## 1. Current deploy reality (as of W3-B)

**What actually happens on push to `main` today:**

| Path | Trigger | Status |
|------|---------|--------|
| **Firebase App Hosting** | GitHub connection on the App Hosting backend; every push to `main` auto-builds and rolls out to **100% immediately** | **LIVE** — this is production (`storypic.rcnx.io`). `apphosting.yaml` configures it; the CLAUDE.md "single-push commit" workflow exists to avoid double builds here |
| `cloudbuild.yaml` (Cloud Run service `studio`, europe-west1) | Comment claims "push to main", but trigger status is **not verifiable from the repo** | **Legacy / presumed stale** — its `--set-secrets` list is missing 8 secrets that `apphosting.yaml` mounts (MIXAM_WEBHOOK_*, AZURE_*, GETADDRESS_API_KEY, INTERNAL_API_SECRET, FAL_KEY), so a deploy from it would produce a broken service. **Do not attach a trigger to it.** Owner: verify under Cloud Build → Triggers and delete/disable any trigger pointing at it (enablement step E1) |
| `.github/workflows/ci.yml` | push/PR to `main` | Tests only (typecheck, unit, E2E gate) — no deploy |

There is **no `firebase.json` hosting config** — the domain is attached to the
App Hosting backend, so Firebase Hosting preview channels are not applicable
(zero-traffic tagged Cloud Run revisions fill that role instead, §4.2).

**The problem**: App Hosting gives no build-once artifact, no staging step, no
canary, and rollback means another full rebuild. The machinery below replaces
it with plain Cloud Run + traffic splitting — but **nothing changes until the
owner performs the enablement steps in §3**. Everything committed by W3-B is
opt-in (`workflow_dispatch`, untriggered Cloud Build config, dry-run-default
scripts) except the pure additions (`/api/health`, `/api/flags`).

---

## 2. Target architecture

```
merge to main ──► ci.yml (tests, as today)
                       │ (manual, owner-initiated)
                       ▼
        GitHub Actions "Release (build-once)"  (workflow_dispatch)
        gates: typecheck + unit tests + build
                       │
                       ▼
        Cloud Build (cloudbuild.release.yaml)
        ONE immutable image  gcr.io/<project>/studio:<COMMIT_SHA>
                       │
                       ▼
        Cloud Run revision, --no-traffic, tag rc-<sha7>   ← staging
                       │  smoke test https://rc-<sha7>---<host>/api/health
                       ▼
        canary-promote.sh <revision> 5     (5% traffic)
                       │  watch /api/health, metrics, errors (30–60 min)
                       ▼
        canary-promote.sh <revision> 25 … 50
                       │
                       ▼
        promote-full.sh <revision>         (100%, same image — NO rebuild)

        at ANY point: rollback.sh <known-good-revision>   (seconds)
```

Two independent control planes:

1. **Traffic** (Cloud Run revisions) — which *build* serves users.
2. **Feature flags** (Remote Config / `systemConfig/featureFlags`) — which
   *behaviour* is active inside whatever build is serving. A flag flip needs
   no deploy and reverts in seconds (§6).

Key invariant: **the image is built once**, tagged with the commit SHA, and
that same artifact moves staging → canary → 100%. `/api/health` returns the
baked-in SHA (`version`) so you can always prove which build answered.

---

## 3. Owner enablement (one-time) — nothing below happens until you do this

> The repo ships the machinery but does not change live behaviour. Work
> through these in order; production stays on App Hosting until E6.

**E1 — Neutralise the legacy Cloud Build config.**
Console → Cloud Build → Triggers (project `storypic`, all regions): if any
trigger points at `cloudbuild.yaml`, disable or delete it. That file's secret
list is stale; it must never deploy again. (Keep the file for reference or
delete it after cutover.)

**E2 — Create the release service account + GitHub secrets.**
```bash
PROJECT_ID=<your-project-id>
gcloud iam service-accounts create gh-release --project "$PROJECT_ID" \
  --display-name "GitHub release pipeline"
for ROLE in roles/cloudbuild.builds.editor roles/viewer roles/storage.admin; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member "serviceAccount:gh-release@${PROJECT_ID}.iam.gserviceaccount.com" \
    --role "$ROLE"
done
gcloud iam service-accounts keys create /tmp/gh-release-key.json \
  --iam-account "gh-release@${PROJECT_ID}.iam.gserviceaccount.com"
```
GitHub repo → Settings → Secrets and variables → Actions:
- `GCP_RELEASE_SA_KEY` = contents of `/tmp/gh-release-key.json` (then delete the local file)
- `GCP_PROJECT_ID` = the project id

The **Cloud Build service account** (`<project-number>@cloudbuild.gserviceaccount.com`)
additionally needs `roles/run.admin` and `roles/iam.serviceAccountUser` (to
deploy Cloud Run) — it already has them if `cloudbuild.yaml` ever deployed.
The **Cloud Run runtime service account** needs `roles/secretmanager.secretAccessor`
on each referenced secret (already true if the `studio` service ever ran).

*Hardening follow-up*: replace the JSON key with Workload Identity Federation.

**E3 — First build-once release (parallel-safe, App Hosting still live).**
GitHub → Actions → "Release (build-once)" → Run workflow (`deploy_staging: true`).
This builds the image and creates a **zero-traffic** revision of the `studio`
Cloud Run service — production traffic (App Hosting) is untouched.

**E4 — Smoke-test staging.**
```bash
scripts/deploy/status.sh                      # find the rc-<sha7> tag URL
curl -fsS https://rc-<sha7>---<service-host>/api/health | jq
# expect: status=ok, version=<sha>, checks.firestore.ok=true
```
Click through login + one story flow on the tagged URL.

**E5 — Dress-rehearse the canary on the `studio` service** (it has no real
traffic yet, so this is free practice):
```bash
scripts/deploy/canary-promote.sh studio-<rev> 5 --execute
scripts/deploy/promote-full.sh   studio-<rev> --execute
scripts/deploy/rollback.sh       studio-<prev-rev> --execute
```

**E6 — Cut the domain over (the actual go-live for the new pipeline).**
1. Map the domain to the Cloud Run service: Cloud Run → `studio` → Manage
   custom domains → add `storypic.rcnx.io` (or use a load balancer), update
   DNS as instructed. Wait for cert provisioning; verify
   `curl https://storypic.rcnx.io/api/health` shows the expected `version`.
2. **Disable App Hosting auto-deploy**: Firebase console → App Hosting →
   your backend → Settings → **disable automatic rollouts** (or disconnect
   the GitHub branch). Optionally delete the backend after a soak period.
3. From this point: merging to `main` runs tests only; releases are the §4
   workflow. Update CLAUDE.md's git workflow note (the "two Firebase builds"
   constraint disappears).

**E7 — (Optional) seed the flag fallback doc.** Create Firestore doc
`systemConfig/featureFlags` (admin SDK or console) with e.g.
`{ health_verbose: true }`. Not required — in-code defaults apply without it.

---

## 4. Routine release workflow (after enablement)

### 4.1 Ship a release

1. **Merge to `main`** — `ci.yml` must be green (typecheck, unit, funnel E2E).
2. **Build once**: Actions → "Release (build-once)" → Run workflow.
   Produces `gcr.io/<project>/studio:<COMMIT_SHA>` + zero-traffic revision
   `rc-<sha7>`. (Local alternative: `gcloud builds submit --config
   cloudbuild.release.yaml --substitutions _RELEASE_SHA=$(git rev-parse HEAD)`.)
3. **Staging smoke** on the tagged URL (`/api/health`, login, one core flow).
4. **Canary 5%**: `scripts/deploy/canary-promote.sh <revision> 5 --execute`.
5. **Watch for 30–60 min** (§5). Healthy → step up: `… 25 --execute`, then
   `… 50 --execute` for bigger changes; small changes can go 5 → 100.
6. **Promote**: `scripts/deploy/promote-full.sh <revision> --execute`.
7. **Record** the new known-good revision name (release log below, or a
   pinned note) — it is the next release's rollback target.

All scripts are **dry-run by default**: run them once without `--execute` to
see exactly what they will do. `scripts/deploy/status.sh` is read-only and
shows the live traffic split + revision names.

### 4.2 Feature-branch QA (replaces "preview channels")

There is no Firebase Hosting, so preview channels don't apply. For branch QA:
build the branch with the same Cloud Build config (`_DEPLOY_STAGING=true`,
`_RELEASE_SHA=$(git rev-parse <branch>)`) — you get a zero-traffic tagged
revision URL to share, with zero production impact. Delete stale rc- tags
occasionally: `gcloud run services update-traffic studio --remove-tags rc-<sha7>`.

### 4.3 Release log

| Date | SHA | Revision | Notes |
|------|-----|----------|-------|
| _(append on each promote-full)_ | | | |

---

## 5. What to watch during a canary

| Signal | Where | Healthy looks like |
|--------|-------|--------------------|
| **Health endpoint** | `curl -fsS https://<host>/api/health` (hits revisions per traffic split; loop it) and the rc- tag URL (hits the canary directly) | `status: ok`, HTTP 200, `checks.firestore.ok: true`, sane `latencyMs`; `version` confirms which build answered. `503/degraded` = dependency probe failing |
| **5xx rate by revision** | Cloud Run → `studio` → Metrics → Request count, group by revision | Canary's 5xx ratio ≤ stable revision's |
| **Latency by revision** | same, p50/p95 | No step-change vs stable |
| **Error logs** | `gcloud logging read 'resource.labels.service_name="studio" severity>=ERROR' --freshness=30m` | No new error signatures from the canary revision |
| **App errors / funnel** | PostHog (EU) once analytics flag is on; `aiFlowLogs` failures in admin | No spike correlated with canary start |
| **Container health** | Cloud Run → Metrics → instance count, memory | No restart churn / OOM on the canary |

**Decision rule**: any sustained 5xx increase, `degraded` health, or new
error signature on the canary → **roll back first, diagnose after** (§7).

---

## 6. Feature flags

### How it works

- **Registry**: `src/lib/feature-flags.ts` — `FLAG_DEFAULTS` (key + in-code
  default). Adding a flag = adding one line there.
- **Server**: `getFeatureFlag(key, {uid, email})` /
  `getAllFeatureFlags(ctx)` from `src/lib/feature-flags.server.ts`.
- **Client**: `useFeatureFlag(key)` from `src/hooks/use-feature-flag.ts` —
  calls `GET /api/flags`, which evaluates **on the server** (server-first
  rule; no Remote Config SDK in the client bundle).
- **Precedence** (highest wins), with every layer failing open to the next:
  1. Env override `FLAG_<KEY_UPPERCASED>=true|false` (ops escape hatch)
  2. **Firebase Remote Config** (server template; only explicitly-set remote
     parameters count)
  3. Firestore **`systemConfig/featureFlags`** doc (field per flag) — works
     before Remote Config is set up, editable from the Firestore console
  4. In-code default in `FLAG_DEFAULTS`
- Caches: RC template 60s, systemConfig doc 30s per instance → a flag flip
  reaches all instances within ~1 minute, no deploy.

### Remote Config condition recipes (Firebase console → Remote Config)

Create a **parameter** named exactly like the flag key (e.g.
`health_verbose`), type Boolean, default = the in-code default. Then add
conditional values. The server passes these signals when evaluating:
`randomizationId` = user UID, plus **custom signals** `uid` and `emailDomain`.

| Pattern | Condition (console) |
|---------|---------------------|
| **Staff first** (email domain) | Custom signal `emailDomain` == `rcnx.io` → `true` |
| **UID allowlist** | Custom signal `uid` in `[<uid1>, <uid2>]` → `true` |
| **Percentage rollout** | "User in random percentile" ≤ 10% → `true` (uses `randomizationId`; sticky per UID. Anonymous requests have no randomization id and resolve to the default — i.e. percentage rollouts only apply to signed-in users) |
| **Kill switch** | Set the parameter's default value to `false`, remove conditions, **Publish** |

Worked example shipped with W3-B: **`health_verbose`** — set it to `false`
(any layer) and `GET /api/health` switches to the minimal `{status, version}`
body and skips the Firestore probe; set `true` (or remove) to restore. Proves
"a flag disables a feature in production without a deploy", and doubles as a
probe load-shed switch.

**`personal_styles`** (default `false`): families upload their own pictures to
make a private Style (`docs/sprints/personal-styles/PLAN.md`). The owner switched
it on for every family on 2026-12-14 (Remote Config default `true`, no
conditions). Once it has run without trouble, delete the flag and its checks.

**`purchasing`** (default `false`): plans, top-ups and their limits
(`docs/sprints/purchasing/PLAN.md`). While off, child slots are not enforced and the parent children
page shows no Pause button. Before turning it on, do §14's child slots step.

### Rules of thumb

- Ship risky features **dark** (flag default `false`), enable for
  staff/allowlist on the canary, then percentage, then default `true`,
  then delete the flag (registry stays small).
- Flags are **not secrets** and **not authorization** — never gate sensitive
  data on a flag alone.

---

## 7. ROLLBACK IN ANGER — one-pager

> Production is broken after a release. Do this, in this order.

**0. Is it a *flagged feature* misbehaving?** → flip the flag instead
(seconds, no traffic change):
- Remote Config console → set parameter to `false` → **Publish**, or
- Firestore `systemConfig/featureFlags` → set `<flag>: false`.
Propagates within ~1 min (cache TTL). Done — diagnose at leisure.

**1. Find the known-good revision** (the one serving before the release):
```bash
scripts/deploy/status.sh        # revisions + traffic; previous 100% holder
```

**2. Route everything back** (no rebuild — seconds):
```bash
scripts/deploy/rollback.sh studio-<known-good> --execute
```

**3. Verify**:
```bash
curl -fsS https://<host>/api/health | jq '.version'    # must show the OLD sha
```
Watch the 5xx rate drop in Cloud Run metrics.

**4. Afterwards**: keep the bad revision at 0% for diagnosis; write up; fix
forward via a fresh release (never patch a revision in place).

**If the rollback target itself is gone** (revision deleted): redeploy the
last good *image* — `scripts/deploy/deploy-staging.sh <good-sha> --execute`,
then `promote-full.sh` the new revision. Still no rebuild — images are
immutable and tagged by SHA.

**Pre-enablement fallback** (still on App Hosting): Firebase console → App
Hosting → backend → Rollouts → re-deploy the previous successful rollout, or
`git revert` + push (rebuild, ~minutes — exactly why this runbook exists).

---

## 8. File map

| File | Role | Active when |
|------|------|-------------|
| `.github/workflows/release.yml` | Build-once release pipeline (gates → Cloud Build) | Manual (`workflow_dispatch`) only |
| `cloudbuild.release.yaml` | Gates → immutable image `:<SHA>` → zero-traffic staging revision | Only when submitted (no trigger) |
| `cloudbuild.yaml` | **Legacy** — stale secrets; do not trigger | Never (verify, E1) |
| `apphosting.yaml` | Current production (App Hosting) config | Until cutover (E6) |
| `scripts/deploy/status.sh` | Read-only traffic/revision view | Always safe |
| `scripts/deploy/deploy-staging.sh` | Zero-traffic revision from an existing image | Dry-run default |
| `scripts/deploy/canary-promote.sh` | Stepwise canary traffic % | Dry-run default |
| `scripts/deploy/promote-full.sh` | 100% to validated revision | Dry-run default |
| `scripts/deploy/rollback.sh` | 100% back to known-good revision | Dry-run default |
| `src/app/api/health/route.ts` | Version/uptime/dependency probe | Live now (pure addition) |
| `src/app/api/flags/route.ts` | Server-evaluated flags for clients | Live now (pure addition) |
| `src/lib/feature-flags{,.server}.ts`, `src/hooks/use-feature-flag.ts` | Flag registry, evaluation, client hook | Live now |
| `scripts/setup-cloud-tasks.sh` | Cloud Tasks queues, invoker service account, IAM for the job runner (§9) | Run once by the owner; idempotent |
| `scripts/reset-trial-data.mjs` | Deletes trial user data, keeps families, children, characters and config (§10) | Dry-run default; once, right after the slice 5.4 deploy |

---

## 9. Cloud Tasks for the job runner (one-time, owner)

The server-side pipeline (`src/server/jobs`, ADR-0002) runs every unit of work
(pagination, narration, cast sheets, page art) as a Job delivered by **Cloud
Tasks** to `POST /api/internal/jobs/run`, which accepts only an OIDC token
minted for the job invoker service account. `apphosting.yaml` sets
`JOBS_DISPATCHER=cloud-tasks` and the values below, so **run the setup script
before deploying a build that carries them**. Until it has run, task creation
fails: jobs stay `queued` in Firestore (nothing is lost; enqueueing the same
work again re-dispatches it), and nothing user-facing uses the new pipeline yet
(slice 5.2 moves the UI onto it).

### 9.1 Run the script

```bash
gcloud auth login                       # a project owner
DRY_RUN=1 scripts/setup-cloud-tasks.sh   # preview
scripts/setup-cloud-tasks.sh             # backend studio-1 (europe-west4), queues in europe-west1
```

Settings (environment variables, all optional):

| Variable | Default | Meaning |
|----------|---------|---------|
| `PROJECT_ID` | `studio-6508342045-13669` | GCP project (from `.firebaserc`) |
| `REGION` | `europe-west1` | Cloud Tasks location (`JOBS_TASKS_LOCATION`). Cloud Tasks does not offer europe-west4, the backend's region; the tasks call the public URL, so the regions need not match |
| `BACKEND_ID` | `studio-1` | App Hosting backend / Cloud Run service (`firebase apphosting:backends:list`); empty skips the `run.invoker` grant |
| `BACKEND_REGION` | `europe-west4` | Region of that service |
| `APP_URL` | `https://storypic.rcnx.io` | Public URL; the tasks call `$APP_URL/api/internal/jobs/run` |
| `QUEUE_PREFIX` | empty | Prefix for queue ids (`JOBS_QUEUE_PREFIX`) |
| `INVOKER_SA_NAME` | `storypic-jobs-invoker` | Invoker service account name |
| `RUNTIME_SA` | `firebase-app-hosting-compute@<project>.iam.gserviceaccount.com` | The app's runtime service account |

It is idempotent: it enables the Cloud Tasks API, creates or updates the five
queues, creates the invoker service account if missing, and (re)applies the IAM
bindings. If a binding fails right after the account was created (IAM
propagation), run it again.

| Queue | Rate | Concurrent | Used by |
|-------|------|------------|---------|
| `ai-text` | 5/s | 10 | `manuscript.paginate` |
| `ai-image` | 5/s | 10 | `book.castSheet`, `book.pageArt`. Raised from 1/s, 5 (2026-11-03): page art took ~90 s with pages queued up to 60 s; watch the trace for RESOURCE_EXHAUSTED before raising further |
| `tts` | 2/s | 3 | `manuscript.narrate` |
| `render` | 2/s | 5 | coordinators (`book.prepareCast`, `book.illustrate`); PDF renders later |
| `mixam` | 1/s | 2 | print orders (print slice) |

Queue retries are short (5 attempts, 30 s → 10 min): the runner retries failed
work itself; queue retries only redeliver when a delivery was not handled (409
`LEASE_HELD` while another runner holds the job, or a 5xx).

IAM it grants: the runtime account gets `roles/cloudtasks.enqueuer` (project)
and `roles/iam.serviceAccountUser` on the invoker; the Cloud Tasks service agent
gets `roles/iam.serviceAccountTokenCreator` on the invoker; the invoker gets
`roles/run.invoker` on the backend service.

### 9.2 Env values (already in `apphosting.yaml`)

| Variable | Value |
|----------|-------|
| `JOBS_DISPATCHER` | `cloud-tasks` |
| `JOBS_TASKS_PROJECT` | `studio-6508342045-13669` |
| `JOBS_TASKS_LOCATION` | `europe-west1` |
| `JOBS_RUN_URL` | `https://storypic.rcnx.io/api/internal/jobs/run` (also the OIDC audience) |
| `JOBS_INVOKER_SERVICE_ACCOUNT` | `storypic-jobs-invoker@studio-6508342045-13669.iam.gserviceaccount.com` |
| `JOBS_QUEUE_PREFIX`, `JOBS_OIDC_AUDIENCE` | unset (no prefix; audience = run URL) |

If you change `REGION`, `APP_URL`, `QUEUE_PREFIX` or the account name, change
`apphosting.yaml` to match (the script prints the values).

### 9.3 Check it works

After the deploy, a Book created through `POST /api/books` should move from
`illustrating` to `ready`. In the console: Cloud Tasks → queues show dispatches;
Firestore `jobs` documents move `queued → running → succeeded`. A job stuck in
`queued` means dispatch failed: check the app logs for `[jobs] Failed to
dispatch` (usually a missing queue or IAM binding; `Cannot find module` means
the Cloud Tasks client was bundled, see below). A story stuck in `finishing`
recovers by itself: the play screen asks `POST /api/stories/{id}/finish` every
45 s, which re-dispatches a finish job that is still `queued`.

The Cloud Tasks client (`@google-cloud/tasks`, `google-gax`) must stay in
`serverExternalPackages` in `next.config.ts`, with its JSON files in
`outputFileTracingIncludes`: it loads them through computed requires that the
bundler and file tracing cannot follow. CI's `scripts/check-standalone-runtime.mjs`
loads it from `.next/standalone` after every build.

---

## 10. Trial-data reset (with the slice 5.4 release)

Slice 5.4 moves every client to the new Story routes and deletes the old
creation flows, story sessions and old storybook views; trial user data is reset
rather than migrated (`docs/architecture/REVIEW_PLAN.md`). Families, children,
characters and all curated configuration stay. **Order: export config → deploy →
reset**, once, in the 5.4 release window.

Between the deploy and the reset the old documents are harmless: the app and the
Book pipeline treat a `stories` document without `schemaVersion: 2` as not found
(lists leave it out), and the 5.4 rules deny clients every read and write of
`storySessions`, `children/*/sessions`, old story documents and their
`storybooks`. Keep the window short anyway: the reset is what empties the lists.

### 10.1 What it deletes and keeps

| Deleted (with every subcollection) | Kept |
|------------------------------------|------|
| `storySessions`, `children/{id}/sessions` | `users` (+ addresses), `children`, `characters` |
| `stories` (turns, legacy `storybooks` + pages, `outputs`, `shareTokens`) | All config: `systemConfig`, `config`, `storyGenerators`, `storyTypes`, `storyOutputTypes`, `imageStyles`, `printLayouts`, `printProducts`, `products`, `prices`, `promptConfigs`, `storyPhases`, `answerAnimations`, `helpWizards`, `emailTemplates` |
| `storyBooks`, `printStoryBooks` | `aiFlowLogs`, `aiRunTraces`, `tickets`, `feedback` |
| `manuscripts`, `books`, `jobs`, `shareLinks` | `entitlementLedgers` — unless `--reset-allowances` |
| | `printOrders` — unless `--include-orders` |

**Why allowances are kept by default**: a ledger holds what a family bought or was
granted, not trial content; resetting it would hand back used free allowances and
wipe purchases. Pass `--reset-allowances` only when the owner wants every family
back on the free tier. **Print orders** are records tied to Mixam (and money);
delete them only deliberately with `--include-orders`.

### 10.2 Steps

1. **Export curated config** before anything changes (the reset script refuses to
   run without it):
   ```bash
   node scripts/export-config.mjs            # writes seed/config/ (+ _manifest.json)
   ```
2. **Deploy 5.4**: merge the PR (App Hosting builds and rolls out `main`, §1) and
   deploy the rules with it:
   ```bash
   firebase deploy --only firestore:rules --project <projectId>
   ```
   Smoke-test: a child can pick a mode, answer a question and see the next one.
3. **Dry run** against production (counts per collection; nothing is written):
   ```bash
   FIREBASE_SERVICE_ACCOUNT_KEY="$(cat sa.json)" node scripts/reset-trial-data.mjs
   ```
4. **Delete**, naming the project explicitly (it must match the credentials' project):
   ```bash
   FIREBASE_SERVICE_ACCOUNT_KEY="$(cat sa.json)" node scripts/reset-trial-data.mjs \
     --confirm --project <projectId> [--storage --bucket <bucket>] [--reset-allowances] [--include-orders]
   ```
   `--storage` also deletes the Storage prefixes of the deleted documents
   (`stories/{id}/`, `storybook_printables/{id}/`, `books/{id}/`, `manuscripts/{id}/`,
   `print_storybooks/{id}/`). Children's and characters' photos and avatars are kept.
5. Check the summary line (`Deleted N documents. Kept: …`) and open the app: children
   and characters are there, story and book lists are empty, and a new story can be
   made end to end (mode → turns → complete → Form + Style → Book).

Options: `--export-dir <dir>` (export elsewhere), `--skip-export-check` (no export
needed, e.g. against an emulator). Deletes run in batches of 400 with exponential
backoff. Tested against the emulator by `npm run test:reset`.

---

## 11. Auth email links on our domain

Password reset emails are sent by the app (`POST /api/auth/password-reset`, Microsoft Graph, the
sender in `systemConfig/email`) with links to `https://storypic.rcnx.io/auth/action`. Nothing to
configure in Firebase: this project may not change Firebase's email templates (setting the
action URL fails with `EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`), which is why the app sends its own.

- `APP_BASE_URL` (optional, default `https://storypic.rcnx.io`) is the site the links point at.
- Project settings → General → **Public-facing name** (`StoryPic Kids`) still names the app in
  any email Firebase itself sends.
- Test: "Forgot password?" on `/login` → the email comes from the StoryPic sender and its button
  opens `storypic.rcnx.io/auth/action?mode=resetPassword…`.

## 12. Likeness migration and rules (the slice 5.7b release)

Slice 5.7b moves every page that changes a child or character onto the routes and makes the rules refuse
browser writes. Do these in order, right after the App Hosting rollout of 5.7b is live:

1. **Rules**: deploy the Firestore and Storage rules together. Deploying them before the app is live breaks
   the old pages, which still write from the browser.

   ```bash
   firebase deploy --only firestore:rules,storage --project studio-6508342045-13669
   ```

2. **Migration**: copy the old fields into the target ones (dry run first).

   ```bash
   node scripts/migrate-likeness.mjs                                          # dry run: counts per collection
   node scripts/migrate-likeness.mjs --confirm --project studio-6508342045-13669
   ```

Do not run the migration before the 5.7b app is live: an old page writing only the old fields would be
overridden by a migrated `likeness.*` value.

It copies `ownerParentUid` → `ownerUid`, `photos` → `likeness.photos`, `imageDescription` →
`likeness.appearance`, `canonicalImageUrl` → `likeness.portrait`, `avatarUrl` → `likeness.avatar`
(placeholder URLs dropped) and `avatarAnimationUrl` → `likeness.avatarAnimation`, and stamps
`likenessMigratedAt`. Target fields win, so a second run changes nothing. The old fields stay (the
server still mirrors into them for the mobile app) until a later release removes them.

The animated avatar (`likeness.animate`) uses `FAL_KEY` (already mounted in `apphosting.yaml`), or
`config/aiModels` `purposes['likeness.animate']` set to a `veo-…` model with Veo enabled on the Gemini key.
Without either, avatars are still drawn; only the animation is skipped (the job fails with
`ANIMATION_NOT_CONFIGURED`).

## 13. AI request log retention (the #117 release)

The privacy notice says AI request logs are kept for 90 days (`LEGAL.aiLogRetentionDays` in
`src/lib/legal.ts`). Every new `aiFlowLogs` document carries `expireAt`; Firestore deletes it once a
TTL policy is on that field. Turn the policy on once per project:

```bash
gcloud firestore fields ttls update expireAt --collection-group=aiFlowLogs --enable-ttl --project=<project>
```

Logs written before #117 have no `expireAt` and TTL never touches them. Remove them once with the
admin cleanup (Admin → Cleanup, AI logs older than 90 days), repeated until it finds none (it takes
500 a pass).

## 14. Entitlement lots and the Free plan (purchasing 1b and 1c)

A family's allowances are dated lots, and the free plan every new family starts with is the active
product of kind `free` in Admin → Products, not a code constant. Without one, **new families can make
nothing** (the server logs `no active free product`). The 1b conversion of old ledgers ran on
2026-12-15; old-shape ledgers are no longer read.

With the 1c release (picture Style slots and product sets), in Admin → Products **as soon as it is
live** (`/api/health` shows the new version; the fields do not exist before):

1. Edit the Free product: set **Set** to Plans, and add a grant of 3 **Picture Style slots**
   (`lifetime`). Until then no family can start a new picture Style (the old fixed limit of 3 is
   gone); existing Styles keep working. Every family, old and new, gets the slots on its next read.
2. Edit every other product shown under "No set yet" and choose its set (a print-linked product goes
   in Printed books).
3. **Before turning on `purchasing`** (any family, even just your own): add a grant of 1 **Child
   slots** (`lifetime`) to the Free product, and 2 to the first paid plan when it exists. With the
   flag on and no `child_slots` grant, a family can add no child and start no story. A family that
   already has more children than its slots is asked to pause the extra ones on its Children page.
4. **Before turning on `purchasing` for anyone else** (the 1c-3 release): add a grant of **AI credits**
   (`lifetime`) to the Free product, for example 30. With the flag on and no credits, a family cannot
   add or change photos, refresh a likeness, draw a new avatar, make the dance, add a character, test a
   pronunciation, preview or clone a voice. Credit prices and the safety cap (default 60 AI actions an
   hour, 300 a day per family) are on Admin → AI costs. The flag also turns on the safety cap, which
   counts story turns.
5. **Stripe keys** (needed for card payment and for the Publish to Stripe button, which shows only
   when the server has a key): in the Stripe dashboard (test mode first) copy the secret key, and add a
   webhook endpoint `https://storypic.rcnx.io/api/webhooks/stripe` for `checkout.session.completed`
   and `charge.refunded` and copy its signing secret. Store both with
   `firebase apphosting:secrets:set STRIPE_SECRET_KEY` and `… STRIPE_WEBHOOK_SECRET` (say yes to
   granting the backend access) **before** the release that lists them in `apphosting.yaml` deploys.
6. **As soon as the 1c-4 release is live** (Stripe ids): click **Publish to Stripe** on every
   product sold by card, at least each printed-book product. Card payment for a print order now uses
   the price's published Stripe Price and answers "isn't set up for card payment yet" until it is
   published; paying with print credits is unaffected. Ids are kept per Stripe mode, so **publish
   everything again after switching `STRIPE_SECRET_KEY` from test to live**. A published price keeps
   its amount: to change it, add a new price, publish, and switch the old one off. See
   `docs/PRODUCTS.md` §"Stripe".
7. **Plans (phase 3a)**, before anyone subscribes: in the Stripe dashboard add three events to the
   webhook endpoint: `invoice.paid`, `customer.subscription.updated` and
   `customer.subscription.deleted`. Turn on the **Customer portal** (Settings → Billing → Customer
   portal: allow updating the payment method, viewing invoices and cancelling at the end of the
   period; leave **switching plans and changing quantities off**, because families change plan and
   add-ons on our Plan page (D22) and the portal cannot change a subscription with an add-on), in
   test mode and again in live mode. Then make a product in the **Plans** set, kind
   subscription, monthly, with its grants (monthly units as `per_period`; slots as `lifetime`, which
   last while the plan runs, including 2 **Child slots**), give it a GBP monthly price and **Publish
   to Stripe**.
8. **Extra child (phase 3c)**: make a product in the **Top-ups** set, kind subscription, monthly,
   named e.g. "Extra child", with 1 **Child slot** (`lifetime`) and the child's own monthly
   allowance (`per_period`, D17), a GBP monthly price, and **Publish to Stripe**. It shows on the
   Plan page only for families on a plan.
9. **Premium features (phase 3d)**, before `purchasing` goes on for anyone else: add **Narrator voice
   clone** and **Dancing avatar** (1 each, `lifetime`) to every paid plan product. Leave them off
   Free. A family without them cannot clone a voice, and a new avatar stays still. Then add at least
   one ready-made animation at **Admin → Waiting animations**, by uploading a file or with
   **Generate one** (describe a character; it takes a few minutes and needs the video key the dance
   uses). The first ready one becomes the default; without
   one, children without their own dance see their still picture while they wait.
10. **Gifts (phase 4a)**: in Admin → Products make the gift products (Gifts set; months of a plan,
    or a bundle), add a GBP price and **Publish to Stripe**. The webhook already receives
    `checkout.session.completed` and `charge.refunded`, so it needs no change. `/gifts` is open to
    anyone once `purchasing` is on for everyone (signed-in visitors see their own flag). Families use
    codes on the Plan page or at `/gift/{code}` (phase 4b); a credit for a paying family is a Stripe
    customer balance transaction, which needs no webhook event.
11. **Gift disputes (phase 4c)**: in the Stripe dashboard add the event `charge.dispute.created` to
    the webhook endpoint (test and live), so a disputed gift is voided and what it gave is taken
    back. Refunds already arrive as `charge.refunded`.

## 15. MCP server for writers and admins

The MCP endpoint is `https://storypic.rcnx.io/api/mcp`, with its OAuth server on the same origin
(`src/server/mcp/`). It needs no new secret. `APP_BASE_URL` (default `https://storypic.rcnx.io`) is
the issuer and resource URL, so it must be the public origin clients use.

Turn on TTL for the short-lived MCP records and the audit log, once per project:

```bash
for c in mcpTokens mcpAuthCodes mcpConfirms adminActions storyTests; do
  gcloud firestore fields ttls update expireAt --collection-group=$c --enable-ttl --project=<project>
done
```

Without it nothing breaks (expired records are refused by their `expireAt`), but they pile up.

To connect from claude.ai: Settings → Connectors → Add custom connector, URL
`https://storypic.rcnx.io/api/mcp`, no client ID. Claude signs in with its published client
identity (CIMD). The account that allows it must have the writer or admin claim
(`scripts/set-admin.mjs`). From Claude Code: `claude mcp add --transport http storypic https://storypic.rcnx.io/api/mcp`,
then `/mcp` to sign in. Connections are listed and ended at Admin → MCP Connections.

## 16. Parent emails: the daily and weekly runs (one-time, owner)

The daily "new books to check" email and the weekly summary are sent by
`POST /api/internal/parent-emails/digest`, which accepts the same OIDC token as the job runner
(§9). Both emails are off until a family turns them on, so the jobs send nothing until then.
Create two Cloud Scheduler jobs once (as a project owner):

```bash
PROJECT=studio-6508342045-13669
SA=storypic-jobs-invoker@$PROJECT.iam.gserviceaccount.com
URL=https://storypic.rcnx.io/api/internal/parent-emails/digest
AUD=https://storypic.rcnx.io/api/internal/jobs/run   # JOBS_OIDC_AUDIENCE, default JOBS_RUN_URL

gcloud services enable cloudscheduler.googleapis.com --project=$PROJECT
gcloud scheduler jobs create http parent-emails-daily --project=$PROJECT --location=europe-west1 \
  --schedule="0 7 * * *" --time-zone="Europe/London" --uri=$URL --http-method=POST \
  --headers=Content-Type=application/json --message-body='{"period":"daily"}' \
  --oidc-service-account-email=$SA --oidc-token-audience=$AUD
gcloud scheduler jobs create http parent-emails-weekly --project=$PROJECT --location=europe-west1 \
  --schedule="0 8 * * 0" --time-zone="Europe/London" --uri=$URL --http-method=POST \
  --headers=Content-Type=application/json --message-body='{"period":"weekly"}' \
  --oidc-service-account-email=$SA --oidc-token-audience=$AUD
```

Check one with `gcloud scheduler jobs run parent-emails-daily --location=europe-west1 --project=$PROJECT`:
the request log shows `{ period, families, sent, skipped }`. A second run the same day sends nothing.
The ask, order and picture-style emails need no setup: they go out when the change happens.

## 17. Closing accounts: the daily deletion run (one-time, owner)

A closed account is deleted 30 days after the parent closes it, by
`POST /api/internal/account-closures/run` with the job runner's OIDC token (§9). It needs
`ELEVENLABS_API_KEY` (to delete a family's cloned voices) and Stripe (to end a plan still running).
Create the Cloud Scheduler job once (as a project owner):

```bash
PROJECT=studio-6508342045-13669
SA=storypic-jobs-invoker@$PROJECT.iam.gserviceaccount.com
URL=https://storypic.rcnx.io/api/internal/account-closures/run
AUD=https://storypic.rcnx.io/api/internal/jobs/run   # JOBS_OIDC_AUDIENCE, default JOBS_RUN_URL

gcloud scheduler jobs create http account-closures-daily --project=$PROJECT --location=europe-west1 \
  --schedule="0 3 * * *" --time-zone="Europe/London" --uri=$URL --http-method=POST \
  --oidc-service-account-email=$SA --oidc-token-audience=$AUD
```

Check it with `gcloud scheduler jobs run account-closures-daily --location=europe-west1 --project=$PROJECT`:
the request log shows `{ due, erased, failed }`; with no account past its 30 days, `due` is 0.
