# Data Recovery Runbook

> Last Updated: 2026-12-23

How to get StoryPic data back after it has been deleted or damaged, and how to check that everything
that belongs with it came back too.

## What can be recovered

| Source | What it covers | How far back | Granularity |
|--------|----------------|--------------|-------------|
| Firestore point-in-time recovery (PITR) | the whole `(default)` database | 7 days | any whole minute |
| Firestore scheduled backups | the whole `(default)` database | as long as each backup is kept | the moment the backup ran |
| Storage soft delete (`studio-6508342045-13669.firebasestorage.app`) | deleted or overwritten files | 7 days | one file version |

**State on 2026-12-23:** Andrew chose 7-day PITR and **no scheduled backups**, so damage noticed more
than 7 days later cannot be undone from Firestore. Storage soft delete is **on** for 7 days; object
versioning is off. The backups row above applies only if a schedule is added later.

Firestore never restores in place. A PITR clone or a backup restore always creates a **new, separate
database**. Getting one story, one family or one collection back means copying from that new database
into the live one, which is what `scripts/recovery/restore-check.mjs` does.

## When to use it

- A script, admin page or bug deleted or overwrote records (the 15 Dec 2026 Cleanup is the example).
- A parent reports a story, child or book is missing and the logs show it existed.
- A migration went wrong and needs to be undone for some or all documents.

Not for: undoing a parent's own deliberate deletion (privacy: see below), or rolling back the whole
app; restoring the whole live database over itself is not possible and not wanted.

## Steps

1. **Find the time** just before the damage (logs, `updatedAt` fields). Note it in UTC.
2. **Make the recovered copy** in a new database, e.g. `restore-20261223`:
   - From PITR: `gcloud firestore databases clone --source-database='projects/studio-6508342045-13669/databases/(default)' --snapshot-time=2026-12-23T05:10:00Z --destination-database=restore-20261223`
   - From a backup: `gcloud firestore backups list --location=eur3`, then
     `gcloud firestore databases restore --source-backup=<backup name> --destination-database=restore-20261223`
   This creates a billable database; delete it when finished.
3. **Plan (read only):**
   ```bash
   node scripts/recovery/restore-check.mjs --source restore-20261223 --scope story:<storyId> --report plan.json
   ```
   Scopes: `story:<id>`, `user:<uid>` (a whole family), `child:<id>`, `book:<id>`, `doc:<path>`, `all`.
   Several `--scope` flags can be given.
4. **Review the plan with Andrew.** It lists every document that will be written, why each is included,
   documents the set points at that are missing, and storage files that are soft-deleted or gone.
5. **Apply**, only with Andrew's go-ahead:
   ```bash
   node scripts/recovery/restore-check.mjs --source restore-20261223 --scope story:<storyId> --apply --allow-live [--restore-files] [--overwrite]
   ```
   Without `--overwrite` it only creates documents that are missing, so anything edited since is kept.
   It re-checks afterwards and exits 0 only when everything in scope is present and identical.
6. **Delete the recovered database**: `gcloud firestore databases delete --database=restore-20261223`.

## How linked data is found

The script does not keep a list of collections or owner fields, because that is what went wrong on
15 Dec (the `turns` subcollection was unknown, and `parentUid` was checked where stories use
`ownerUid`). It reads every collection and subcollection of the recovered copy, takes each scoped
document with its whole subtree, then repeatedly adds any document whose fields mention an id already
included (with its subtree) until nothing new turns up. Documents the set refers to but does not own,
such as a story's child or story type, are checked for existence in the live database and reported if
missing. Storage files are matched by URLs in the documents and by path segments equal to an included id.

Test: `firebase emulators:exec --only firestore --project demo-restore "node scripts/recovery/restore-check.test.mjs"` (needs Java 21).

## Privacy

PITR keeps a deleted child's data for up to 7 days; backups, if a schedule is ever added, keep it for
their retention period. The privacy page should say so; the wording is for Andrew to approve.
