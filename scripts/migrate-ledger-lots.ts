#!/usr/bin/env -S npx tsx
/**
 * Phase 1b of purchasing (docs/sprints/purchasing/PLAN.md): run once, right after the merge.
 * Creates the Free plan product (1 story and 2 books, once) if no active product of kind `free`
 * exists, and rewrites every entitlement ledger still in the old balance shape as dated lots.
 * Safe to run twice: a converted ledger and an existing free plan are left alone.
 *
 *   npx tsx scripts/migrate-ledger-lots.ts                                   # DRY RUN: counts only
 *   npx tsx scripts/migrate-ledger-lots.ts --confirm --project <projectId>   # write
 *
 * Credentials: FIREBASE_SERVICE_ACCOUNT_KEY (JSON), GOOGLE_APPLICATION_CREDENTIALS,
 * or GCLOUD_PROJECT with Application Default Credentials.
 */
import 'dotenv/config';
import { applicationDefault, cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { migrateLedgerLots } from '../src/server/entitlements/migrate-lots';

function parseArgs(argv: string[]) {
  const args = { confirm: false, project: null as string | null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--confirm') args.confirm = true;
    else if (argv[i] === '--project') args.project = argv[++i] ?? null;
    else throw new Error(`Unknown argument: ${argv[i]}`);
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

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  const app = initAdmin();
  const project = app.options.projectId ?? process.env.GCLOUD_PROJECT ?? null;
  if (args.confirm && args.project !== project) {
    console.error(`[migrate-ledger-lots] --confirm needs --project matching the credentials' project (${project ?? 'unknown'}). Nothing written.`);
    return 2;
  }
  console.log(`[migrate-ledger-lots] ${args.confirm ? 'WRITING' : 'DRY RUN (nothing is written)'} in project ${project ?? 'unknown'}`);
  const report = await migrateLedgerLots(getFirestore(app), { confirm: args.confirm, now: new Date() });
  console.log(`[migrate-ledger-lots] free plan: ${report.freePlan}`);
  console.log(`[migrate-ledger-lots] ledgers: ${report.converted} of ${report.ledgers} ${args.confirm ? 'converted' : 'to convert'}`);
  return 0;
}

main().then((code) => process.exit(code), (error) => {
  console.error('[migrate-ledger-lots]', error);
  process.exit(1);
});
