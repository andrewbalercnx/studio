#!/usr/bin/env node
/**
 * One-off cleanup after the parent startup tour was removed (the guided setup replaces it). Deletes
 * the tour itself (`helpWizards/parent-complete-guide`), removes the `isDefaultStartup` flag from
 * every other help wizard, and removes `hasCompletedStartupWizard` from every `users/{uid}`
 * document. Nothing reads any of them now.
 *
 *   node scripts/drop-startup-tour.mjs                                   # DRY RUN: counts only
 *   node scripts/drop-startup-tour.mjs --confirm --project <projectId>   # write
 *
 * Credentials: FIREBASE_SERVICE_ACCOUNT_KEY (JSON), GOOGLE_APPLICATION_CREDENTIALS,
 * or GCLOUD_PROJECT with Application Default Credentials.
 */
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { initializeApp, getApps, getApp, cert, applicationDefault } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

export const TOUR_ID = 'parent-complete-guide';

/**
 * What happens to one document: `delete` (the tour), `drop` with the fields to remove, or
 * nothing. Pure, so it is unit-tested.
 */
export function cleanupPlan(collection, id, data) {
  if (collection === 'helpWizards' && id === TOUR_ID) return { action: 'delete' };
  const field = collection === 'helpWizards' ? 'isDefaultStartup' : 'hasCompletedStartupWizard';
  return data[field] !== undefined ? { action: 'drop', fields: [field] } : { action: 'none' };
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

export async function cleanup(db, { confirm }) {
  const counts = { deleted: 0, cleaned: 0, documents: 0 };
  let batch = db.batch();
  let pending = 0;
  for (const collection of ['helpWizards', 'users']) {
    const snapshot = await db.collection(collection).get();
    counts.documents += snapshot.size;
    for (const doc of snapshot.docs) {
      const plan = cleanupPlan(collection, doc.id, doc.data());
      if (plan.action === 'none') continue;
      if (plan.action === 'delete') counts.deleted += 1;
      else counts.cleaned += 1;
      if (!confirm) continue;
      if (plan.action === 'delete') batch.delete(doc.ref);
      else batch.update(doc.ref, Object.fromEntries(plan.fields.map((f) => [f, FieldValue.delete()])));
      pending += 1;
      if (pending === 400) {
        await batch.commit();
        batch = db.batch();
        pending = 0;
      }
    }
  }
  if (confirm && pending) await batch.commit();
  return counts;
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const app = initAdmin();
  const project = app.options.projectId ?? process.env.GCLOUD_PROJECT ?? null;
  if (args.confirm && args.project !== project) {
    console.error(`[drop-startup-tour] --confirm needs --project matching the credentials' project (${project ?? 'unknown'}). Nothing written.`);
    return 2;
  }
  console.log(`[drop-startup-tour] ${args.confirm ? 'WRITING' : 'DRY RUN (nothing is written)'} in project ${project ?? 'unknown'}`);
  const result = await cleanup(getFirestore(app), { confirm: args.confirm });
  const verb = args.confirm ? '' : ' to';
  console.log(`[drop-startup-tour] of ${result.documents} documents: ${result.deleted}${verb} delete (the tour), ${result.cleaned}${verb} clean`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().then((code) => process.exit(code), (error) => {
    console.error('[drop-startup-tour]', error);
    process.exit(1);
  });
}
