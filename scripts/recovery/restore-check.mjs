#!/usr/bin/env node
/**
 * Restore-and-check for StoryPic Firestore data.
 *
 * Reads a RECOVERED copy of the database (a PITR clone or a restored backup,
 * which Firestore always puts in a separate database), works out every
 * document and storage file that belongs with what you asked to recover,
 * and compares that set with the target database (normally the live one).
 *
 * It does not use a hard-coded list of collections or owner fields. The
 * 15 Dec 2026 clean-up failed because it did not know about the stories'
 * `turns` subcollection and checked `parentUid` where current stories use
 * `ownerUid`. Instead this script:
 *   1. walks the whole source database, every collection and subcollection
 *      (listCollections / listDocuments, so parents with no fields count too);
 *   2. starts from the scope you name and takes each document's whole subtree;
 *   3. repeatedly adds any document anywhere whose fields (at any depth)
 *      mention the id of something already included, with its subtree,
 *      until nothing new is added;
 *   4. lists documents the set points at but does not own (a story's child,
 *      story type, ...) and checks they exist in the target;
 *   5. finds storage files named in the set or whose path has an included id
 *      as a segment, and says whether each is live, soft-deleted (restorable
 *      for 7 days) or gone.
 *
 * Default mode only reads. --apply writes missing documents (and, with
 * --overwrite, differing ones) into the target, then checks again.
 * Writing to the live "(default)" database or restoring files in the live
 * bucket also needs --allow-live, and should only be done with Andrew's
 * go-ahead after he has seen the plan output.
 *
 * Usage:
 *   node scripts/recovery/restore-check.mjs --source <databaseId> \
 *     --scope story:<id> [--scope user:<uid>] [--scope doc:<path>] [--scope all]
 *     [--target "(default)"] [--bucket <name>] [--no-files]
 *     [--exclude <collection>,...] [--report out.json]
 *     [--apply [--overwrite] [--restore-files] [--allow-live]]
 *
 * Scope prefixes: story -> stories/<id>, user -> users/<uid>,
 * child -> children/<id>, book -> storyBooks/<id>, doc -> any path,
 * all -> every document in the source.
 *
 * Exit code: 0 when nothing in scope is missing or different in the target
 * (after --apply, when the re-check is clean), 1 otherwise, 2 on bad input.
 */
import { initializeApp, getApps, getApp, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore, DocumentReference, Timestamp, GeoPoint, FieldValue } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { writeFileSync } from 'node:fs';

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'studio-6508342045-13669';
const DEFAULT_BUCKET = `${PROJECT_ID}.firebasestorage.app`;
const MIN_ID_LENGTH = 12; // ignore short ids like "default" when matching references

const SCOPE_PREFIX = { story: 'stories', user: 'users', child: 'children', book: 'storyBooks' };

function parseArgs(argv) {
  const opts = { scopes: [], target: '(default)', bucket: DEFAULT_BUCKET, files: true, exclude: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
      return argv[++i];
    };
    switch (a) {
      case '--source': opts.source = next(); break;
      case '--target': opts.target = next(); break;
      case '--scope': opts.scopes.push(next()); break;
      case '--bucket': opts.bucket = next(); break;
      case '--no-files': opts.files = false; break;
      case '--exclude': opts.exclude.push(...next().split(',').filter(Boolean)); break;
      case '--report': opts.report = next(); break;
      case '--apply': opts.apply = true; break;
      case '--overwrite': opts.overwrite = true; break;
      case '--restore-files': opts.restoreFiles = true; break;
      case '--allow-live': opts.allowLive = true; break;
      case '-h': case '--help': opts.help = true; break;
      default: throw new Error(`Unknown argument ${a}`);
    }
  }
  return opts;
}

function initAdmin() {
  if (getApps().length) return getApp();
  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    return initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY)), projectId: PROJECT_ID });
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
  }
  return initializeApp({ projectId: PROJECT_ID });
}

// ---------- walking the source ----------

async function walkCollection(col, out) {
  // listDocuments includes "missing" parents that only hold subcollections.
  const refs = await col.listDocuments();
  for (let i = 0; i < refs.length; i += 300) {
    const chunk = refs.slice(i, i + 300);
    const snaps = chunk.length ? await col.firestore.getAll(...chunk) : [];
    for (const snap of snaps) {
      out.set(snap.ref.path, snap.exists ? snap.data() : null);
    }
  }
  for (const ref of refs) {
    for (const sub of await ref.listCollections()) {
      await walkCollection(sub, out);
    }
  }
}

async function walkDatabase(db, exclude) {
  const docs = new Map(); // path -> data | null (null: no fields, only subcollections)
  for (const col of await db.listCollections()) {
    if (exclude.includes(col.id)) continue;
    await walkCollection(col, docs);
  }
  return docs;
}

const lastSegment = (path) => path.slice(path.lastIndexOf('/') + 1);

/** Every string found anywhere in a value (DocumentReference → its path and id). */
function collectStrings(value, out = []) {
  if (value == null) return out;
  if (typeof value === 'string') out.push(value);
  else if (value instanceof DocumentReference) out.push(value.path, value.id);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value instanceof Timestamp || value instanceof GeoPoint || Buffer.isBuffer(value)) { /* no strings */ }
  else if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.push(k); // ids are sometimes used as map keys
      collectStrings(v, out);
    }
  }
  return out;
}

/** Split strings into tokens that could be ids: whole string plus path/URL segments. */
function idTokens(strings) {
  const tokens = new Set();
  for (const s of strings) {
    if (s.length >= MIN_ID_LENGTH) tokens.add(s);
    let decoded = s;
    try { decoded = decodeURIComponent(s); } catch { /* keep raw */ }
    for (const part of decoded.split(/[/?&=#.:\s]+/)) {
      if (part.length >= MIN_ID_LENGTH) tokens.add(part);
    }
  }
  return tokens;
}

function resolveScopes(scopes, docs) {
  const seeds = new Set();
  for (const scope of scopes) {
    if (scope === 'all') {
      for (const p of docs.keys()) seeds.add(p);
      continue;
    }
    const idx = scope.indexOf(':');
    if (idx < 0) throw new Error(`Scope "${scope}" must look like story:<id>, user:<uid> or doc:<path>`);
    const kind = scope.slice(0, idx);
    const value = scope.slice(idx + 1);
    let path;
    if (kind === 'doc') path = value.replace(/^\/+|\/+$/g, '');
    else if (SCOPE_PREFIX[kind]) path = `${SCOPE_PREFIX[kind]}/${value}`;
    else throw new Error(`Unknown scope kind "${kind}"`);
    if (path.split('/').length % 2 !== 0) throw new Error(`"${path}" is not a document path`);
    if (!docs.has(path) && ![...docs.keys()].some((p) => p.startsWith(`${path}/`))) {
      console.warn(`[warn] ${path} is not in the source database`);
    }
    seeds.add(path);
  }
  return seeds;
}

function subtree(path, docs) {
  const prefix = `${path}/`;
  return [...docs.keys()].filter((p) => p === path || p.startsWith(prefix));
}

/** Ownership closure: seeds' subtrees, plus anything that mentions an included id. */
function closure(seeds, docs) {
  const included = new Set();
  const ids = new Set();
  const reasons = new Map();
  const tokensByPath = new Map();
  for (const [p, data] of docs) tokensByPath.set(p, idTokens(collectStrings(data)));

  const include = (path, why) => {
    for (const p of subtree(path, docs)) {
      if (included.has(p)) continue;
      included.add(p);
      reasons.set(p, p === path ? why : `inside ${path}`);
      const id = lastSegment(p);
      if (id.length >= MIN_ID_LENGTH) ids.add(id);
    }
    if (!docs.has(path)) {
      included.add(path);
      reasons.set(path, why);
      ids.add(lastSegment(path));
    }
  };
  for (const s of seeds) include(s, 'in scope');

  let added = true;
  while (added) {
    added = false;
    for (const [p, tokens] of tokensByPath) {
      if (included.has(p)) continue;
      const hit = [...tokens].find((t) => ids.has(t));
      if (hit) {
        include(p, `mentions ${hit}`);
        added = true;
      }
    }
  }
  return { included, reasons };
}

/** Documents outside the set that the set points at (by id or path). */
function outboundRefs(included, docs) {
  const byId = new Map();
  for (const p of docs.keys()) {
    const id = lastSegment(p);
    if (id.length < MIN_ID_LENGTH) continue;
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(p);
  }
  const refs = new Map(); // path -> referencing path
  for (const p of included) {
    for (const t of idTokens(collectStrings(docs.get(p)))) {
      for (const target of byId.get(t) || []) {
        if (!included.has(target) && !refs.has(target)) refs.set(target, p);
      }
      if (docs.has(t) && !included.has(t) && !refs.has(t)) refs.set(t, p);
    }
  }
  return refs;
}

// ---------- storage ----------

function storageNamesIn(strings, bucket) {
  const names = new Set();
  const esc = bucket.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`^gs://${esc}/(.+)$`),
    new RegExp(`^https://firebasestorage\\.googleapis\\.com/v0/b/${esc}/o/([^?]+)`),
    new RegExp(`^https://storage\\.googleapis\\.com/${esc}/([^?]+)`),
    new RegExp(`^https://${esc}\\.storage\\.googleapis\\.com/([^?]+)`),
  ];
  for (const s of strings) {
    for (const re of patterns) {
      const m = s.match(re);
      if (m) {
        try { names.add(decodeURIComponent(m[1])); } catch { names.add(m[1]); }
      }
    }
  }
  return names;
}

async function checkFiles(bucketName, included, docs) {
  const bucket = getStorage().bucket(bucketName);
  const ids = new Set([...included].map(lastSegment).filter((id) => id.length >= MIN_ID_LENGTH));
  const named = new Set();
  for (const p of included) for (const n of storageNamesIn(collectStrings(docs.get(p)), bucketName)) named.add(n);

  const [live] = await bucket.getFiles();
  const liveNames = new Set(live.map((f) => f.name));
  let softDeleted = [];
  try {
    [softDeleted] = await bucket.getFiles({ softDeleted: true });
  } catch (err) {
    console.warn(`[warn] could not list soft-deleted files: ${err.message}`);
  }
  // newest soft-deleted generation per name
  const deletedByName = new Map();
  for (const f of softDeleted) {
    const prev = deletedByName.get(f.name);
    if (!prev || Number(f.metadata.generation) > Number(prev.metadata.generation)) deletedByName.set(f.name, f);
  }

  const wanted = new Set(named);
  for (const name of [...liveNames, ...deletedByName.keys()]) {
    if (name.split('/').some((seg) => ids.has(seg) || ids.has(seg.replace(/\.[^.]+$/, '')))) wanted.add(name);
  }

  const files = [];
  for (const name of [...wanted].sort()) {
    const del = deletedByName.get(name);
    files.push({
      name,
      named: named.has(name),
      status: liveNames.has(name) ? 'live' : del ? 'soft-deleted' : 'missing',
      generation: del?.metadata.generation,
      hardDeleteTime: del?.metadata.hardDeleteTime,
    });
  }
  return files;
}

// ---------- comparing and writing ----------

function canonical(value) {
  if (value == null) return null;
  if (value instanceof Timestamp) return { $ts: `${value.seconds}.${value.nanoseconds}` };
  if (value instanceof GeoPoint) return { $geo: [value.latitude, value.longitude] };
  if (value instanceof DocumentReference) return { $ref: value.path };
  if (Buffer.isBuffer(value)) return { $bytes: value.toString('base64') };
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonical(value[k])]));
  }
  return value;
}
const same = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** Point DocumentReferences at the target database instead of the source. */
function retarget(value, db) {
  if (value instanceof DocumentReference) return db.doc(value.path);
  if (Array.isArray(value)) return value.map((v) => retarget(v, db));
  if (value && typeof value === 'object' && !(value instanceof Timestamp) && !(value instanceof GeoPoint) && !Buffer.isBuffer(value)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, retarget(v, db)]));
  }
  return value;
}

async function readTarget(db, paths) {
  const out = new Map();
  const list = [...paths];
  for (let i = 0; i < list.length; i += 300) {
    const refs = list.slice(i, i + 300).map((p) => db.doc(p));
    if (!refs.length) continue;
    for (const snap of await db.getAll(...refs)) out.set(snap.ref.path, snap.exists ? snap.data() : undefined);
  }
  return out;
}

async function compare(included, refs, docs, target) {
  const withFields = [...included].filter((p) => docs.get(p) != null);
  const tgt = await readTarget(target, [...withFields, ...refs.keys()]);
  const rows = withFields.map((p) => {
    const t = tgt.get(p);
    return { path: p, state: t === undefined ? 'missing' : same(docs.get(p), t) ? 'same' : 'different' };
  });
  const refRows = [...refs.entries()].map(([p, from]) => ({
    path: p,
    from,
    inSource: docs.get(p) != null,
    inTarget: tgt.get(p) !== undefined,
  }));
  return { rows, refRows };
}

async function applyDocs(rows, docs, target, overwrite) {
  const toWrite = rows.filter((r) => r.state === 'missing' || (overwrite && r.state === 'different'));
  for (let i = 0; i < toWrite.length; i += 400) {
    const batch = target.batch();
    for (const r of toWrite.slice(i, i + 400)) batch.set(target.doc(r.path), retarget(docs.get(r.path), target));
    await batch.commit();
  }
  return toWrite.length;
}

async function restoreFiles(bucketName, files) {
  const bucket = getStorage().bucket(bucketName);
  let n = 0;
  for (const f of files.filter((x) => x.status === 'soft-deleted')) {
    await bucket.file(f.name).restore({ generation: f.generation });
    n++;
  }
  return n;
}

function summarise(label, { rows, refRows }, files) {
  const count = (s) => rows.filter((r) => r.state === s).length;
  console.log(`\n== ${label} ==`);
  console.log(`documents in scope: ${rows.length}  same: ${count('same')}  different: ${count('different')}  missing in target: ${count('missing')}`);
  for (const r of rows.filter((x) => x.state !== 'same')) console.log(`  ${r.state.padEnd(9)} ${r.path}`);
  const brokenRefs = refRows.filter((r) => !r.inTarget);
  console.log(`documents referenced but not owned: ${refRows.length}  missing in target: ${brokenRefs.length}`);
  for (const r of brokenRefs) console.log(`  ${r.inSource ? 'not owned, missing' : 'missing everywhere'} ${r.path}  (from ${r.from})`);
  if (files) {
    const fc = (s) => files.filter((f) => f.status === s).length;
    console.log(`storage files: ${files.length}  live: ${fc('live')}  soft-deleted: ${fc('soft-deleted')}  gone: ${fc('missing')}`);
    for (const f of files.filter((x) => x.status !== 'live')) {
      console.log(`  ${f.status.padEnd(12)} ${f.name}${f.hardDeleteTime ? `  (restorable until ${f.hardDeleteTime})` : ''}`);
    }
  }
  return count('missing') + count('different') + brokenRefs.length + (files ? files.filter((f) => f.status !== 'live').length : 0);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || !opts.source || !opts.scopes.length) {
    console.log('Usage: restore-check.mjs --source <databaseId> --scope story:<id>|user:<uid>|child:<id>|book:<id>|doc:<path>|all [--target (default)] [--apply] ...');
    process.exit(opts.help ? 0 : 2);
  }
  if (opts.source === opts.target) throw new Error('--source and --target must be different databases');
  const emulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
  const liveTarget = !emulator && opts.target === '(default)';
  if (opts.apply && liveTarget && !opts.allowLive) {
    throw new Error('Refusing to write to the live (default) database without --allow-live');
  }
  if (opts.restoreFiles && !emulator && !opts.allowLive) {
    throw new Error('Refusing to restore files in the live bucket without --allow-live');
  }

  const app = initAdmin();
  const source = getFirestore(app, opts.source);
  const target = getFirestore(app, opts.target);

  console.log(`Reading all of source database "${opts.source}"...`);
  const docs = await walkDatabase(source, opts.exclude);
  console.log(`  ${docs.size} documents (including field-less parents)`);

  const seeds = resolveScopes(opts.scopes, docs);
  const { included, reasons } = closure(seeds, docs);
  const refs = outboundRefs(included, docs);
  const files = opts.files ? await checkFiles(opts.bucket, included, docs) : null;

  let result = await compare(included, refs, docs, target);
  let problems = summarise(`plan: ${opts.source} -> ${opts.target}`, result, files);

  const report = {
    project: PROJECT_ID,
    source: opts.source,
    target: opts.target,
    scopes: opts.scopes,
    generatedAt: new Date().toISOString(),
    documents: result.rows.map((r) => ({ ...r, why: reasons.get(r.path) })),
    referenced: result.refRows,
    files,
  };

  if (opts.apply) {
    const written = await applyDocs(result.rows, docs, target, opts.overwrite);
    const restored = opts.restoreFiles && files ? await restoreFiles(opts.bucket, files) : 0;
    console.log(`\nWrote ${written} documents to "${opts.target}", restored ${restored} files.`);
    const filesAfter = opts.files ? await checkFiles(opts.bucket, included, docs) : null;
    result = await compare(included, refs, docs, target);
    problems = summarise('check after apply', result, filesAfter);
    report.after = { documents: result.rows, referenced: result.refRows, files: filesAfter, written, restored };
  }

  if (opts.report) {
    writeFileSync(opts.report, JSON.stringify(report, null, 2));
    console.log(`\nReport written to ${opts.report}`);
  }
  console.log(problems === 0 ? '\nOK: everything in scope is present in the target.' : `\n${problems} item(s) need attention.`);
  process.exit(problems === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(`[restore-check] ${err.message}`);
  process.exit(2);
});
