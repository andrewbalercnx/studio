#!/usr/bin/env node
/**
 * One-off cleanup after the old storybook share page was removed (a Book's own link, `books.share`,
 * replaces it). Deletes every `shareLinks/{shareId}` document and every
 * `stories/{storyId}/shareTokens/{tokenId}` document. Nothing reads them any more: the route that
 * wrote and read them is gone, and the links they stood for already led to nothing after the
 * trial-data reset.
 *
 *   node scripts/drop-old-share-links.mjs                                   # DRY RUN: counts only
 *   node scripts/drop-old-share-links.mjs --confirm --project <projectId>   # delete
 *
 * Credentials: FIREBASE_SERVICE_ACCOUNT_KEY (JSON), GOOGLE_APPLICATION_CREDENTIALS,
 * or GCLOUD_PROJECT with Application Default Credentials.
 */
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { initializeApp, getApps, getApp, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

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

async function deleteAll(db, docs, confirm) {
  if (!confirm) return docs.length;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = db.batch();
    for (const doc of docs.slice(i, i + 400)) batch.delete(doc.ref);
    await batch.commit();
  }
  return docs.length;
}

export async function drop(db, { confirm }) {
  const [links, tokens] = await Promise.all([db.collection('shareLinks').get(), db.collectionGroup('shareTokens').get()]);
  return {
    shareLinks: await deleteAll(db, links.docs, confirm),
    shareTokens: await deleteAll(db, tokens.docs, confirm),
  };
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const app = initAdmin();
  const project = app.options.projectId ?? process.env.GCLOUD_PROJECT ?? null;
  if (args.confirm && args.project !== project) {
    console.error(`[drop-old-share-links] --confirm needs --project matching the credentials' project (${project ?? 'unknown'}). Nothing deleted.`);
    return 2;
  }
  console.log(`[drop-old-share-links] ${args.confirm ? 'DELETING' : 'DRY RUN (nothing is deleted)'} in project ${project ?? 'unknown'}`);
  const result = await drop(getFirestore(app), { confirm: args.confirm });
  const verb = args.confirm ? 'deleted' : 'to delete';
  console.log(`[drop-old-share-links] shareLinks: ${result.shareLinks} ${verb}; shareTokens: ${result.shareTokens} ${verb}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().then((code) => process.exit(code), (error) => {
    console.error('[drop-old-share-links]', error);
    process.exit(1);
  });
}
