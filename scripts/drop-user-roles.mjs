#!/usr/bin/env node
/**
 * One-off cleanup after roles became custom claims only (issue #134). Removes
 * the `roles` map (and any flat `isAdmin` / `isWriter` field) from every
 * `users/{uid}` document. Nothing reads them: the server, the security rules
 * and the client read the claim, and the admin Users page reads it through
 * `GET /api/admin/users/roles`.
 *
 * Before anything is dropped, it lists each account whose document says
 * admin or writer but whose claim does not: the old toggles wrote only the
 * document, so that person never had the role. Grant it on the admin Users
 * page if they should.
 *
 *   node scripts/drop-user-roles.mjs                                   # DRY RUN: counts and mismatches only
 *   node scripts/drop-user-roles.mjs --confirm --project <projectId>   # write
 *
 * Credentials: FIREBASE_SERVICE_ACCOUNT_KEY (JSON), GOOGLE_APPLICATION_CREDENTIALS,
 * or GCLOUD_PROJECT with Application Default Credentials.
 */
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { initializeApp, getApps, getApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

export const DROPPED_FIELDS = ['roles', 'isAdmin', 'isWriter'];

/**
 * The plan for one user document: the fields to drop, and the roles the
 * document claims that the custom claim does not grant. Pure, so it is unit-tested.
 */
export function dropPlan(data, claims = {}) {
  const fields = DROPPED_FIELDS.filter((f) => data[f] !== undefined);
  const docSays = {
    admin: data.roles?.isAdmin === true || data.isAdmin === true,
    writer: data.roles?.isWriter === true || data.isWriter === true,
  };
  const notInClaim = [];
  if (docSays.admin && claims.isAdmin !== true) notInClaim.push('admin');
  if (docSays.writer && claims.isWriter !== true) notInClaim.push('writer');
  return { fields, notInClaim };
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

/** `claimsOf(uid)` returns the account's custom claims, or `{}` when the account is gone. */
export async function drop(db, claimsOf, { confirm }) {
  const snapshot = await db.collection('users').get();
  const mismatches = [];
  let toDrop = 0;
  let batch = db.batch();
  let pending = 0;
  for (const doc of snapshot.docs) {
    const data = doc.data();
    const plan = dropPlan(data, await claimsOf(doc.id));
    if (plan.notInClaim.length) mismatches.push({ uid: doc.id, email: data.email ?? null, roles: plan.notInClaim });
    if (plan.fields.length === 0) continue;
    toDrop += 1;
    if (!confirm) continue;
    batch.update(doc.ref, Object.fromEntries(plan.fields.map((f) => [f, FieldValue.delete()])));
    pending += 1;
    if (pending === 400) {
      await batch.commit();
      batch = db.batch();
      pending = 0;
    }
  }
  if (confirm && pending) await batch.commit();
  return { documents: snapshot.size, toDrop, mismatches };
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const app = initAdmin();
  const project = app.options.projectId ?? process.env.GCLOUD_PROJECT ?? null;
  if (args.confirm && args.project !== project) {
    console.error(`[drop-user-roles] --confirm needs --project matching the credentials' project (${project ?? 'unknown'}). Nothing written.`);
    return 2;
  }
  console.log(`[drop-user-roles] ${args.confirm ? 'WRITING' : 'DRY RUN (nothing is written)'} in project ${project ?? 'unknown'}`);
  const auth = getAuth(app);
  const claimsOf = async (uid) => {
    try {
      return (await auth.getUser(uid)).customClaims ?? {};
    } catch (error) {
      if (error?.code === 'auth/user-not-found') return {};
      throw error;
    }
  };
  const result = await drop(getFirestore(app), claimsOf, { confirm: args.confirm });
  for (const m of result.mismatches) {
    console.warn(`[drop-user-roles] ${m.email ?? m.uid} (uid ${m.uid}): document says ${m.roles.join(' and ')}, claim does not — never had the role`);
  }
  console.log(`[drop-user-roles] users: ${result.toDrop} of ${result.documents} ${args.confirm ? 'cleaned' : 'to clean'}, ${result.mismatches.length} document-only role(s) listed above`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().then((code) => process.exit(code), (error) => {
    console.error('[drop-user-roles]', error);
    process.exit(1);
  });
}
