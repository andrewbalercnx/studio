#!/usr/bin/env node
/**
 * One-off step for "Keep a friend": a story-made character now comes back in a child's stories only
 * once the child kept it (`characters.keep`). Characters made before that came back without being
 * asked, so this marks every existing story-made character as kept: nothing a family has disappears.
 * New ones are asked about at the end of their story.
 *
 *   node scripts/keep-story-characters.mjs                                   # DRY RUN: counts only
 *   node scripts/keep-story-characters.mjs --confirm --project <projectId>   # write
 *
 * Credentials: FIREBASE_SERVICE_ACCOUNT_KEY (JSON), GOOGLE_APPLICATION_CREDENTIALS,
 * or GCLOUD_PROJECT with Application Default Credentials.
 */
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { initializeApp, getApps, getApp, cert, applicationDefault } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

/** Whether a character needs marking kept: story-made, not deleted, never answered. Pure, so it is unit-tested. */
export function needsKeep(data) {
  return data.origin === 'story' && (data.deletedAt === undefined || data.deletedAt === null) && data.keep !== 'kept' && data.keep !== 'declined';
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
  const snapshot = await db.collection('characters').where('origin', '==', 'story').get();
  let changed = 0;
  let batch = db.batch();
  let pending = 0;
  for (const doc of snapshot.docs) {
    if (!needsKeep(doc.data())) continue;
    changed += 1;
    if (!confirm) continue;
    batch.update(doc.ref, { keep: 'kept', keepAt: FieldValue.serverTimestamp() });
    pending += 1;
    if (pending === 400) {
      await batch.commit();
      batch = db.batch();
      pending = 0;
    }
  }
  if (confirm && pending) await batch.commit();
  return { documents: snapshot.size, changed };
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const app = initAdmin();
  const project = app.options.projectId ?? process.env.GCLOUD_PROJECT ?? null;
  if (args.confirm && args.project !== project) {
    console.error(`[keep-story-characters] --confirm needs --project matching the credentials' project (${project ?? 'unknown'}). Nothing written.`);
    return 2;
  }
  console.log(`[keep-story-characters] ${args.confirm ? 'WRITING' : 'DRY RUN (nothing is written)'} in project ${project ?? 'unknown'}`);
  const result = await migrate(getFirestore(app), { confirm: args.confirm });
  console.log(`[keep-story-characters] story-made characters: ${result.changed} of ${result.documents} ${args.confirm ? 'marked kept' : 'to mark kept'}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().then((code) => process.exit(code), (error) => {
    console.error('[keep-story-characters]', error);
    process.exit(1);
  });
}
