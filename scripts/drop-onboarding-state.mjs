#!/usr/bin/env node
/**
 * One-off cleanup after the first-book checklist was removed (the parent home replaces it). Moves
 * the tips a family has seen from `users/{uid}.onboardingState.tipsSeen` to `users/{uid}.tipsSeen`
 * and drops `onboardingState`. A family that had finished or dismissed the checklist never saw the
 * tips (they were held back for returning families), so both are marked seen for them: nothing
 * changes for anyone.
 *
 *   node scripts/drop-onboarding-state.mjs                                   # DRY RUN: counts only
 *   node scripts/drop-onboarding-state.mjs --confirm --project <projectId>   # write
 *
 * Credentials: FIREBASE_SERVICE_ACCOUNT_KEY (JSON), GOOGLE_APPLICATION_CREDENTIALS,
 * or GCLOUD_PROJECT with Application Default Credentials.
 */
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { initializeApp, getApps, getApp, cert, applicationDefault } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

export const TIP_IDS = ['storyCreation', 'artGeneration'];

/**
 * The update for one user document, or null when it has no `onboardingState`. Keeps any
 * `tipsSeen` already written by `POST /api/user/tips/{tipId}`. Pure, so it is unit-tested.
 */
export function migrationPatch(data) {
  const state = data.onboardingState;
  if (state === undefined) return null;
  const tipsSeen = { ...(state?.tipsSeen ?? {}), ...(data.tipsSeen ?? {}) };
  if (state?.dismissed || state?.completedAtMs) for (const tip of TIP_IDS) tipsSeen[tip] = true;
  const kept = Object.fromEntries(Object.entries(tipsSeen).filter(([, seen]) => seen === true));
  return { tipsSeen: kept, onboardingState: 'DELETE' };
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
  const snapshot = await db.collection('users').get();
  let changed = 0;
  let batch = db.batch();
  let pending = 0;
  for (const doc of snapshot.docs) {
    const patch = migrationPatch(doc.data());
    if (!patch) continue;
    changed += 1;
    if (!confirm) continue;
    batch.update(doc.ref, { tipsSeen: patch.tipsSeen, onboardingState: FieldValue.delete() });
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
    console.error(`[drop-onboarding-state] --confirm needs --project matching the credentials' project (${project ?? 'unknown'}). Nothing written.`);
    return 2;
  }
  console.log(`[drop-onboarding-state] ${args.confirm ? 'WRITING' : 'DRY RUN (nothing is written)'} in project ${project ?? 'unknown'}`);
  const result = await migrate(getFirestore(app), { confirm: args.confirm });
  console.log(`[drop-onboarding-state] users: ${result.changed} of ${result.documents} ${args.confirm ? 'moved' : 'to move'}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().then((code) => process.exit(code), (error) => {
    console.error('[drop-onboarding-state]', error);
    process.exit(1);
  });
}
