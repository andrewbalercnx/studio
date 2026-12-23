#!/usr/bin/env node
/**
 * One-off step for hidden stories: the child's ✕ used to set a Story's status to `abandoned`
 * (with `abandonedAt`). It now puts the Story away instead (`hiddenAt`), keeping its status, and a
 * grown-up unhides or deletes it. This turns every `abandoned` Story into a hidden one: status back
 * to `creating`, `hiddenAt` from `abandonedAt`, `abandonedAt` removed. Nothing a family made is lost,
 * and each one shows in the parent's hidden list.
 *
 *   node scripts/hide-abandoned-stories.mjs                                   # DRY RUN: counts only
 *   node scripts/hide-abandoned-stories.mjs --confirm --project <projectId>   # write
 *
 * Credentials: FIREBASE_SERVICE_ACCOUNT_KEY (JSON), GOOGLE_APPLICATION_CREDENTIALS,
 * or GCLOUD_PROJECT with Application Default Credentials.
 */
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { initializeApp, getApps, getApp, cert, applicationDefault } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

/** The patch for one Story, or null when it needs none. Pure, so it is unit-tested. */
export function hidePatch(data, now) {
  if (data.status !== 'abandoned' && data.abandonedAt === undefined) return null;
  const patch = { abandonedAt: FieldValue.delete() };
  if (data.status === 'abandoned') {
    patch.status = 'creating';
    patch.pendingTurn = null;
    patch.hiddenAt = data.abandonedAt ?? data.hiddenAt ?? now;
  }
  return patch;
}

export function parseArgs(argv) {
  const args = { confirm: false, project: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--confirm') args.confirm = true;
    else if (arg === '--project') args.project = argv[++i];
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

function initAdmin() {
  if (getApps().length) return getApp();
  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    const key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
    return initializeApp({ credential: cert(key), projectId: key.project_id });
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return initializeApp({ credential: applicationDefault() });
  return initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT });
}

export async function migrate(db, { confirm }) {
  const snapshot = await db.collection('stories').get();
  const now = new Date();
  let hidden = 0;
  let cleaned = 0;
  let batch = db.batch();
  let pending = 0;
  for (const doc of snapshot.docs) {
    const patch = hidePatch(doc.data(), now);
    if (!patch) continue;
    if (patch.status) hidden += 1;
    else cleaned += 1;
    if (!confirm) continue;
    batch.update(doc.ref, patch);
    pending += 1;
    if (pending === 400) {
      await batch.commit();
      batch = db.batch();
      pending = 0;
    }
  }
  if (confirm && pending) await batch.commit();
  return { documents: snapshot.size, hidden, cleaned };
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const app = initAdmin();
  const project = app.options.projectId ?? process.env.GCLOUD_PROJECT ?? null;
  if (args.confirm && args.project !== project) {
    console.error(`[hide-abandoned-stories] --confirm needs --project matching the credentials' project (${project ?? 'unknown'}). Nothing written.`);
    return 2;
  }
  console.log(`[hide-abandoned-stories] ${args.confirm ? 'WRITING' : 'DRY RUN (nothing is written)'} in project ${project ?? 'unknown'}`);
  const result = await migrate(getFirestore(app), { confirm: args.confirm });
  const verb = args.confirm ? '' : ' to';
  console.log(`[hide-abandoned-stories] of ${result.documents} stories: ${result.hidden}${verb} hide, ${result.cleaned} more${verb} drop abandonedAt from`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().then((code) => process.exit(code), (error) => {
    console.error('[hide-abandoned-stories]', error);
    process.exit(1);
  });
}
