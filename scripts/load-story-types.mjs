#!/usr/bin/env node
/**
 * Load adventure story types from JSON files into the `storyTypes` catalogue.
 *
 *   node scripts/load-story-types.mjs <file.json|dir> [...] [--dry-run] [--force] [--status live|draft]
 *
 * Each file is one `storyTypes` document (docs/SCHEMA.md); its `id` field is
 * the document id and is not stored. The Sprint 5 types are in
 * docs/testing/creation-eval/2026-12-10-sprint5/story-types/.
 *
 *   --dry-run        print what would be written; write nothing
 *   --force          overwrite a story type that already exists (default: skip it)
 *   --status S       store with this status instead of the file's
 *
 * The document is checked as the server reads it (src/server/creation/story-types.ts):
 * it needs a name, arcTemplate.steps and promptConfig.roleDefinition.
 *
 * Credentials: as scripts/set-admin.mjs (FIREBASE_SERVICE_ACCOUNT_KEY,
 * GOOGLE_APPLICATION_CREDENTIALS, or application default with GCLOUD_PROJECT).
 */
import 'dotenv/config';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--') && a !== '--status'));
const statusIndex = args.indexOf('--status');
const statusOverride = statusIndex >= 0 ? args[statusIndex + 1] : null;
const paths = args.filter((a, i) => !a.startsWith('--') && (statusIndex < 0 || i !== statusIndex + 1));
const dryRun = flags.has('--dry-run');
const force = flags.has('--force');

if (paths.length === 0 || (statusOverride && !['live', 'draft'].includes(statusOverride))) {
  console.error('Usage: node scripts/load-story-types.mjs <file.json|dir> [...] [--dry-run] [--force] [--status live|draft]');
  process.exit(2);
}

async function files(path) {
  if (!(await stat(path)).isDirectory()) return [path];
  return (await readdir(path)).filter((f) => f.endsWith('.json')).sort().map((f) => join(path, f));
}

function check(file, doc) {
  const problems = [];
  if (typeof doc.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(doc.id)) problems.push('id must be lowercase letters, digits and dashes');
  if (typeof doc.name !== 'string' || !doc.name.trim()) problems.push('name is missing');
  if (!Array.isArray(doc.arcTemplate?.steps) || doc.arcTemplate.steps.length === 0) problems.push('arcTemplate.steps is missing');
  if (typeof doc.promptConfig?.roleDefinition !== 'string') problems.push('promptConfig.roleDefinition is missing');
  if (doc.ageFrom != null && doc.ageTo != null && doc.ageFrom > doc.ageTo) problems.push('ageFrom is above ageTo');
  if (problems.length) throw new Error(`${file}: ${problems.join('; ')}`);
}

function initAdmin() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    const key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
    return initializeApp({ credential: cert(key), projectId: key.project_id });
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return initializeApp({ credential: applicationDefault() });
  return initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT });
}

const docs = [];
for (const path of paths) {
  for (const file of await files(path)) {
    const doc = JSON.parse(await readFile(file, 'utf8'));
    check(file, doc);
    docs.push({ file, doc });
  }
}

const db = dryRun ? null : getFirestore(initAdmin());
for (const { file, doc } of docs) {
  const { id, createdAt: _c, updatedAt: _u, ...data } = doc;
  if (statusOverride) data.status = statusOverride;
  const label = `${id} (${data.name}, ages ${data.ageFrom ?? '–'}–${data.ageTo ?? '–'}, ${data.status})`;
  if (dryRun) {
    console.log(`would write storyTypes/${label} from ${file}`);
    continue;
  }
  const ref = db.collection('storyTypes').doc(id);
  const existing = await ref.get();
  if (existing.exists && !force) {
    console.log(`skipped storyTypes/${id}: it already exists (pass --force to overwrite)`);
    continue;
  }
  const stamps = existing.exists
    ? { createdAt: existing.get('createdAt') ?? FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }
    : { createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() };
  await ref.set({ ...data, ...stamps });
  console.log(`${existing.exists ? 'replaced' : 'created'} storyTypes/${label}`);
}
process.exit(0);
