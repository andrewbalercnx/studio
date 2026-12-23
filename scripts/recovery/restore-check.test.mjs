#!/usr/bin/env node
/**
 * Emulator test for restore-check.mjs. Run with the Firestore emulator up:
 *   firebase emulators:exec --only firestore --project demo-restore \
 *     "node scripts/recovery/restore-check.test.mjs"
 * Seeds a "recovered" database and a damaged "(default)" one, then checks the
 * plan finds everything linked, --apply puts it back, and nothing else moves.
 */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Run this under the Firestore emulator only.');
  process.exit(2);
}
const PROJECT = process.env.GCLOUD_PROJECT || 'demo-restore';
const app = initializeApp({ projectId: PROJECT });
const src = getFirestore(app, 'recovered');
const tgt = getFirestore(app, '(default)');

const U = 'ownerUidAAAAAAAAAAAA';
const OTHER = 'otherUidBBBBBBBBBBBB';
const S = 'storyIdCCCCCCCCCCCCC';
const S2 = 'storyIdDDDDDDDDDDDDD';
const C = 'childIdEEEEEEEEEEEEE';
const B = 'bookIdFFFFFFFFFFFFFF';
const O = 'orderIdGGGGGGGGGGGGG';
const T = 'storyTypeHHHHHHHHHHH';

async function seed(db, { damaged }) {
  const w = db.batch();
  w.set(db.doc(`users/${U}`), { email: 'parent@example.test' });
  w.set(db.doc(`users/${OTHER}`), { email: 'other@example.test' });
  w.set(db.doc(`children/${C}`), { ownerParentUid: U, displayName: 'Kid' });
  w.set(db.doc(`storyTypes/${T}`), { name: 'Picnic' });
  w.set(db.doc(`stories/${S2}`), { ownerUid: OTHER, childId: 'unrelatedChild123456' });
  if (!damaged) {
    w.set(db.doc(`stories/${S}`), {
      ownerUid: U, childId: C, storyTypeRef: db.doc(`storyTypes/${T}`), createdAt: Timestamp.fromMillis(1_700_000_000_000),
      coverUrl: `https://firebasestorage.googleapis.com/v0/b/demo-bucket/o/stories%2F${S}%2Fcover.png?alt=media`,
    });
    w.set(db.doc(`stories/${S}/turns/turn0001aaaaaaaaaa`), { text: 'Once upon a time' });
    w.set(db.doc(`stories/${S}/turns/turn0002aaaaaaaaaa`), { text: 'The end' });
    // field-less parent that only holds a subcollection
    w.set(db.doc(`stories/${S}/outputs/out1aaaaaaaaaaaaa/pages/p1aaaaaaaaaaaaaa`), { n: 1 });
    w.set(db.doc(`storyBooks/${B}`), { storyId: S, title: 'Book' });
    w.set(db.doc(`printOrders/${O}`), { items: [{ bookId: B }] });
    w.set(db.doc(`aiFlowLogs/log1aaaaaaaaaaaaa`), { meta: { [S]: true } });
  } else {
    // Damaged target: story gone, a book left behind with changed title.
    w.set(db.doc(`storyBooks/${B}`), { storyId: S, title: 'Book (edited later)' });
  }
  await w.commit();
}

function run(args) {
  const r = spawnSync(process.execPath, ['scripts/recovery/restore-check.mjs', ...args], { encoding: 'utf8', env: process.env });
  process.stdout.write(r.stdout);
  process.stderr.write(r.stderr);
  return r;
}

await seed(src, { damaged: false });
await seed(tgt, { damaged: true });

// 1. Plan only: finds the story, its subcollections, the book, the order, the log.
let r = run(['--source', 'recovered', '--scope', `story:${S}`, '--no-files', '--report', join(tmpdir(), 'restore-check-plan.json')]);
assert.equal(r.status, 1, 'plan should report problems');
const plan = JSON.parse(readFileSync(join(tmpdir(), 'restore-check-plan.json'), 'utf8'));
const paths = plan.documents.map((d) => d.path).sort();
assert.deepEqual(paths, [
  `aiFlowLogs/log1aaaaaaaaaaaaa`,
  `printOrders/${O}`,
  `stories/${S}`,
  `stories/${S}/outputs/out1aaaaaaaaaaaaa/pages/p1aaaaaaaaaaaaaa`,
  `stories/${S}/turns/turn0001aaaaaaaaaa`,
  `stories/${S}/turns/turn0002aaaaaaaaaa`,
  `storyBooks/${B}`,
].sort());
assert.equal(plan.documents.find((d) => d.path === `storyBooks/${B}`).state, 'different');
const refs = plan.referenced.map((x) => x.path).sort();
assert.ok(refs.includes(`children/${C}`) && refs.includes(`users/${U}`) && refs.includes(`storyTypes/${T}`), 'outbound refs listed');
assert.ok(!paths.includes(`stories/${S2}`), 'other stories not pulled in');
assert.equal((await tgt.doc(`stories/${S}`).get()).exists, false, 'plan must not write');

// 2. Writing to (default) on a non-emulator is refused; here we check the flag path by unsetting the emulator.
const refused = spawnSync(process.execPath, ['scripts/recovery/restore-check.mjs', '--source', 'recovered', '--scope', `story:${S}`, '--apply', '--no-files'],
  { encoding: 'utf8', env: { ...process.env, FIRESTORE_EMULATOR_HOST: '' } });
assert.equal(refused.status, 2);
assert.match(refused.stderr, /Refusing to write to the live/);

// 3. Apply: missing docs written, the later-edited book left alone.
r = run(['--source', 'recovered', '--scope', `story:${S}`, '--no-files', '--apply']);
assert.equal(r.status, 1, 'book still differs without --overwrite');
const story = (await tgt.doc(`stories/${S}`).get()).data();
assert.equal(story.ownerUid, U);
assert.ok(story.createdAt instanceof Timestamp);
assert.equal(story.storyTypeRef.firestore, tgt, 'references point at the target database');
assert.equal((await tgt.collection(`stories/${S}/turns`).get()).size, 2);
assert.equal((await tgt.doc(`storyBooks/${B}`).get()).data().title, 'Book (edited later)');

// 4. Overwrite makes it fully clean.
r = run(['--source', 'recovered', '--scope', `story:${S}`, '--no-files', '--apply', '--overwrite']);
assert.equal(r.status, 0);

// 5. User scope pulls in the child and the user's stories, not the other user's.
r = run(['--source', 'recovered', '--scope', `user:${U}`, '--no-files', '--report', join(tmpdir(), 'restore-check-user.json')]);
const user = JSON.parse(readFileSync(join(tmpdir(), 'restore-check-user.json'), 'utf8')).documents.map((d) => d.path);
assert.ok(user.includes(`children/${C}`) && user.includes(`stories/${S}`));
assert.ok(!user.includes(`stories/${S2}`) && !user.includes(`users/${OTHER}`));

console.log('\nrestore-check tests passed');
